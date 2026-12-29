import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { requireManagement, requireSuperAdmin } from "@/lib/rbac";
import { approveBroadcast, createBroadcast, listBroadcasts } from "@/lib/sla";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  return jsonOk({ broadcasts: await listBroadcasts() });
}

export async function POST(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{ name?: string; templateName?: string; filters?: Record<string, unknown> }>(request);
    if (!body.name || !body.templateName) return jsonError("name and templateName are required");
    return jsonOk({
      broadcasts: await createBroadcast({
        name: body.name,
        templateName: body.templateName,
        filters: body.filters ?? {},
        createdBy: access.email,
      }),
    });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to create broadcast", 400);
  }
}

export async function PUT(request: Request) {
  const access = await requireSuperAdmin(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{ id?: string }>(request);
    if (!body.id) return jsonError("Broadcast id is required");
    return jsonOk({ broadcasts: await approveBroadcast(body.id, access.email) });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to approve broadcast", 400);
  }
}
