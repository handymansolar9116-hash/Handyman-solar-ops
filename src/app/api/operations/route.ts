import { jsonOk } from "@/lib/http";
import { readStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await readStore();
  return jsonOk({
    jobs: store.jobs,
    omContracts: store.omContracts,
    cohorts: store.cohorts,
    enrollments: store.enrollments,
  });
}
