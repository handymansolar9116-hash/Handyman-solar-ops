import { sql } from "./db";
import { classifySiteStatus, haversineMeters } from "./geo";
import { previewPmsSnapshot } from "./pms-preview";
import { readPmsOverview } from "./pms-sync";
import type { EntityId } from "./types";

export type WorkerStatus = "on_site" | "en_route" | "off_site" | "checked_out" | "offline";
export type GpsSource = "web_gps" | "owntracks" | "traccar" | "simulator";

export type SiteGeofence = {
  id: string;
  siteName: string;
  entityId: EntityId;
  state: string;
  address: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  active: boolean;
};

export type WorkerLocation = {
  workerId: string;
  pmsProfileId: string | null;
  fullName: string;
  employeeCode: string | null;
  companyId: string | null;
  entityId: EntityId;
  department: string | null;
  team: string | null;
  position: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  speedMps: number | null;
  heading: number | null;
  batteryPct: number | null;
  status: WorkerStatus;
  assignedSiteId: string | null;
  distanceToSiteM: number | null;
  source: GpsSource;
  updatedAt: string;
  stale: boolean;
  monthlyScore: number | null;
};

export type GpsPingInput = {
  workerId?: string;
  employeeCode?: string;
  fullName?: string;
  entityId?: EntityId;
  department?: string;
  team?: string;
  position?: string;
  phone?: string;
  pmsProfileId?: string;
  assignedSiteId?: string;
  lat?: number;
  lng?: number;
  accuracyMeters?: number | null;
  speedMps?: number | null;
  heading?: number | null;
  batteryPct?: number | null;
  checkout?: boolean;
  source: GpsSource;
};

const STALE_MS = 5 * 60 * 1000;

const DEFAULT_SITES: SiteGeofence[] = [
  { id: "site-shah-alam", siteName: "Shah Alam commercial rooftop", entityId: "handyman", state: "Selangor", address: "Persiaran Perusahaan, Shah Alam", lat: 3.0733, lng: 101.5185, radiusMeters: 250, active: true },
  { id: "site-kulim", siteName: "Kulim solar farm", entityId: "handyman", state: "Kedah", address: "Kulim Hi-Tech Park", lat: 5.364, lng: 100.561, radiusMeters: 400, active: true },
  { id: "site-iskandar", siteName: "Iskandar Puteri semi-D", entityId: "genesis", state: "Johor", address: "Medini, Iskandar Puteri", lat: 1.427, lng: 103.63, radiusMeters: 250, active: true },
  { id: "site-ayer-keroh", siteName: "Ayer Keroh factory", entityId: "genesis", state: "Melaka", address: "Ayer Keroh Industrial Area", lat: 2.265, lng: 102.28, radiusMeters: 250, active: true },
  { id: "site-bayan-lepas", siteName: "Bayan Lepas O&M cluster", entityId: "drsolar", state: "Pulau Pinang", address: "Bayan Lepas Free Industrial Zone", lat: 5.294, lng: 100.276, radiusMeters: 250, active: true },
  { id: "site-klang", siteName: "Klang academy demo roof", entityId: "drsolar", state: "Selangor", address: "Klang town centre", lat: 3.044, lng: 101.445, radiusMeters: 200, active: true },
];

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapSite(row: Record<string, unknown>): SiteGeofence {
  return {
    id: String(row.id),
    siteName: String(row.site_name),
    entityId: String(row.entity_id) as EntityId,
    state: String(row.state),
    address: String(row.address),
    lat: Number(row.lat),
    lng: Number(row.lng),
    radiusMeters: Number(row.radius_meters),
    active: Boolean(row.active),
  };
}

export async function ensureSites(): Promise<SiteGeofence[]> {
  const existing = await sql("select id from site_geofences limit 1");
  if (existing.length === 0) {
    for (const site of DEFAULT_SITES) {
      await sql(
        `insert into site_geofences (id, site_name, entity_id, state, address, lat, lng, radius_meters, active)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         on conflict (id) do nothing`,
        [site.id, site.siteName, site.entityId, site.state, site.address, site.lat, site.lng, site.radiusMeters, site.active],
      );
    }
  }
  const rows = await sql<Record<string, unknown>>(
    "select * from site_geofences where active = true order by site_name",
  );
  return rows.map(mapSite);
}

export async function listSites() {
  const sites = await ensureSites();
  const workers = await listWorkers();
  return sites.map((site) => ({
    ...site,
    workerCount: workers.filter((worker) => worker.assignedSiteId === site.id && worker.status !== "checked_out").length,
    onSiteCount: workers.filter((worker) => worker.assignedSiteId === site.id && worker.status === "on_site" && !worker.stale).length,
  }));
}

export async function updateSiteRadius(id: string, radiusMeters: number) {
  const radius = Math.max(50, Math.min(2000, Math.round(radiusMeters)));
  await sql("update site_geofences set radius_meters = $2 where id = $1", [id, radius]);
  return listSites();
}

async function resolveWorker(input: GpsPingInput) {
  if (input.workerId) {
    const rows = await sql<Record<string, unknown>>("select * from worker_locations where worker_id = $1", [input.workerId]);
    if (rows[0]) return rows[0];
  }
  if (input.employeeCode) {
    const rows = await sql<Record<string, unknown>>(
      "select * from worker_locations where employee_code = $1 limit 1",
      [input.employeeCode],
    );
    if (rows[0]) return rows[0];
  }
  const overview = await readPmsOverview().catch(() => previewPmsSnapshot());
  const employee = overview.employees.find(
    (row) => row.id === input.workerId || row.employeeCode === input.employeeCode || row.employeeCode === input.workerId,
  );
  if (!employee && !input.fullName) return null;
  return {
    worker_id: employee?.id ?? input.workerId ?? input.employeeCode,
    pms_profile_id: employee?.id ?? input.pmsProfileId ?? null,
    full_name: employee?.fullName ?? input.fullName,
    employee_code: employee?.employeeCode ?? input.employeeCode ?? null,
    company_id: employee?.entityId ?? input.entityId ?? "handyman",
    entity_id: employee?.entityId ?? input.entityId ?? "handyman",
    department: employee?.department ?? input.department ?? null,
    team: employee?.team ?? input.team ?? null,
    position: employee?.position ?? input.position ?? null,
    phone: employee?.phone ?? input.phone ?? null,
    assigned_site_id: input.assignedSiteId ?? null,
  };
}

function nearestSite(sites: SiteGeofence[], lat: number, lng: number, assignedId?: string | null) {
  const assigned = assignedId ? sites.find((site) => site.id === assignedId && site.active) : undefined;
  if (assigned) {
    return { site: assigned, distance: haversineMeters(lat, lng, assigned.lat, assigned.lng) };
  }
  let best: { site: SiteGeofence; distance: number } | null = null;
  for (const site of sites.filter((row) => row.active)) {
    const distance = haversineMeters(lat, lng, site.lat, site.lng);
    if (!best || distance < best.distance) best = { site, distance };
  }
  return best;
}

export async function recordPing(input: GpsPingInput) {
  const sites = await ensureSites();
  const existing = await resolveWorker(input);
  if (!existing) {
    throw new Error("Unknown worker. Select a PMS profile or employee code first.");
  }
  const workerId = String(existing.worker_id);
  if (input.checkout) {
    await sql(
      `update worker_locations
       set status = 'checked_out', updated_at = now()
       where worker_id = $1`,
      [workerId],
    );
    return readWorker(workerId);
  }
  if (input.lat == null || input.lng == null || !Number.isFinite(input.lat) || !Number.isFinite(input.lng)) {
    throw new Error("Latitude and longitude are required.");
  }
  const assignedSiteId = input.assignedSiteId ?? (existing.assigned_site_id ? String(existing.assigned_site_id) : null);
  const match = nearestSite(sites, input.lat, input.lng, assignedSiteId);
  const status = classifySiteStatus(match?.distance ?? null, match?.site.radiusMeters ?? 250, input.speedMps ?? null);
  await sql(
    `insert into worker_locations (
       worker_id, pms_profile_id, full_name, employee_code, company_id, entity_id, department, team, position, phone,
       lat, lng, accuracy_meters, speed_mps, heading, battery_pct, status, assigned_site_id, distance_to_site_m, source, updated_at
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20, now())
     on conflict (worker_id) do update set
       pms_profile_id = excluded.pms_profile_id,
       full_name = excluded.full_name,
       employee_code = excluded.employee_code,
       company_id = excluded.company_id,
       entity_id = excluded.entity_id,
       department = excluded.department,
       team = excluded.team,
       position = excluded.position,
       phone = excluded.phone,
       lat = excluded.lat,
       lng = excluded.lng,
       accuracy_meters = excluded.accuracy_meters,
       speed_mps = excluded.speed_mps,
       heading = excluded.heading,
       battery_pct = excluded.battery_pct,
       status = excluded.status,
       assigned_site_id = excluded.assigned_site_id,
       distance_to_site_m = excluded.distance_to_site_m,
       source = excluded.source,
       updated_at = now()`,
    [
      workerId,
      existing.pms_profile_id ?? input.pmsProfileId ?? null,
      String(existing.full_name ?? input.fullName ?? workerId),
      existing.employee_code ?? input.employeeCode ?? null,
      existing.company_id ?? existing.entity_id ?? input.entityId ?? "handyman",
      existing.entity_id ?? input.entityId ?? "handyman",
      existing.department ?? input.department ?? null,
      existing.team ?? input.team ?? null,
      existing.position ?? input.position ?? null,
      existing.phone ?? input.phone ?? null,
      input.lat,
      input.lng,
      input.accuracyMeters ?? null,
      input.speedMps ?? null,
      input.heading ?? null,
      input.batteryPct ?? null,
      status,
      match?.site.id ?? assignedSiteId,
      match?.distance ?? null,
      input.source,
    ],
  );
  await sql(
    `insert into worker_location_history (worker_id, lat, lng, accuracy_meters, status, site_id)
     values ($1,$2,$3,$4,$5,$6)`,
    [workerId, input.lat, input.lng, input.accuracyMeters ?? null, status, match?.site.id ?? assignedSiteId],
  );
  return readWorker(workerId);
}

function mapWorker(row: Record<string, unknown>, score: number | null): WorkerLocation {
  const updatedAt = new Date(String(row.updated_at)).toISOString();
  const age = Date.now() - new Date(updatedAt).getTime();
  const stored = String(row.status) as WorkerStatus;
  const stale = stored !== "checked_out" && age > STALE_MS;
  return {
    workerId: String(row.worker_id),
    pmsProfileId: row.pms_profile_id ? String(row.pms_profile_id) : null,
    fullName: String(row.full_name),
    employeeCode: row.employee_code ? String(row.employee_code) : null,
    companyId: row.company_id ? String(row.company_id) : null,
    entityId: String(row.entity_id) as EntityId,
    department: row.department ? String(row.department) : null,
    team: row.team ? String(row.team) : null,
    position: row.position ? String(row.position) : null,
    phone: row.phone ? String(row.phone) : null,
    lat: num(row.lat),
    lng: num(row.lng),
    accuracyMeters: num(row.accuracy_meters),
    speedMps: num(row.speed_mps),
    heading: num(row.heading),
    batteryPct: num(row.battery_pct),
    status: stale ? "offline" : stored,
    assignedSiteId: row.assigned_site_id ? String(row.assigned_site_id) : null,
    distanceToSiteM: num(row.distance_to_site_m),
    source: String(row.source) as GpsSource,
    updatedAt,
    stale,
    monthlyScore: score,
  };
}

export async function listWorkers() {
  await ensureSites();
  await maybeStepSimulator();
  const overview = await readPmsOverview().catch(() => previewPmsSnapshot());
  const scores = new Map(overview.employees.map((row) => [row.id, row.monthlyScore]));
  const rows = await sql<Record<string, unknown>>("select * from worker_locations order by full_name");
  return rows.map((row) => mapWorker(row, scores.get(String(row.pms_profile_id ?? row.worker_id)) ?? null));
}

async function readWorker(workerId: string) {
  const overview = await readPmsOverview().catch(() => previewPmsSnapshot());
  const scores = new Map(overview.employees.map((row) => [row.id, row.monthlyScore]));
  const rows = await sql<Record<string, unknown>>("select * from worker_locations where worker_id = $1", [workerId]);
  if (!rows[0]) return null;
  return mapWorker(rows[0], scores.get(String(rows[0].pms_profile_id ?? rows[0].worker_id)) ?? null);
}

export async function getWorker(workerId: string) {
  const workers = await listWorkers();
  const worker = workers.find((row) => row.workerId === workerId) ?? (await readWorker(workerId));
  if (!worker) return null;
  const history = await sql<Record<string, unknown>>(
    `select lat, lng, accuracy_meters, status, site_id, recorded_at
     from worker_location_history
     where worker_id = $1
     order by recorded_at desc
     limit 40`,
    [workerId],
  );
  return {
    ...worker,
    history: history.map((row) => ({
      lat: Number(row.lat),
      lng: Number(row.lng),
      accuracyMeters: num(row.accuracy_meters),
      status: row.status ? String(row.status) : null,
      siteId: row.site_id ? String(row.site_id) : null,
      recordedAt: new Date(String(row.recorded_at)).toISOString(),
    })),
  };
}

export function parseTrackerPayload(body: Record<string, unknown>): GpsPingInput {
  if (body._type === "location" || (body.lat != null && body.lon != null && body.tid != null)) {
    return {
      employeeCode: String(body.tid ?? body.topic ?? ""),
      workerId: String(body.tid ?? ""),
      lat: num(body.lat) ?? undefined,
      lng: num(body.lon) ?? undefined,
      accuracyMeters: num(body.acc),
      speedMps: num(body.vel) != null ? Number(body.vel) / 3.6 : null,
      heading: num(body.cog),
      batteryPct: num(body.batt),
      source: "owntracks",
    };
  }
  const location = (body.location ?? body) as Record<string, unknown>;
  const coords = (location.coords ?? location) as Record<string, unknown>;
  const battery = (location.battery ?? {}) as Record<string, unknown>;
  if (body.device_id || coords.latitude != null) {
    const level = num(battery.level);
    return {
      employeeCode: String(body.device_id ?? body.id ?? ""),
      workerId: String(body.device_id ?? ""),
      lat: num(coords.latitude) ?? undefined,
      lng: num(coords.longitude) ?? undefined,
      accuracyMeters: num(coords.accuracy),
      speedMps: num(coords.speed),
      heading: num(coords.heading),
      batteryPct: level != null && level <= 1 ? Math.round(level * 100) : level,
      source: "traccar",
    };
  }
  return {
    workerId: typeof body.workerId === "string" ? body.workerId : undefined,
    employeeCode: typeof body.employeeCode === "string" ? body.employeeCode : undefined,
    fullName: typeof body.fullName === "string" ? body.fullName : undefined,
    entityId: typeof body.entityId === "string" ? (body.entityId as EntityId) : undefined,
    department: typeof body.department === "string" ? body.department : undefined,
    team: typeof body.team === "string" ? body.team : undefined,
    position: typeof body.position === "string" ? body.position : undefined,
    phone: typeof body.phone === "string" ? body.phone : undefined,
    pmsProfileId: typeof body.pmsProfileId === "string" ? body.pmsProfileId : undefined,
    assignedSiteId: typeof body.assignedSiteId === "string" ? body.assignedSiteId : undefined,
    lat: num(body.lat) ?? undefined,
    lng: num(body.lng) ?? undefined,
    accuracyMeters: num(body.accuracyMeters),
    speedMps: num(body.speedMps),
    heading: num(body.heading),
    batteryPct: num(body.batteryPct),
    checkout: Boolean(body.checkout),
    source: "web_gps",
  };
}

async function simulatorEnabled() {
  const rows = await sql<{ summary_json: { enabled?: boolean } | string }>(
    "select summary_json from pms_sync_cache where id = 'gps_simulator'",
  );
  if (!rows[0]) return true;
  const value = typeof rows[0].summary_json === "string" ? JSON.parse(rows[0].summary_json) : rows[0].summary_json;
  return value?.enabled !== false;
}

export async function setSimulator(enabled: boolean) {
  await sql(
    `insert into pms_sync_cache (id, synced_at, source, summary_json, employees_json, performance_json, safety_json)
     values ('gps_simulator', now(), 'preview', $1::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)
     on conflict (id) do update set summary_json = excluded.summary_json, synced_at = now()`,
    [JSON.stringify({ enabled })],
  );
  if (enabled) await seedSimulatorWorkers();
  else {
    await sql("update worker_locations set status = 'checked_out', updated_at = now() where source = 'simulator'");
  }
  return { enabled, workers: await listWorkers() };
}

async function seedSimulatorWorkers() {
  const sites = await ensureSites();
  const crew = previewPmsSnapshot().employees.filter((row) => row.isFieldRole);
  const assignments = ["site-shah-alam", "site-kulim", "site-iskandar", "site-ayer-keroh", "site-bayan-lepas"];
  for (const [index, employee] of crew.entries()) {
    const site = sites.find((row) => row.id === assignments[index % assignments.length]) ?? sites[0];
    const jitter = (index + 1) * 0.0004;
    await recordPing({
      workerId: employee.id,
      pmsProfileId: employee.id,
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      entityId: employee.entityId,
      department: employee.department,
      team: employee.team,
      position: employee.position,
      phone: employee.phone,
      assignedSiteId: site.id,
      lat: site.lat + jitter,
      lng: site.lng - jitter,
      accuracyMeters: 8 + index,
      speedMps: 0.2,
      heading: 90,
      batteryPct: 86 - index * 4,
      source: "simulator",
    });
  }
}

async function maybeStepSimulator() {
  if (!(await simulatorEnabled())) return;
  const live = await sql("select worker_id from worker_locations where source <> 'simulator' and status <> 'checked_out' limit 1");
  if (live.length > 0) return;
  const existing = await sql("select worker_id from worker_locations where source = 'simulator' limit 1");
  if (existing.length === 0) {
    await seedSimulatorWorkers();
    return;
  }
  const sites = await ensureSites();
  const rows = await sql<Record<string, unknown>>(
    "select * from worker_locations where source = 'simulator' and status <> 'checked_out'",
  );
  const tick = Date.now() / 15000;
  for (const [index, row] of rows.entries()) {
    const site = sites.find((item) => item.id === String(row.assigned_site_id)) ?? sites[0];
    const angle = tick + index;
    await recordPing({
      workerId: String(row.worker_id),
      assignedSiteId: site.id,
      lat: site.lat + Math.sin(angle) * 0.0012,
      lng: site.lng + Math.cos(angle) * 0.0012,
      accuracyMeters: 6 + (index % 4),
      speedMps: 1.4,
      heading: (angle * 40) % 360,
      batteryPct: Math.max(20, Number(row.battery_pct ?? 80) - 0.01),
      source: "simulator",
    });
  }
}

export async function gpsSummary() {
  const workers = await listWorkers();
  const active = workers.filter((row) => row.status !== "checked_out");
  return {
    simulator: await simulatorEnabled(),
    onSite: active.filter((row) => row.status === "on_site").length,
    enRoute: active.filter((row) => row.status === "en_route").length,
    offSite: active.filter((row) => row.status === "off_site").length,
    offline: active.filter((row) => row.status === "offline").length,
    tracked: active.length,
  };
}
