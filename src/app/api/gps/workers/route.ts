import { getWorker, listWorkers } from "@/lib/gps";
import { jsonError, jsonOk } from "@/lib/http";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  const workerId = new URL(request.url).searchParams.get("workerId");
  if (workerId) {
    const worker = await getWorker(workerId);
    if (!worker) return jsonError("Worker not found", 404);
    return jsonOk({ worker });
  }
  return jsonOk({ workers: await listWorkers() });
}
