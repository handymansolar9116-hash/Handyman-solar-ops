import { gpsWebhookAuthorized } from "@/lib/gps-auth";
import { parseTrackerPayload, recordPing } from "@/lib/gps";
import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { clientBucket, enforceRateLimit } from "@/lib/rate-limit";
import { getViewerAccess } from "@/lib/rbac";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const webhookOk = gpsWebhookAuthorized(request);
  let viewerEmail = "";
  let canManage = false;
  if (!webhookOk) {
    const access = await getViewerAccess(request);
    if (access instanceof Response) return access;
    viewerEmail = access.email;
    canManage = access.canViewManagementOps;
  }
  const limit = await enforceRateLimit(clientBucket(request, "gps-ping"), 120, 60);
  if (!limit.ok) return jsonError("Too many GPS pings. Please retry shortly.", 429);

  try {
    const body = await readJson<Record<string, unknown>>(request);
    const ping = parseTrackerPayload(body);
    if (webhookOk && ping.source === "web_gps") {
      ping.source = body.device_id ? "traccar" : "owntracks";
    }
    if (!webhookOk && !canManage) {
      const workerId = ping.workerId || ping.employeeCode || "";
      const rows = await sql<{ bound_email: string | null; worker_id: string }>(
        "select worker_id, bound_email from worker_locations where worker_id = $1 or employee_code = $2 limit 1",
        [ping.workerId ?? "", ping.employeeCode ?? workerId],
      );
      const bound = rows[0]?.bound_email?.toLowerCase() ?? "";
      if (bound && bound !== viewerEmail) {
        return jsonError("Forbidden — you can only share GPS for your own worker record", 403);
      }
      if (!bound && rows[0]) {
        await sql("update worker_locations set bound_email = $2 where worker_id = $1", [rows[0].worker_id, viewerEmail]);
      }
      ping.workerId = rows[0]?.worker_id ?? ping.workerId;
    }
    const worker = await recordPing(ping);
    if (!webhookOk && !canManage && worker?.workerId) {
      await sql(
        "update worker_locations set bound_email = coalesce(bound_email, $2) where worker_id = $1",
        [worker.workerId, viewerEmail],
      );
    }
    return jsonOk({ ok: true, worker });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to record GPS ping", 400);
  }
}
