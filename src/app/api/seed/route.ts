import { jsonOk, readJson } from "@/lib/http";
import { clearSampleData, resetSampleData } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson<{ action?: "reset" | "clear" }>(request);
  const store = body.action === "clear" ? await clearSampleData() : await resetSampleData();
  return jsonOk({
    ok: true,
    usingSampleData: store.usingSampleData,
    deals: store.deals.length,
  });
}
