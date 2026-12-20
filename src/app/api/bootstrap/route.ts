import { requireViewer } from "@/lib/viewer";
import { computeEntityPerformance, computeKpis, pipelineByStage } from "@/lib/kpis";
import { jsonOk } from "@/lib/http";
import { readStore } from "@/lib/store";
import type { EntityFilter } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { searchParams } = new URL(request.url);
  const entity = (searchParams.get("entity") as EntityFilter) || "all";
  const store = await readStore();
  return jsonOk({
    store,
    kpis: computeKpis(store, entity),
    entities: computeEntityPerformance(store),
    pipelineByStage: pipelineByStage(store, entity),
  });
}
