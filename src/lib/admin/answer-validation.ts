import "server-only";

// I make the answer-management routes available only in local development.
export function isLocalAdminEnabled(): boolean {
  return process.env.NODE_ENV === "development";
}

// I accept only plain JSON objects from the request body.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// I return null for malformed JSON so the route can respond with a clear 400 error.
export async function readJsonObject(
  request: Request
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

// I accept only positive integer IDs.
export function parsePositiveInteger(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

// I trim answer text and enforce the 500-character SQL column limit.
export function parseAnswerText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const text = value.trim();
  return text.length > 0 && text.length <= 500 ? text : null;
}