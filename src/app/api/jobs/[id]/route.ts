import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { updateJob } from "@/lib/operations";
import type { InstallationJob, JobMilestoneKey } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const { id } = await context.params;
    const patch = await readJson<
      Partial<InstallationJob> & { milestone?: JobMilestoneKey; milestoneDone?: boolean }
    >(request);
    const job = await updateJob(id, patch);
    return jsonOk({ job });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update job", 400);
  }
}
