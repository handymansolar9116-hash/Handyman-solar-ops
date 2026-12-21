import { setSimulator } from "@/lib/gps";
import { jsonOk, readJson } from "@/lib/http";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson<{ enabled?: boolean }>(request).catch(() => ({ enabled: true }));
  return jsonOk(await setSimulator(body.enabled !== false));
}
