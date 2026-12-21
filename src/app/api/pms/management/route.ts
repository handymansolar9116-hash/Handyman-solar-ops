import { jsonError, jsonOk } from "@/lib/http";
import { readManagementView } from "@/lib/pms-management";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  try {
    return jsonOk(await readManagementView());
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load PMS management view", 502);
  }
}
