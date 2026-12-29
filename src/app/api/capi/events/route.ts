import { jsonOk } from "@/lib/http";
import { listConversionEvents } from "@/lib/capi";
import { requireManagement } from "@/lib/rbac";
import { capiLiveConfigured } from "@/lib/phase1-runtime";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  return jsonOk({
    mode: capiLiveConfigured() ? "live" : "queued",
    events: await listConversionEvents(),
  });
}
