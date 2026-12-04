// I restrict this module to server-side execution so database credentials and pool logic never reach the client.
import "server-only";
import { getPool } from "@/lib/db";

// I define the shape returned to callers so category cards receive consistent fields and counts.
export type CategorySummary = {
  id: number;
  name: string;
  slug: string;
  questionCount: number;
};

// I query categories joined with questions so the UI can display each category alongside its question count.
export async function getCategories(): Promise<CategorySummary[]> {
  // I reuse the shared Azure SQL connection pool before running the query.
  const pool = await getPool();

  // I use a LEFT JOIN and COUNT so categories with zero questions still appear with a count of 0.
  const result = await pool.request().query<CategorySummary>(`
    SELECT
      c.CategoryId AS id,
      c.Name AS name,
      c.Slug AS slug,
      COUNT(q.QuestionId) AS questionCount
    FROM dbo.Categories AS c
    LEFT JOIN dbo.Questions AS q
      ON q.CategoryId = c.CategoryId
    GROUP BY c.CategoryId, c.Name, c.Slug
    ORDER BY c.CategoryId;
  `);

  // I return the mapped rows directly from the SQL query result set.
  return result.recordset;
}