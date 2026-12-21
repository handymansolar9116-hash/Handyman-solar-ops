import { sql } from "./db";
import { previewPmsSnapshot, type PmsEmployee, type PmsSnapshot } from "./pms-preview";
import type { EntityId } from "./types";

type Row = Record<string, unknown>;

const PAGE_SIZE = 1000;
const FINAL_SCORE_STATUSES = new Set(["approved", "published"]);
const CORE_TABLES = [
  "companies",
  "departments",
  "teams",
  "positions",
  "profiles",
  "monthly_performance",
  "weekly_submissions",
  "safety_violations",
] as const;

function configured() {
  return Boolean(process.env.PMS_SUPABASE_URL?.trim() && process.env.PMS_SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function mapEntity(code: string, name: string): EntityId {
  const hay = `${code} ${name}`.toUpperCase();
  if (hay.includes("MAGGEN") || code === "MGN" || code === "MG" || code === "MAG") return "maggen";
  if (hay.includes("GENESIS") || code === "GNS" || code === "GS") return "genesis";
  if (hay.includes("DR. SOLAR") || hay.includes("DR SOLAR") || code === "DRS" || code === "DS") return "drsolar";
  return "handyman";
}

async function supabasePage(table: string, query: string, from: number): Promise<Row[]> {
  const base = process.env.PMS_SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.PMS_SUPABASE_SERVICE_ROLE_KEY!;
  const to = from + PAGE_SIZE - 1;
  const response = await fetch(`${base}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Range: `${from}-${to}`,
      Prefer: "count=exact",
    },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`${table} query failed (${response.status})`);
  }
  return (await response.json()) as Row[];
}

async function supabaseGetAll(table: string, query: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; from < 50_000; from += PAGE_SIZE) {
    const page = await supabasePage(table, query, from);
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

async function readTable(table: string, query: string, failures: string[]): Promise<Row[]> {
  try {
    return await supabaseGetAll(table, query);
  } catch (error) {
    failures.push(error instanceof Error ? error.message : `${table} query failed`);
    return [];
  }
}

function text(row: Row, key: string): string {
  const value = row[key];
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function num(row: Row, key: string): number | null {
  const value = row[key];
  if (value == null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mytToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isSuspended(until: string): boolean {
  if (!until) return false;
  return until.slice(0, 10) >= mytToday();
}

function periodKey(row: Row): number {
  return (num(row, "period_year") ?? 0) * 100 + (num(row, "period_month") ?? 0);
}

export async function syncPms(options?: { manual?: boolean }): Promise<PmsSnapshot> {
  if (!configured()) {
    const cached = await readCacheRow();
    if (cached) return snapshotFromRow(cached);
    const preview = previewPmsSnapshot();
    await saveSnapshot(preview);
    return preview;
  }

  const cached = await readCacheRow();
  const cooldown = options?.manual ? MANUAL_SYNC_COOLDOWN_MS : AUTO_SYNC_COOLDOWN_MS;
  if (cached && attemptedRecently(cached, cooldown)) {
    return snapshotFromRow(cached);
  }

  return runSingleFlight(async () => {
    const latest = await readCacheRow();
    if (latest && attemptedRecently(latest, cooldown)) return snapshotFromRow(latest);
    await markAttempt(null);
    return performLiveSync();
  });
}

async function performLiveSync(): Promise<PmsSnapshot> {

  const failures: string[] = [];
  try {
    const [companies, departments, teams, positions, profiles, performance, submissions, violations] =
      await Promise.all([
        readTable("companies", "select=id,code,display_name,legal_name,name_en", failures),
        readTable("departments", "select=id,company_id,name_en,code", failures),
        readTable("teams", "select=id,name,department_id,company_id", failures),
        readTable("positions", "select=id,name_en,is_field_role,code", failures),
        readTable(
          "profiles",
          "select=id,employee_id,full_name,phone,company_id,department_id,team_id,position_id,status,suspended_until",
          failures,
        ),
        readTable(
          "monthly_performance",
          "select=profile_id,company_id,department_id,total_score,period_year,period_month,weeks_expected,weeks_submitted,status&order=period_year.desc,period_month.desc",
          failures,
        ),
        readTable("weekly_submissions", "select=id,profile_id,status,company_id", failures),
        readTable(
          "safety_violations",
          "select=id,profile_id,company_id,violation_code,is_major,project_ref,incident_date,status",
          failures,
        ),
      ]);

    const companyById = new Map(companies.map((row) => [text(row, "id"), row]));
    const deptById = new Map(departments.map((row) => [text(row, "id"), row]));
    const teamById = new Map(teams.map((row) => [text(row, "id"), row]));
    const positionById = new Map(positions.map((row) => [text(row, "id"), row]));

    const latestScore = new Map<string, number>();
    for (const row of performance) {
      if (!FINAL_SCORE_STATUSES.has(text(row, "status"))) continue;
      const profileId = text(row, "profile_id");
      if (!latestScore.has(profileId)) latestScore.set(profileId, num(row, "total_score") ?? 0);
    }

    const latestPeriod = performance.reduce((max, row) => Math.max(max, periodKey(row)), 0);
    const latestMonthRows = latestPeriod
      ? performance.filter((row) => periodKey(row) === latestPeriod)
      : [];
    const expected = latestMonthRows.reduce((sum, row) => sum + (num(row, "weeks_expected") ?? 0), 0);
    const submitted = latestMonthRows.reduce((sum, row) => sum + (num(row, "weeks_submitted") ?? 0), 0);

    const employees: PmsEmployee[] = profiles
      .filter((row) => !text(row, "status") || text(row, "status") === "approved")
      .map((row) => {
        const company = companyById.get(text(row, "company_id")) ?? {};
        const code = text(company, "code");
        const companyName =
          text(company, "display_name") || text(company, "name_en") || text(company, "legal_name") || "Handyman Group";
        const position = positionById.get(text(row, "position_id")) ?? {};
        const suspendedUntil = text(row, "suspended_until") || null;
        return {
          id: text(row, "id"),
          employeeCode: text(row, "employee_id"),
          fullName: text(row, "full_name"),
          phone: text(row, "phone"),
          entityId: mapEntity(code, companyName),
          companyName,
          department: text(deptById.get(text(row, "department_id")) ?? {}, "name_en") || "Unassigned",
          team: text(teamById.get(text(row, "team_id")) ?? {}, "name") || "—",
          position: text(position, "name_en") || "Staff",
          isFieldRole: Boolean(position.is_field_role),
          monthlyScore: latestScore.get(text(row, "id")) ?? null,
          suspended: isSuspended(suspendedUntil ?? ""),
          suspendedUntil,
        };
      });

    const active = employees.filter((row) => !row.suspended);
    const scored = active.filter((row) => row.monthlyScore != null);
    const averageScore = scored.length
      ? Math.round((scored.reduce((sum, row) => sum + (row.monthlyScore ?? 0), 0) / scored.length) * 10) / 10
      : 0;
    const entities: EntityId[] = ["handyman", "maggen", "genesis", "drsolar"];
    const leaderboardMap = new Map<
      string,
      { entityId: EntityId; companyName: string; department: string; total: number; count: number }
    >();
    for (const employee of active) {
      const key = `${employee.entityId}:${employee.department}`;
      const current = leaderboardMap.get(key) ?? {
        entityId: employee.entityId,
        companyName: employee.companyName,
        department: employee.department,
        total: 0,
        count: 0,
      };
      if (employee.monthlyScore != null) {
        current.total += employee.monthlyScore;
        current.count += 1;
      }
      leaderboardMap.set(key, current);
    }

    const confirmed = violations.filter((row) => text(row, "status") === "confirmed");
    const projectNote = await syncProjectGeofences(companyById, failures);
    const coreFailed = failures.some((message) => CORE_TABLES.some((table) => message.startsWith(table)));
    const partialSync = failures.length > 0;
    const errorMessage = failures.length
      ? `${coreFailed ? "Partial PMS sync" : "PMS sync warning"}: ${failures.join("; ")}${projectNote ? `. ${projectNote}` : ""}`
      : projectNote;

    const snapshot: PmsSnapshot = {
      mode: "live",
      partialSync,
      syncedAt: new Date().toISOString(),
      errorMessage,
      employees,
      summary: {
        averageScore,
        submissionCompliancePct: expected > 0 ? Math.round((submitted / expected) * 100) : submissions.length ? 100 : 0,
        safetyViolations: confirmed.length,
        fieldCrew: active.filter((row) => row.isFieldRole).length,
        suspendedStaff: employees.filter((row) => row.suspended).length,
        byEntity: entities.map((entityId) => {
          const rows = active.filter((row) => row.entityId === entityId);
          const scores = rows.filter((row) => row.monthlyScore != null);
          return {
            entityId,
            averageScore: scores.length
              ? Math.round((scores.reduce((sum, row) => sum + (row.monthlyScore ?? 0), 0) / scores.length) * 10) / 10
              : 0,
            fieldCrew: rows.filter((row) => row.isFieldRole).length,
            submissions: rows.length,
          };
        }),
      },
      leaderboard: [...leaderboardMap.values()]
        .map((row) => ({
          entityId: row.entityId,
          companyName: row.companyName,
          department: row.department,
          averageScore: row.count ? Math.round((row.total / row.count) * 10) / 10 : 0,
          headcount: row.count,
        }))
        .sort((a, b) => b.averageScore - a.averageScore),
      safety: confirmed.slice(0, 20).map((row) => {
        const employee = employees.find((item) => item.id === text(row, "profile_id"));
        return {
          id: text(row, "id"),
          employeeName: employee?.fullName ?? "Unknown",
          entityId: employee?.entityId ?? "handyman",
          code: text(row, "violation_code"),
          major: Boolean(row.is_major),
          site: text(row, "project_ref"),
          date: text(row, "incident_date"),
        };
      }),
    };
    await saveSnapshot(snapshot);
    return snapshot;
  } catch (error) {
    const preview = previewPmsSnapshot();
    preview.mode = "preview";
    preview.partialSync = true;
    preview.errorMessage = error instanceof Error ? error.message : "PMS sync failed";
    await saveSnapshot(preview);
    return preview;
  }
}

async function syncProjectGeofences(companyById: Map<string, Row>, failures: string[]): Promise<string | null> {
  let projects: Row[] = [];
  try {
    projects = await supabaseGetAll(
      "projects",
      "select=id,site_name,address,location_url,outstation_state,lat,lng,company_id,project_code",
    );
  } catch {
    try {
      projects = await supabaseGetAll(
        "projects",
        "select=id,site_name,address,location_url,outstation_state,company_id,project_code",
      );
      failures.push("projects coordinates unavailable");
    } catch (error) {
      failures.push(error instanceof Error ? error.message : "projects query failed");
      return null;
    }
  }

  const located = projects.filter((row) => num(row, "lat") != null && num(row, "lng") != null);
  if (located.length === 0) return null;

  for (const row of located) {
    const company = companyById.get(text(row, "company_id")) ?? {};
    const companyName =
      text(company, "display_name") || text(company, "name_en") || text(company, "legal_name") || "Handyman Group";
    const siteName = text(row, "site_name") || text(row, "project_code") || "PMS project site";
    await sql(
      `insert into site_geofences (id, site_name, entity_id, state, address, lat, lng, radius_meters, active)
       values ($1,$2,$3,$4,$5,$6,$7,250,true)
       on conflict (id) do update set
         site_name = excluded.site_name,
         entity_id = excluded.entity_id,
         state = excluded.state,
         address = excluded.address,
         lat = excluded.lat,
         lng = excluded.lng,
         active = true`,
      [
        `pms-${text(row, "id")}`,
        siteName,
        mapEntity(text(company, "code"), companyName),
        text(row, "outstation_state") || "Peninsular Malaysia",
        text(row, "address") || text(row, "location_url") || siteName,
        num(row, "lat"),
        num(row, "lng"),
      ],
    );
  }

  await sql("update site_geofences set active = false where id like 'site-%'");
  return `${located.length} PMS project sites synced`;
}

const AUTO_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const MANUAL_SYNC_COOLDOWN_MS = 30 * 1000;

type SyncGate = {
  inFlight: Promise<PmsSnapshot> | null;
};

const gate = globalThis as unknown as { pmsSyncGate?: SyncGate };

function syncGate(): SyncGate {
  gate.pmsSyncGate ??= { inFlight: null };
  return gate.pmsSyncGate;
}

async function saveSnapshot(snapshot: PmsSnapshot) {
  const source = snapshot.mode !== "live" ? "preview" : snapshot.partialSync ? "supabase_partial" : "supabase_live";
  const preview = source === "preview";
  await sql(
    `insert into pms_sync_cache (
       id, synced_at, source, summary_json, employees_json, performance_json, safety_json, error_message,
       is_preview, last_attempted_at, last_synced_at, last_error
     )
     values ('latest', now(), $1, $2::jsonb, $3::jsonb, $4::jsonb, $5::jsonb, $6, $7, now(), now(), $6)
     on conflict (id) do update set
       synced_at = excluded.synced_at,
       source = excluded.source,
       summary_json = excluded.summary_json,
       employees_json = excluded.employees_json,
       performance_json = excluded.performance_json,
       safety_json = excluded.safety_json,
       error_message = excluded.error_message,
       is_preview = excluded.is_preview,
       last_attempted_at = excluded.last_attempted_at,
       last_synced_at = excluded.last_synced_at,
       last_error = excluded.last_error`,
    [
      source,
      JSON.stringify({ ...snapshot.summary, partialSync: snapshot.partialSync }),
      JSON.stringify(snapshot.employees),
      JSON.stringify(snapshot.leaderboard),
      JSON.stringify(snapshot.safety),
      snapshot.errorMessage,
      preview,
    ],
  );
}

async function markAttempt(error: string | null) {
  await sql(
    `update pms_sync_cache
     set last_attempted_at = now(), last_error = $1
     where id = 'latest'`,
    [error],
  );
}

type CacheRow = {
  source: string;
  synced_at: string;
  summary_json: (PmsSnapshot["summary"] & { partialSync?: boolean }) | string;
  employees_json: PmsEmployee[] | string;
  performance_json: PmsSnapshot["leaderboard"] | string;
  safety_json: PmsSnapshot["safety"] | string;
  error_message: string | null;
  is_preview?: boolean;
  last_attempted_at?: string | null;
  last_synced_at?: string | null;
  last_error?: string | null;
};

async function readCacheRow(): Promise<CacheRow | null> {
  const rows = await sql<CacheRow>("select * from pms_sync_cache where id = 'latest'");
  return rows[0] ?? null;
}

function snapshotFromRow(row: CacheRow): PmsSnapshot {
  const parse = <T,>(value: T | string): T => (typeof value === "string" ? (JSON.parse(value) as T) : value);
  const summary = parse(row.summary_json);
  const live = row.source === "supabase_live" || row.source === "supabase_partial";
  return {
    mode: live ? "live" : "preview",
    partialSync: row.source === "supabase_partial" || Boolean(summary.partialSync),
    syncedAt: row.synced_at,
    errorMessage: row.error_message,
    summary: {
      ...summary,
      suspendedStaff: summary.suspendedStaff ?? 0,
    },
    employees: parse(row.employees_json).map((item) => ({
      ...item,
      suspended: Boolean(item.suspended),
      suspendedUntil: item.suspendedUntil ?? null,
    })),
    leaderboard: parse(row.performance_json),
    safety: parse(row.safety_json),
  };
}

function attemptedRecently(row: CacheRow | null, windowMs: number): boolean {
  const stamp = row?.last_attempted_at ?? row?.synced_at;
  if (!stamp) return false;
  return Date.now() - new Date(stamp).getTime() < windowMs;
}

async function runSingleFlight(task: () => Promise<PmsSnapshot>): Promise<PmsSnapshot> {
  const current = syncGate();
  if (current.inFlight) return current.inFlight;
  current.inFlight = task().finally(() => {
    current.inFlight = null;
  });
  return current.inFlight;
}

export async function readPmsOverview(): Promise<PmsSnapshot & { lastAttemptedAt: string | null; isPreview: boolean }> {
  const cached = await readCacheRow();
  if (!configured()) {
    if (cached) {
      return { ...snapshotFromRow(cached), lastAttemptedAt: cached.last_attempted_at ?? cached.synced_at, isPreview: true };
    }
    const preview = await syncPms();
    return { ...preview, lastAttemptedAt: preview.syncedAt, isPreview: true };
  }

  if (!cached) {
    const fresh = await syncPms();
    return { ...fresh, lastAttemptedAt: fresh.syncedAt, isPreview: fresh.mode !== "live" };
  }

  return {
    ...snapshotFromRow(cached),
    lastAttemptedAt: cached.last_attempted_at ?? cached.synced_at,
    isPreview: cached.source === "preview" || cached.is_preview === true,
  };
}
