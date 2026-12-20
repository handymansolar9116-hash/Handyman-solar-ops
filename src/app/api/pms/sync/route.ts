import { jsonOk } from "@/lib/http";
import { gpsSummary } from "@/lib/gps";
import { syncPms } from "@/lib/pms-sync";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const overview = await syncPms();
  const gps = await gpsSummary();
  return jsonOk({ ...overview, gps });
}
