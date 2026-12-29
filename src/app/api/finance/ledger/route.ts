import { jsonOk } from "@/lib/http";
import { collectionsLedger } from "@/lib/finance";
import { requireManagement } from "@/lib/rbac";
import type { EntityId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireManagement(request);
  if (access instanceof Response) return access;
  const entity = (new URL(request.url).searchParams.get("entity") ?? "all") as EntityId | "all";
  return jsonOk(await collectionsLedger(entity));
}
