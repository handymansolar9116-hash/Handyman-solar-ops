import { getViewerAccess } from "@/lib/rbac";
import { jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await getViewerAccess(request);
  if (access instanceof Response) return access;
  return jsonOk({
    email: access.email,
    role: access.role,
    canViewManagementOps: access.canViewManagementOps,
    isSuperAdmin: access.isSuperAdmin,
    salesRepId: access.salesRepId,
  });
}
