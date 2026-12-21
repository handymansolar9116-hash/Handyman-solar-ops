import { requireViewer } from "@/lib/viewer";
import { jsonOk } from "@/lib/http";
import { deskStats, OFFICE_ROLES, roleQueue } from "@/lib/office";
import { readStore } from "@/lib/store";
import type { OfficeRoleId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const store = await readStore();
  const role = new URL(request.url).searchParams.get("role") as OfficeRoleId | null;
  return jsonOk({
    desks: OFFICE_ROLES.map((item) => ({
      ...item,
      stats: deskStats(store, item.id),
    })),
    queue: role ? roleQueue(store, role) : null,
    deals: store.deals.length,
  });
}
