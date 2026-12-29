import { jsonOk } from "@/lib/http";
import { listDeliveryOutbox } from "@/lib/delivery";
import { requireManagement } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  return jsonOk(await listDeliveryOutbox());
}
