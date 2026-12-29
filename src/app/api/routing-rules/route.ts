import { requireViewer } from "@/lib/viewer";
import { requireManagement } from "@/lib/rbac";
import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { saveRoutingRules } from "@/lib/operations";
import { readStore } from "@/lib/store";
import type { RoutingRule } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const store = await readStore();
  return jsonOk({ rules: store.routingRules, settings: store.settings });
}

export async function PUT(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = await readJson<{ rules: RoutingRule[] }>(request);
    const rules = await saveRoutingRules(body.rules);
    return jsonOk({ rules });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to save routing rules", 400);
  }
}
