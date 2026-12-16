import { loadPublicCareerBoard } from "@/lib/recruitment/public-jobs";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await context.params;
  const board = await loadPublicCareerBoard(orgSlug);
  if (!board) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({ jobs: board.jobs });
}
