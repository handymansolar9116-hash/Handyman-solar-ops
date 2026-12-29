import { jsonError, jsonOk, readJson } from "@/lib/http";
import { listRoles, removeRole, requireSuperAdmin, upsertRole, type AccessRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireSuperAdmin(request);
  if (access instanceof Response) return access;
  return jsonOk({ roles: await listRoles() });
}

export async function POST(request: Request) {
  const access = await requireSuperAdmin(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{ email?: string; role?: AccessRole }>(request);
    const roles = await upsertRole(body.email ?? "", body.role ?? "management", access.email);
    return jsonOk({ roles });
  } catch (error) {
    const status = error instanceof Error && "status" in error ? Number((error as { status: number }).status) : 400;
    return jsonError(error instanceof Error ? error.message : "Unable to save role", status || 400);
  }
}

export async function DELETE(request: Request) {
  const access = await requireSuperAdmin(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{ email?: string }>(request);
    const roles = await removeRole(body.email ?? "", access.email);
    return jsonOk({ roles });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to remove role", 400);
  }
}
