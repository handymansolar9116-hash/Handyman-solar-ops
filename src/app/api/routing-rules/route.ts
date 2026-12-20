import { jsonOk, readJson } from "@/lib/http";
import { saveRoutingRules } from "@/lib/operations";
import { readStore } from "@/lib/store";
import type { RoutingRule } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await readStore();
  return jsonOk({ rules: store.routingRules, settings: store.settings });
}

export async function PUT(request: Request) {
  const body = await readJson<{ rules: RoutingRule[] }>(request);
  const rules = await saveRoutingRules(body.rules);
  return jsonOk({ rules });
}
