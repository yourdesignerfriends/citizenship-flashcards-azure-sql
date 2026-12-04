import sql from "mssql";
import { getPool } from "@/lib/db";
import {
  isLocalAdminEnabled,
  parseAnswerText,
  parsePositiveInteger,
  readJsonObject,
} from "@/lib/admin/answer-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// I add an accepted answer to an existing question.
export async function POST(request: Request) {
  if (!isLocalAdminEnabled()) {
    return new Response(null, { status: 404 });
  }

  const body = await readJsonObject(request);
  const questionId = parsePositiveInteger(body?.questionId);
  const answerText = parseAnswerText(body?.answerText);

  if (questionId === null || answerText === null) {
    return Response.json(
      { error: "Choose a question and enter an answer of 1–500 characters." },
      { status: 400 }
    );
  }

  try {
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

    return Response.json({ answer }, { status: 201 });
  } catch (error) {
    console.error("Could not add the answer:", error);
    return Response.json({ error: "Could not add the answer." }, { status: 500 });
  }
}

// I update an answer without changing its question.
export async function PATCH(request: Request) {
  if (!isLocalAdminEnabled()) {
    return new Response(null, { status: 404 });
  }

  const body = await readJsonObject(request);
  const answerId = parsePositiveInteger(body?.answerId);
  const answerText = parseAnswerText(body?.answerText);

  if (answerId === null || answerText === null) {
    return Response.json(
      { error: "Choose an answer and enter text of 1–500 characters." },
      { status: 400 }
    );
  }

  try {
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

    return Response.json({ answer });
  } catch (error) {
    console.error("Could not update the answer:", error);
    return Response.json(
      { error: "Could not update the answer." },
      { status: 500 }
    );
  }
}

// I delete an answer only when its question will keep at least one answer.
export async function DELETE(request: Request) {
  if (!isLocalAdminEnabled()) {
    return new Response(null, { status: 404 });
  }

  const body = await readJsonObject(request);
  const answerId = parsePositiveInteger(body?.answerId);

  if (answerId === null) {
    return Response.json({ error: "Choose a valid answer." }, { status: 400 });
  }

  try {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    let transactionStarted = false;

    try {
      await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
      transactionStarted = true;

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

      await transaction.commit();
      transactionStarted = false;

      return Response.json({ deleted: true });
    } catch (error) {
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
    console.error("Could not delete the answer:", error);
    return Response.json(
      { error: "Could not delete the answer." },
      { status: 500 }
    );
  }
}