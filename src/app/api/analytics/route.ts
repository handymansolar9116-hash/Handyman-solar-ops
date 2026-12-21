import { computeAnalytics, type AnalyticsPeriod } from "@/lib/analytics";
import { jsonOk } from "@/lib/http";
import { readStore } from "@/lib/store";
import type { EntityFilter } from "@/lib/types";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const url = new URL(request.url);
  const period = (url.searchParams.get("period") ?? "monthly") as AnalyticsPeriod;
  const entity = (url.searchParams.get("entity") ?? "all") as EntityFilter;
  const channel = url.searchParams.get("channel") ?? "all";
  const store = await readStore();
  return jsonOk(computeAnalytics(store, period, entity, channel));
}
