import { jsonOk } from "@/lib/http";
import { readStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await readStore();
  return jsonOk({
    ok: true,
    deals: store.deals.length,
    usingSampleData: store.usingSampleData,
  });
}
