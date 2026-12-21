import { ENTITIES } from "@/lib/constants";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { createIntakeLead, type IntakePayload } from "@/lib/intake";
import { clientBucket, enforceRateLimit } from "@/lib/rate-limit";
import { readWebhookSecret, webhookAuthorized } from "@/lib/webhook-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!readWebhookSecret()) {
    return jsonError("Lead intake webhook secret is not configured.", 503);
  }
  if (!webhookAuthorized(request)) {
    return jsonError("Unauthorized", 401);
  }
  const limit = await enforceRateLimit(clientBucket(request, "intake"), 30, 60);
  if (!limit.ok) {
    return jsonError("Too many intake requests. Please retry shortly.", 429);
  }
  try {
    const payload = await readJson<IntakePayload>(request);
    const deal = await createIntakeLead(payload, "Webhook");
    return jsonOk(
      {
        id: deal.id,
        entityId: deal.entityId,
        entityName: ENTITIES[deal.entityId].legalName,
        source: deal.source,
        originalSource: deal.originalSource,
        referenceCode: deal.referenceCode ?? null,
        assignedEntity: deal.assignedEntity ?? deal.entityId,
        salesRepId: deal.salesRepId,
        leadScore: deal.leadScore,
        leadTier: deal.leadTier,
      },
      201,
    );
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to intake lead", 400);
  }
}
