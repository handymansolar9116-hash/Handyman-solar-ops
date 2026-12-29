import { requireViewer } from "@/lib/viewer";
import { jsonOk } from "@/lib/http";
import { readStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const store = await readStore();
  const leads = store.deals
    .filter((deal) => deal.fromIntake)
    .slice(0, 12)
    .map((deal) => ({
      id: deal.id,
      title: deal.title,
      contactName: deal.contactName,
      entityId: deal.entityId,
      state: deal.state,
      segment: deal.segment,
      source: deal.source,
      createdAt: deal.createdAt,
    }));
  return jsonOk({ leads });
}
