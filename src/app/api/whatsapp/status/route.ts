import { jsonOk } from "@/lib/http";
import { requireManagement } from "@/lib/rbac";
import { capiLiveConfigured, externalCallCount, whatsappLiveConfigured } from "@/lib/phase1-runtime";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  return jsonOk({
    whatsapp: whatsappLiveConfigured() ? "live" : "sandbox",
    capi: capiLiveConfigured() ? "live" : "queued",
    externalCalls: await externalCallCount(),
  });
}
