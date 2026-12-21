import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { cancelHandoff, completeHandoff } from "@/lib/operations";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const { id } = await context.params;
    const body = await readJson<{ action?: "complete" | "cancel" }>(request);
    const handoff =
      body.action === "cancel" ? await cancelHandoff(id) : await completeHandoff(id);
    return jsonOk({ handoff });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Handoff failed", 400);
  }
}
