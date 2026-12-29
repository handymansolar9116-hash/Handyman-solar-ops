import { requireIdentity, type Identity } from "../../cursor/identity";
import { sql } from "./db";

export type AccessRole = "super_admin" | "management" | "staff";

export type ViewerAccess = {
  identity: Identity;
  email: string;
  role: AccessRole;
  canViewManagementOps: boolean;
  isSuperAdmin: boolean;
  salesRepId: string | null;
};

const FORBIDDEN = "Forbidden — Super Admin or assigned management access required";

function emailsFromEnv(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function roleForEmail(email: string): Promise<AccessRole> {
  if (emailsFromEnv("SUPER_ADMIN_EMAILS").includes(email)) return "super_admin";
  if (emailsFromEnv("MANAGEMENT_EMAILS").includes(email)) return "management";

  const rows = await sql<{ role: AccessRole }>("select role from access_roles where email = $1", [email]);
  if (rows[0]?.role) return rows[0].role;

  const admins = await sql<{ email: string }>("select email from access_roles where role = 'super_admin' limit 1");
  if (admins.length === 0 && emailsFromEnv("SUPER_ADMIN_EMAILS").length === 0) {
    await sql(
      `insert into access_roles (email, role, assigned_by, created_at, updated_at)
       values ($1, 'super_admin', 'bootstrap', now(), now())
       on conflict (email) do nothing`,
      [email],
    );
    const granted = await sql<{ role: AccessRole }>("select role from access_roles where email = $1", [email]);
    if (granted[0]?.role === "super_admin") return "super_admin";
  }
  return "staff";
}

export async function getViewerAccess(request: Request): Promise<ViewerAccess | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const identityEmail = normalizeEmail(identity.email || "");
  let email = identityEmail;
  let role = identityEmail ? await roleForEmail(identityEmail) : "staff";
  if (identity.simulated) {
    const smokeEmail = request.headers.get("x-smoke-email");
    if (smokeEmail) email = normalizeEmail(smokeEmail);
  }
  if (identity.simulated) {
    const smokeRole = request.headers.get("x-smoke-role");
    if (smokeRole === "staff" || smokeRole === "management" || smokeRole === "super_admin") {
      role = smokeRole;
    }
  }
  const binding = email
    ? await sql<{ sales_rep_id: string | null }>("select sales_rep_id from access_roles where email = $1", [email])
    : [];
  return {
    identity,
    email,
    role,
    canViewManagementOps: role === "super_admin" || role === "management",
    isSuperAdmin: role === "super_admin",
    salesRepId: binding[0]?.sales_rep_id ?? null,
  };
}

export async function requireWhatsAppAccess(request: Request): Promise<ViewerAccess | Response> {
  const access = await getViewerAccess(request);
  if (access instanceof Response) return access;
  if (access.canViewManagementOps || access.salesRepId) return access;
  return Response.json({ error: "Forbidden — WhatsApp inbox is limited to management and assigned sales reps" }, { status: 403 });
}

export async function requireManagement(request: Request): Promise<ViewerAccess | Response> {
  const access = await getViewerAccess(request);
  if (access instanceof Response) return access;
  if (!access.canViewManagementOps) {
    return Response.json({ error: FORBIDDEN }, { status: 403 });
  }
  return access;
}

export async function requireSuperAdmin(request: Request): Promise<ViewerAccess | Response> {
  const access = await getViewerAccess(request);
  if (access instanceof Response) return access;
  if (!access.isSuperAdmin) {
    return Response.json({ error: FORBIDDEN }, { status: 403 });
  }
  return access;
}

export async function listRoles() {
  return sql<{ email: string; role: AccessRole; assigned_by: string | null; updated_at: string }>(
    "select email, role, assigned_by, updated_at from access_roles order by role, email",
  );
}

export async function upsertRole(email: string, role: AccessRole, assignedBy: string) {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes("@")) throw new Error("A valid email is required.");
  if (role !== "management" && role !== "super_admin" && role !== "staff") throw new Error("Invalid role.");
  await sql(
    `insert into access_roles (email, role, assigned_by, created_at, updated_at)
     values ($1, $2, $3, now(), now())
     on conflict (email) do update set role = excluded.role, assigned_by = excluded.assigned_by, updated_at = now()`,
    [normalized, role, assignedBy],
  );
  return listRoles();
}

export async function removeRole(email: string, actorEmail: string) {
  const normalized = normalizeEmail(email);
  const rows = await sql<{ role: AccessRole }>("select role from access_roles where email = $1", [normalized]);
  if (rows[0]?.role === "super_admin") {
    const admins = await sql<{ count: string | number }>(
      "select count(*)::int as count from access_roles where role = 'super_admin'",
    );
    if (Number(admins[0]?.count ?? 0) <= 1) {
      throw new Error("The last Super Admin cannot be removed.");
    }
    if (normalized === normalizeEmail(actorEmail) && Number(admins[0]?.count ?? 0) <= 1) {
      throw new Error("The last Super Admin cannot remove themselves.");
    }
  }
  await sql("delete from access_roles where email = $1", [normalized]);
  return listRoles();
}
