import { requireViewer } from "@/lib/viewer";
import { jsonOk } from "@/lib/http";
import { readStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const store = await readStore();
  return jsonOk({
    jobs: store.jobs,
    omContracts: store.omContracts,
    cohorts: store.cohorts,
    enrollments: store.enrollments,
  });
}
