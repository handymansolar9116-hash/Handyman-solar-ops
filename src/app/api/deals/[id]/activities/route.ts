import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { addDealNote, getDealBundle } from "@/lib/operations";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = await readJson<{ message?: string; actor?: string }>(request);
  if (!body.message?.trim()) return jsonError("Note is required");
  await addDealNote(id, body.message.trim(), body.actor);
  const bundle = await getDealBundle(id);
  return jsonOk(bundle);
}
