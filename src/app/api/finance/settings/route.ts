import { jsonError, jsonOk, payloadError, readJson } from "@/lib/http";
import { readDiscountFloorPct, setDiscountFloorPct } from "@/lib/finance";
import { requireSuperAdmin } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireSuperAdmin(request);
  if (access instanceof Response) return access;
  return jsonOk({ discountFloorPct: await readDiscountFloorPct() });
}

export async function PUT(request: Request) {
  const access = await requireSuperAdmin(request);
  if (access instanceof Response) return access;
  try {
    const body = await readJson<{ discountFloorPct?: number }>(request);
    return jsonOk({ discountFloorPct: await setDiscountFloorPct(Number(body.discountFloorPct), access.email) });
  } catch (error) {
    return payloadError(error) ?? jsonError(error instanceof Error ? error.message : "Unable to save finance settings", 400);
  }
}
