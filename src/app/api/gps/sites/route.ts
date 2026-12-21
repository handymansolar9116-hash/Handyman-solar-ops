import { listSites, updateSiteRadius } from "@/lib/gps";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  return jsonOk({ sites: await listSites() });
}

export async function PATCH(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson<{ id?: string; radiusMeters?: number }>(request);
  if (!body.id || body.radiusMeters == null) return jsonError("Site id and radiusMeters are required.");
  return jsonOk({ sites: await updateSiteRadius(body.id, body.radiusMeters) });
}
