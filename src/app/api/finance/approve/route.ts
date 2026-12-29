import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { approveMargin } from "@/lib/finance";
import { updateDeal } from "@/lib/operations";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{ dealId?: string; reason?: string }>(request);
    if (!body.dealId) return jsonError("dealId is required");
    await approveMargin(body.dealId, access.email, body.reason ?? "Margin approved");
    const deal = await updateDeal(body.dealId, { marginApprovalRequired: false });
    return jsonOk({ deal });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to approve margin", 400);
  }
}
