import { loadPublicCareerBoard } from "@/lib/recruitment/public-jobs";
import { publicCareerUrl } from "@/lib/recruitment/job-posting";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await context.params;
  const board = await loadPublicCareerBoard(orgSlug);
  if (!board) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const jobs = board.jobs.map((job) => ({
    ...job,
    url: publicCareerUrl(board.orgSlug, job.id),
  }));
  return Response.json({ jobs });
}
