import { jsonOk } from "@/lib/http";
import { requireManagement } from "@/lib/rbac";
import { ghostedOpportunity, listCadence, runSlaTick } from "@/lib/sla";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  return jsonOk({ cadence: await listCadence(), ghosted: await ghostedOpportunity() });
}

export async function POST(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  return jsonOk(await runSlaTick());
}
