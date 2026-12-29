import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { deleteDeal, getDealBundle, updateDeal } from "@/lib/operations";
import type { Deal } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await requireViewer(_request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getDealBundle(id);
  if (!bundle) return jsonError("Deal not found", 404);
  return jsonOk(bundle);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const { id } = await context.params;
    const patch = await readJson<Partial<Deal>>(request);
    const deal = await updateDeal(id, patch);
    return jsonOk({ deal });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update deal";
    const status = message === "Deal not found" ? 404 : message.includes("Margin approval required") ? 409 : 500;
    return jsonError(message, status);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await requireViewer(_request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  await deleteDeal(id);
  return jsonOk({ ok: true });
}
