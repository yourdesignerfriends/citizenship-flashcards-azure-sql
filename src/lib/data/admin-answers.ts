import "server-only";
import { getPool } from "@/lib/db";

export type AdminAnswer = {
  id: number;
  text: string;
};

export type AdminQuestion = {
  id: number;
  question: string;
  answers: AdminAnswer[];
};

export type AdminAnswerCategory = {
  id: number;
  name: string;
  questions: AdminQuestion[];
};

type AdminAnswerRow = {
  categoryId: number;
  categoryName: string;
  questionId: number | null;
  questionText: string | null;
  answerId: number | null;
  answerText: string | null;
};

// I load the data the administrator needs, keeping questions read-only.
export async function getAdminAnswerData(): Promise<AdminAnswerCategory[]> {
  const pool = await getPool();

  const result = await pool.request().query<AdminAnswerRow>(`
    SELECT
      c.CategoryId AS categoryId,
      c.Name AS categoryName,
      q.QuestionId AS questionId,
      q.QuestionText AS questionText,
      a.AnswerId AS answerId,
      a.AnswerText AS answerText
    FROM dbo.Categories AS c
    LEFT JOIN dbo.Questions AS q
      ON q.CategoryId = c.CategoryId
    LEFT JOIN dbo.Answers AS a
      ON a.QuestionId = q.QuestionId
    ORDER BY c.Name, q.QuestionId, a.AnswerId;
  `);

  const categoriesById = new Map<number, AdminAnswerCategory>();
  const questionsById = new Map<number, AdminQuestion>();

  for (const row of result.recordset) {
    let category = categoriesById.get(row.categoryId);

    if (!category) {
      category = {
        id: row.categoryId,
        name: row.categoryName,
        questions: [],
      };
      categoriesById.set(category.id, category);
    }

    if (row.questionId === null || row.questionText === null) {
      continue;
    }

    let question = questionsById.get(row.questionId);

    if (!question) {
      question = {
        id: row.questionId,
        question: row.questionText,
        answers: [],
      };
      questionsById.set(question.id, question);
      category.questions.push(question);
    }

    if (row.answerId !== null && row.answerText !== null) {
      question.answers.push({
        id: row.answerId,
        text: row.answerText,
      });
    }
  }

  return [...categoriesById.values()];
}