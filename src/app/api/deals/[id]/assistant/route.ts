import { requireViewer } from "@/lib/viewer";
import { generateAssistant } from "@/lib/assistant";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { getDealBundle } from "@/lib/operations";
import { clientBucket, enforceRateLimit } from "@/lib/rate-limit";
import type { AssistantKind } from "@/lib/types";

export const dynamic = "force-dynamic";

const KINDS: AssistantKind[] = ["whatsapp", "email", "checklist", "om_renewal"];

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const limit = await enforceRateLimit(clientBucket(request, "assistant"), 20, 60);
  if (!limit.ok) {
    return jsonError("Too many assistant requests. Please wait a minute and try again.", 429);
  }
  const { id } = await context.params;
  const bundle = await getDealBundle(id);
  if (!bundle) return jsonError("Deal not found", 404);
  const body = await readJson<{ kind?: AssistantKind; allowExternalAi?: boolean }>(request);
  const kind = body.kind && KINDS.includes(body.kind) ? body.kind : "whatsapp";
  const result = await generateAssistant(bundle.deal, kind, body.allowExternalAi === true);
  return jsonOk(result);
}
