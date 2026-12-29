import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { requireManagement } from "@/lib/rbac";
import { whatsappLiveConfigured } from "@/lib/phase1-runtime";
import { receiveInbound } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  if (whatsappLiveConfigured()) {
    return jsonError("Sandbox simulator is disabled while live WhatsApp secrets are configured.", 409);
  }
  try {
    const body = await readJson<{
      phone?: string;
      name?: string;
      text?: string;
      type?: "text" | "image" | "document";
      filename?: string;
      entityId?: "maggen" | "handyman" | "genesis" | "drsolar";
      segment?: "Residential" | "Commercial" | "Solar Farm" | "EPCC" | "O&M" | "Training Academy";
    }>(request);
    if (!body.phone) return jsonError("phone is required");
    const result = await receiveInbound({
      phone: body.phone,
      name: body.name,
      text: body.text,
      type: body.type ?? "text",
      filename: body.filename,
      mediaPath: body.filename ? `sandbox/${body.filename}` : null,
      entityId: body.entityId ?? "maggen",
      segment: body.segment ?? "Residential",
    });
    return jsonOk(result);
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to simulate inbound WhatsApp", 400);
  }
}
