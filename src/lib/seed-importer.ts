// I restrict this module to server-side execution so database credentials and file access stay on the server.
import "server-only";
// I use readFile to load the seed JSON without blocking the server thread.
import { readFile } from "node:fs/promises";
// I use join to build the seed file path in a platform-independent way.
import { join } from "node:path";
// I use the SQL Server driver for typed parameters and transactions.
import sql from "mssql";
// I reuse the shared connection pool to connect to Azure SQL.
import { getPool } from "@/lib/db";

// I describe the question shape expected in the seed JSON.
type SeedQuestion = {
  text: string;
  answers: string[];
};

// I describe each category and its nested questions in the seed JSON.
type SeedCategory = {
  name: string;
  slug: string;
  questions: SeedQuestion[];
};

// I report how many rows the importer inserted or reused.
export type ImportSummary = {
  categoriesInserted: number;
  categoriesReused: number;
  questionsInserted: number;
  questionsReused: number;
  answersInserted: number;
  answersReused: number;
};

// I ensure string fields are non-empty, trimmed, and within SQL column limits.
function requireText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string.`);
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new Error(`${label} exceeds the maximum length of ${maxLength} characters.`);
  }

  return trimmed;
}

// I validate the JSON structure so malformed seed data fails before touching the database.
function parseSeedCategories(raw: unknown): SeedCategory[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("seed-data.json must contain a non-empty array of categories.");
  }

  // I validate and normalize each category before including it in the import.
  return raw.map((item, cIdx) => {
    const category = item as Record<string, unknown>;
    const name = requireText(category?.name, `categories[${cIdx}].name`, 120);
    const slug = requireText(category?.slug, `categories[${cIdx}].slug`, 120);

    if (!Array.isArray(category?.questions) || category.questions.length === 0) {
      throw new Error(`categories[${cIdx}].questions must be a non-empty array.`);
    }

    // I validate every question and its list of accepted answers.
    const questions = category.questions.map((qItem, qIdx) => {
      const question = qItem as Record<string, unknown>;
      const text = requireText(
        question?.text,
        `categories[${cIdx}].questions[${qIdx}].text`,
        500
      );

      if (!Array.isArray(question?.answers) || question.answers.length === 0) {
        throw new Error(
          `categories[${cIdx}].questions[${qIdx}].answers must be a non-empty array.`
        );
      }

      // I trim and length-check every answer before sending it to SQL.
      const answers = question.answers.map((ans, aIdx) =>
        requireText(
          ans,
          `categories[${cIdx}].questions[${qIdx}].answers[${aIdx}]`,
          500
        )
      );

      return { text, answers };
    });

    return { name, slug, questions };
  });
}

// I read and parse the private JSON file located outside public/.
async function readSeedFile(): Promise<SeedCategory[]> {
  // I resolve the seed file from the project root so the importer can find it from any route.
  const filePath = join(process.cwd(), "database", "seed-data.json");
  const content = await readFile(filePath, "utf8");
  // I parse untrusted JSON and validate its complete structure before importing it.
  return parseSeedCategories(JSON.parse(content));
}

// I import categories, questions, and answers inside a transaction while avoiding duplicates.
export async function importSeedData(): Promise<ImportSummary> {
  // I validate the seed file before opening a database connection.
  const categories = await readSeedFile();
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);

  // I initialize counters so I can report which records were new or already present.
  const summary: ImportSummary = {
    categoriesInserted: 0,
    categoriesReused: 0,
    questionsInserted: 0,
    questionsReused: 0,
    answersInserted: 0,
    answersReused: 0,
  };

  // I begin one transaction so a failed import can be rolled back as a whole.
  await transaction.begin();

  try {
    for (const category of categories) {
      // Reuse an existing category by Slug so re-running the import does not duplicate it.
      const existingCategory = await transaction
        .request()
        .input("slug", sql.NVarChar(120), category.slug)
        .query<{ CategoryId: number }>(
          "SELECT CategoryId FROM dbo.Categories WHERE Slug = @slug"
        );

      let categoryId = existingCategory.recordset[0]?.CategoryId;

      if (categoryId === undefined) {
        const inserted = await transaction
          .request()
          .input("name", sql.NVarChar(120), category.name)
          .input("slug", sql.NVarChar(120), category.slug)
          .query<{ CategoryId: number }>(
            `INSERT INTO dbo.Categories (Name, Slug)
             OUTPUT INSERTED.CategoryId
             VALUES (@name, @slug)`
          );
        categoryId = inserted.recordset[0].CategoryId;
        summary.categoriesInserted += 1;
      } else {
        summary.categoriesReused += 1;
      }

      // I find or insert each question under the category ID.
      for (const question of category.questions) {
        const existingQuestion = await transaction
          .request()
          .input("categoryId", sql.Int, categoryId)
          .input("questionText", sql.NVarChar(500), question.text)
          .query<{ QuestionId: number }>(
            `SELECT QuestionId
             FROM dbo.Questions
             WHERE CategoryId = @categoryId AND QuestionText = @questionText`
          );

        let questionId = existingQuestion.recordset[0]?.QuestionId;

        if (questionId === undefined) {
          const inserted = await transaction
            .request()
            .input("questionText", sql.NVarChar(500), question.text)
            .input("categoryId", sql.Int, categoryId)
            .query<{ QuestionId: number }>(
              `INSERT INTO dbo.Questions (QuestionText, CategoryId)
               OUTPUT INSERTED.QuestionId
               VALUES (@questionText, @categoryId)`
            );
          questionId = inserted.recordset[0].QuestionId;
          summary.questionsInserted += 1;
        } else {
          summary.questionsReused += 1;
        }

        // I find or insert each accepted answer under its question ID.
        for (const answerText of question.answers) {
          const existingAnswer = await transaction
            .request()
            .input("questionId", sql.Int, questionId)
            .input("answerText", sql.NVarChar(500), answerText)
            .query<{ AnswerId: number }>(
              `SELECT AnswerId
               FROM dbo.Answers
               WHERE QuestionId = @questionId AND AnswerText = @answerText`
            );

          if (existingAnswer.recordset.length > 0) {
            summary.answersReused += 1;
            continue;
          }

          await transaction
            .request()
            .input("answerText", sql.NVarChar(500), answerText)
            .input("questionId", sql.Int, questionId)
            .query(
              `INSERT INTO dbo.Answers (AnswerText, QuestionId)
               VALUES (@answerText, @questionId)`
            );
          summary.answersInserted += 1;
        }
      }
    }

    // I commit all imported records only after every category succeeds.
    await transaction.commit();
    return summary;
  } catch (error) {
    // I undo partial database changes and rethrow the error for the API route to handle.
    await transaction.rollback();
    throw error;
  }
}