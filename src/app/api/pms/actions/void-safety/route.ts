import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { voidSafety } from "@/lib/pms-management";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{ id?: string; voidReason?: string }>(request);
    return jsonOk(await voidSafety(access.email, body));
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to void safety violation", 400);
  }
}
