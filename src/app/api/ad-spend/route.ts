import { isAdChannel } from "@/lib/analytics";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { createId } from "@/lib/ids";
import { readStore, updateStore } from "@/lib/store";
import type { EntityId } from "@/lib/types";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const store = await readStore();
  return jsonOk({ adSpend: store.adSpend ?? [] });
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson<{ date?: string; entityId?: EntityId; channel?: string; amountMyr?: number; notes?: string }>(request);
  if (!body.date || !body.entityId || !body.channel || !isAdChannel(body.channel) || !body.amountMyr) {
    return jsonError("Date, entity, channel, and amount are required.");
  }
  const entry = {
    id: createId("ad"),
    date: body.date,
    entityId: body.entityId,
    channel: body.channel,
    amountMyr: Number(body.amountMyr),
    notes: body.notes ?? "",
    isSample: false,
  };
  await updateStore((store) => {
    store.adSpend ??= [];
    store.adSpend.unshift(entry);
  });
  return jsonOk({ entry }, 201);
}
