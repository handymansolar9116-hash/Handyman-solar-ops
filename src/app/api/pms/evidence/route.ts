import { jsonError, jsonOk } from "@/lib/http";
import { signEvidence } from "@/lib/pms-management";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  try {
    const path = new URL(request.url).searchParams.get("path") ?? "";
    return jsonOk(await signEvidence(path));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to open evidence", 400);
  }
}
