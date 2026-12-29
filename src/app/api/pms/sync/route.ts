import { jsonError, jsonOk } from "@/lib/http";
import { gpsSummary } from "@/lib/gps";
import { syncPms } from "@/lib/pms-sync";
import { clientBucket, enforceRateLimit } from "@/lib/rate-limit";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  const limit = await enforceRateLimit(clientBucket(request, "pms-sync"), 2, 30);
  if (!limit.ok) return jsonError("PMS sync is cooling down. Try again in 30 seconds.", 429);
  const overview = await syncPms({ manual: true });
  const gps = await gpsSummary();
  return jsonOk({ ...overview, gps });
}
