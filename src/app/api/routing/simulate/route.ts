import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { routeLead } from "@/lib/routing";
import { readStore } from "@/lib/store";
import type { SimulateLeadInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson<SimulateLeadInput>(request);
  if (!body.segment || !body.state || !body.intent) {
    return jsonError("Segment, state, and intent are required.");
  }
  const store = await readStore();
  const match = routeLead(
    {
      customerName: body.customerName || "Simulated lead",
      segment: body.segment,
      state: body.state,
      intent: body.intent,
      notes: body.notes,
      systemKwp: body.systemKwp,
      valueMyr: body.valueMyr,
    },
    store.routingRules,
  );
  return jsonOk({ match });
}
