// I ensure this module only runs on the server and never gets bundled into client code.
import "server-only";
// I import the SQL Server driver for parameterized query types and execution.
import sql from "mssql";
// I import my shared database pool helper to reuse connections to SQL Server.
import { getPool } from "@/lib/db";

// I define the shape of a flashcard question along with its accepted answers.
export type FlashcardQuestion = {
  id: number;
  question: string;
  answers: { id: number; text: string }[];
};

// I define the structured category object containing all of its grouped flashcards.
export type CategoryFlashcards = {
  id: number;
  name: string;
  slug: string;
  questions: FlashcardQuestion[];
};

// I define a flat row type matching the SQL JOIN output before I group the records.
type FlashcardRow = {
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  questionId: number | null;
  questionText: string | null;
  answerId: number | null;
  answerText: string | null;
};

// I fetch a category by slug along with its questions and answers from SQL Server.
export async function getCategoryFlashcardsBySlug(
  slug: string
): Promise<CategoryFlashcards | null> {
  // I get the active database connection pool.
  const pool = await getPool();

  // I run a parameterized query with LEFT JOINs so categories without questions or questions without answers still appear.
  const result = await pool
    .request()
    // I pass slug as a typed SQL parameter to prevent SQL injection.
    .input("slug", sql.NVarChar(120), slug)
    .query<FlashcardRow>(`
      SELECT
        c.CategoryId AS categoryId,
        c.Name AS categoryName,
        c.Slug AS categorySlug,
        q.QuestionId AS questionId,
        q.QuestionText AS questionText,
        a.AnswerId AS answerId,
        a.AnswerText AS answerText
      FROM dbo.Categories AS c
      LEFT JOIN dbo.Questions AS q
        ON q.CategoryId = c.CategoryId
      LEFT JOIN dbo.Answers AS a
        ON a.QuestionId = q.QuestionId
      WHERE c.Slug = @slug
      ORDER BY q.QuestionId, a.AnswerId;
    `);

  // I grab the first row to check if a matching category exists.
  const firstRow = result.recordset[0];

  // I return null when no category matches the requested slug.
  if (!firstRow) {
    return null;
  }

  // I initialize the category object where I will collect the grouped questions.
  const category: CategoryFlashcards = {
    id: firstRow.categoryId,
    name: firstRow.categoryName,
    slug: firstRow.categorySlug,
    questions: [],
  };

  // I track seen questions by ID in a Map so questions with multiple answers are not duplicated.
  const questionsById = new Map<number, FlashcardQuestion>();

  // I loop through the flat SQL rows and rebuild the nested category -> questions -> answers structure.
  for (const row of result.recordset) {
    // I skip rows when a category has no questions yet.
    if (row.questionId === null || row.questionText === null) {
      continue;
    }

    // I look up the question if I already created it, or create a new entry and add it to the category.
    let question = questionsById.get(row.questionId);

    if (!question) {
      question = {
        id: row.questionId,
        question: row.questionText,
        answers: [],
      };
      questionsById.set(row.questionId, question);
      category.questions.push(question);
    }

    // I append the answer whenever the current row contains valid answer data.
    if (row.answerId !== null && row.answerText !== null) {
      question.answers.push({
        id: row.answerId,
        text: row.answerText,
      });
    }
  }

  // I return the grouped category data.
  return category;
}