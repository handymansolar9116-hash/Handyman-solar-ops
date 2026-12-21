import { listSites } from "@/lib/gps";
import { jsonOk } from "@/lib/http";
import { readPmsOverview } from "@/lib/pms-sync";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const overview = await readPmsOverview();
  const sites = await listSites();
  return jsonOk({
    employees: overview.employees
      .filter((row) => row.isFieldRole && !row.suspended)
      .map((row) => ({
        id: row.id,
        employeeCode: row.employeeCode,
        fullName: row.fullName,
        entityId: row.entityId,
        department: row.department,
        team: row.team,
        position: row.position,
        phone: row.phone,
      })),
    sites: sites.map((site) => ({
      id: site.id,
      siteName: site.siteName,
      lat: site.lat,
      lng: site.lng,
      radiusMeters: site.radiusMeters,
    })),
  });
}
