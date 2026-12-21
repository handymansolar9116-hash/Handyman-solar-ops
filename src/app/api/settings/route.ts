import { requireViewer } from "@/lib/viewer";
import { jsonOk, readJson } from "@/lib/http";
import { updateSettings } from "@/lib/operations";
import { readStore } from "@/lib/store";
import type { AutomationSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const store = await readStore();
  return jsonOk({ settings: store.settings });
}

export async function PUT(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const settings = await readJson<AutomationSettings>(request);
  await updateSettings(settings);
  return jsonOk({ settings });
}
