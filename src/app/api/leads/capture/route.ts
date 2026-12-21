import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { createIntakeLead, type IntakePayload } from "@/lib/intake";
import { clientBucket, enforceRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const limit = await enforceRateLimit(clientBucket(request, "capture"), 8, 60);
  if (!limit.ok) {
    return jsonError("Too many capture submissions. Please wait a minute and try again.", 429);
  }
  try {
    const payload = await readJson<IntakePayload>(request);
    const deal = await createIntakeLead(payload, "Website - Inquiry");
    return jsonOk(
      {
        id: deal.id,
        entityId: deal.entityId,
        source: deal.source,
      },
      201,
    );
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to capture lead", 400);
  }
}
