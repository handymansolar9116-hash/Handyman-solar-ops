import { generateAssistant } from "@/lib/assistant";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { getDealBundle } from "@/lib/operations";
import type { AssistantKind } from "@/lib/types";

export const dynamic = "force-dynamic";

const KINDS: AssistantKind[] = ["whatsapp", "email", "checklist", "om_renewal"];

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const bundle = await getDealBundle(id);
  if (!bundle) return jsonError("Deal not found", 404);
  const body = await readJson<{ kind?: AssistantKind }>(request);
  const kind = body.kind && KINDS.includes(body.kind) ? body.kind : "whatsapp";
  const result = await generateAssistant(bundle.deal, kind);
  return jsonOk(result);
}
