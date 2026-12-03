import { importSeedData } from "@/lib/seed-importer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (
    process.env.NODE_ENV !== "development" ||
    request.headers.get("x-seed-import") !== "confirm"
  ) {
    return new Response(null, { status: 404 });
  }

  const summary = await importSeedData();
  return Response.json({ success: true, ...summary });
}