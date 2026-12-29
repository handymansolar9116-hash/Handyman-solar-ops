import { requireViewer } from "@/lib/viewer";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { createDeal } from "@/lib/operations";
import { readStore } from "@/lib/store";
import type { NewDealInput } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const store = await readStore();
  return jsonOk({ deals: store.deals });
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = await readJson<NewDealInput>(request);
    if (!body.title || !body.customerName || !body.segment || !body.state) {
      return jsonError("Title, customer, segment, and state are required.");
    }
    const deal = await createDeal(body);
    return jsonOk({ deal }, 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to create deal", 500);
  }
}
