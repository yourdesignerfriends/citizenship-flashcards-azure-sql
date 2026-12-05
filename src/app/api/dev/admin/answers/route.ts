// I use the SQL Server driver for typed query parameters and deletion transactions.
import sql from "mssql";
// I reuse the shared connection pool to access Azure SQL.
import { getPool } from "@/lib/db";
// I use shared checks to restrict access and validate request bodies and values.
import {
  isLocalAdminEnabled,
  parseAnswerText,
  parsePositiveInteger,
  readJsonObject,
} from "@/lib/admin/answer-validation";

// I use the Node.js runtime because the SQL Server driver requires it.
export const runtime = "nodejs";
// I run these handlers dynamically so they can process each request.
export const dynamic = "force-dynamic";

// I add an accepted answer to an existing question.
export async function POST(request: Request) {
  // I hide this development-only endpoint outside development mode.
  if (!isLocalAdminEnabled()) {
    return new Response(null, { status: 404 });
  }

  // I read and validate the question ID and answer text before accessing SQL.
  const body = await readJsonObject(request);
  const questionId = parsePositiveInteger(body?.questionId);
  const answerText = parseAnswerText(body?.answerText);

  // I return a client error when the request is missing valid input.
  if (questionId === null || answerText === null) {
    return Response.json(
      { error: "Choose a question and enter an answer of 1–500 characters." },
      { status: 400 }
    );
  }

  try {
    // I connect to Azure SQL and confirm the question exists before inserting.
    const pool = await getPool();

    const question = await pool
      .request()
      .input("questionId", sql.Int, questionId)
      .query<{ QuestionId: number }>(
        "SELECT QuestionId FROM dbo.Questions WHERE QuestionId = @questionId"
      );

    if (question.recordset.length === 0) {
      return Response.json({ error: "Question not found." }, { status: 404 });
    }

    // I prevent duplicate answers within the same question.
    const duplicate = await pool
      .request()
      .input("questionId", sql.Int, questionId)
      .input("answerText", sql.NVarChar(500), answerText)
      .query<{ AnswerId: number }>(`
        SELECT TOP (1) AnswerId
        FROM dbo.Answers
        WHERE QuestionId = @questionId AND AnswerText = @answerText;
      `);

    if (duplicate.recordset.length > 0) {
      return Response.json(
        { error: "That answer is already in this question's answer list." },
        { status: 409 }
      );
    }

    // I insert the answer with parameters and ask SQL Server to return its new ID and text.
    const inserted = await pool
      .request()
      .input("questionId", sql.Int, questionId)
      .input("answerText", sql.NVarChar(500), answerText)
      .query<{ id: number; text: string }>(`
        INSERT INTO dbo.Answers (AnswerText, QuestionId)
        OUTPUT INSERTED.AnswerId AS id, INSERTED.AnswerText AS text
        VALUES (@answerText, @questionId);
      `);

    const answer = inserted.recordset[0];

    if (!answer) {
      throw new Error("SQL Server did not return the inserted answer.");
    }

    // I return the saved answer with 201 Created so the client can update its state.
    return Response.json({ answer }, { status: 201 });
  } catch (error) {
    // I log the technical database error and return a safe message to the client.
    console.error("Could not add the answer:", error);
    return Response.json({ error: "Could not add the answer." }, { status: 500 });
  }
}

// I update an answer without changing its question.
export async function PATCH(request: Request) {
  // I hide this development-only endpoint outside development mode.
  if (!isLocalAdminEnabled()) {
    return new Response(null, { status: 404 });
  }

  // I read and validate the answer ID and replacement text before accessing SQL.
  const body = await readJsonObject(request);
  const answerId = parsePositiveInteger(body?.answerId);
  const answerText = parseAnswerText(body?.answerText);

  // I reject requests that do not contain a valid answer and text.
  if (answerId === null || answerText === null) {
    return Response.json(
      { error: "Choose an answer and enter text of 1–500 characters." },
      { status: 400 }
    );
  }

  try {
    // I connect to Azure SQL and find which question owns this answer.
    const pool = await getPool();

    const existing = await pool
      .request()
      .input("answerId", sql.Int, answerId)
      .query<{ QuestionId: number }>(
        "SELECT QuestionId FROM dbo.Answers WHERE AnswerId = @answerId"
      );

    const questionId = existing.recordset[0]?.QuestionId;

    if (questionId === undefined) {
      return Response.json({ error: "Answer not found." }, { status: 404 });
    }

    // I avoid duplicates while excluding the answer being edited from the check.
    const duplicate = await pool
      .request()
      .input("questionId", sql.Int, questionId)
      .input("answerId", sql.Int, answerId)
      .input("answerText", sql.NVarChar(500), answerText)
      .query<{ AnswerId: number }>(`
        SELECT TOP (1) AnswerId
        FROM dbo.Answers
        WHERE QuestionId = @questionId
          AND AnswerId <> @answerId
          AND AnswerText = @answerText;
      `);

    if (duplicate.recordset.length > 0) {
      return Response.json(
        { error: "That answer is already in this question's answer list." },
        { status: 409 }
      );
    }

    // I update only the answer text, preserving its relationship to the question.
    const updated = await pool
      .request()
      .input("answerId", sql.Int, answerId)
      .input("answerText", sql.NVarChar(500), answerText)
      .query<{ id: number; text: string }>(`
        UPDATE dbo.Answers
        SET AnswerText = @answerText
        OUTPUT INSERTED.AnswerId AS id, INSERTED.AnswerText AS text
        WHERE AnswerId = @answerId;
      `);

    const answer = updated.recordset[0];

    if (!answer) {
      return Response.json({ error: "Answer not found." }, { status: 404 });
    }

    // I return the saved answer so the client can display the database value.
    return Response.json({ answer });
  } catch (error) {
    // I log the technical database error and return a safe message to the client.
    console.error("Could not update the answer:", error);
    return Response.json(
      { error: "Could not update the answer." },
      { status: 500 }
    );
  }
}

// I delete an answer only when its question will keep at least one answer.
export async function DELETE(request: Request) {
  // I hide this development-only endpoint outside development mode.
  if (!isLocalAdminEnabled()) {
    return new Response(null, { status: 404 });
  }

  // I read and validate the answer ID before starting a database transaction.
  const body = await readJsonObject(request);
  const answerId = parsePositiveInteger(body?.answerId);

  // I reject the request if it does not identify a valid answer.
  if (answerId === null) {
    return Response.json({ error: "Choose a valid answer." }, { status: 400 });
  }

  try {
    // I use a transaction so the last-answer check and deletion happen together.
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    let transactionStarted = false;

    try {
      // I use serializable isolation to prevent concurrent deletes from bypassing the rule.
      await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
      transactionStarted = true;

      // I find the question that owns the answer inside the transaction.
      const target = await transaction
        .request()
        .input("answerId", sql.Int, answerId)
        .query<{ QuestionId: number }>(`
          SELECT QuestionId
          FROM dbo.Answers
          WHERE AnswerId = @answerId;
        `);

      const questionId = target.recordset[0]?.QuestionId;

      if (questionId === undefined) {
        await transaction.rollback();
        transactionStarted = false;
        return Response.json({ error: "Answer not found." }, { status: 404 });
      }

      // I lock the parent question so concurrent deletions cannot remove its last answer.
      await transaction
        .request()
        .input("questionId", sql.Int, questionId)
        .query(`
          SELECT QuestionId
          FROM dbo.Questions WITH (UPDLOCK, HOLDLOCK)
          WHERE QuestionId = @questionId;
        `);

      // I count the question's answers while holding the parent-question lock.
      const count = await transaction
        .request()
        .input("questionId", sql.Int, questionId)
        .query<{ answerCount: number }>(`
          SELECT COUNT(*) AS answerCount
          FROM dbo.Answers
          WHERE QuestionId = @questionId;
        `);

      if ((count.recordset[0]?.answerCount ?? 0) <= 1) {
        await transaction.rollback();
        transactionStarted = false;
        return Response.json(
          { error: "Each question must keep at least one answer." },
          { status: 409 }
        );
      }

      // I delete only the answer identified by both its ID and parent question.
      const deleted = await transaction
        .request()
        .input("answerId", sql.Int, answerId)
        .input("questionId", sql.Int, questionId)
        .query<{ AnswerId: number }>(`
          DELETE FROM dbo.Answers
          OUTPUT DELETED.AnswerId
          WHERE AnswerId = @answerId AND QuestionId = @questionId;
        `);

      if (deleted.recordset.length === 0) {
        await transaction.rollback();
        transactionStarted = false;
        return Response.json({ error: "Answer not found." }, { status: 404 });
      }

      // I commit the deletion only after all checks succeed.
      await transaction.commit();
      transactionStarted = false;

      return Response.json({ deleted: true });
    } catch (error) {
      // I roll back any unfinished transaction before forwarding the error.
      if (transactionStarted) {
        try {
          await transaction.rollback();
        } catch (rollbackError) {
          console.error("Could not roll back answer deletion:", rollbackError);
        }
      }

      throw error;
    }
  } catch (error) {
    // I log the technical database error and return a safe message to the client.
    console.error("Could not delete the answer:", error);
    return Response.json(
      { error: "Could not delete the answer." },
      { status: 500 }
    );
  }
}