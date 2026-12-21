import { jsonOk } from "@/lib/http";
import { gpsSummary } from "@/lib/gps";
import { readPmsOverview } from "@/lib/pms-sync";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  const overview = await readPmsOverview();
  const gps = await gpsSummary();
  return jsonOk({ ...overview, gps });
}
