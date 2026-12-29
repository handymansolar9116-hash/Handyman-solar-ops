import { requireManagement } from "@/lib/rbac";
import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { resetPreviewManagement } from "@/lib/pms-management";
import { resetPhase1 } from "@/lib/phase1-reset";
import { clearSampleData, resetSampleData } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireManagement(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = await readJson<{ action?: "reset" | "clear" }>(request);
    const store = body.action === "clear" ? await clearSampleData() : await resetSampleData();
    await resetPreviewManagement();
    await resetPhase1();
    return jsonOk({
      ok: true,
      usingSampleData: store.usingSampleData,
      deals: store.deals.length,
    });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to reset sample data", 400);
  }
}
