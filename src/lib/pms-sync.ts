import { sql } from "./db";
import { previewPmsSnapshot, type PmsEmployee, type PmsSnapshot } from "./pms-preview";
import type { EntityId } from "./types";

type Row = Record<string, unknown>;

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

async function supabaseGet(table: string, query: string): Promise<Row[]> {
  const base = process.env.PMS_SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.PMS_SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(`${base}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`${table} query failed (${response.status})`);
  }
  return (await response.json()) as Row[];
}

async function optionalGet(table: string, query: string): Promise<Row[]> {
  try {
    return await supabaseGet(table, query);
  } catch {
    return [];
  }
}

function text(row: Row, key: string): string {
  const value = row[key];
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function num(row: Row, key: string): number | null {
  const value = row[key];
  return typeof value === "number" ? value : value == null ? null : Number(value);
}

export async function syncPms(): Promise<PmsSnapshot> {
  if (!configured()) {
    const preview = previewPmsSnapshot();
    await saveSnapshot(preview);
    return preview;
  }

  try {
    const [companies, departments, teams, positions, profiles, performance, submissions, violations] =
      await Promise.all([
        optionalGet("companies", "select=id,code,display_name,legal_name,name_en"),
        optionalGet("departments", "select=id,company_id,name_en,code"),
        optionalGet("teams", "select=id,name,department_id,company_id"),
        optionalGet("positions", "select=id,name_en,is_field_role,code"),
        optionalGet("profiles", "select=id,employee_id,full_name,phone,company_id,department_id,team_id,position_id,status"),
        optionalGet("monthly_performance", "select=profile_id,company_id,department_id,total_score,period_year,period_month,weeks_expected,weeks_submitted"),
        optionalGet("weekly_submissions", "select=id,profile_id,status,company_id"),
        optionalGet("safety_violations", "select=id,profile_id,company_id,violation_code,is_major,project_ref,incident_date,status"),
      ]);

    const companyById = new Map(companies.map((row) => [text(row, "id"), row]));
    const deptById = new Map(departments.map((row) => [text(row, "id"), row]));
    const teamById = new Map(teams.map((row) => [text(row, "id"), row]));
    const positionById = new Map(positions.map((row) => [text(row, "id"), row]));
    const latestScore = new Map<string, number>();
    for (const row of performance) {
      latestScore.set(text(row, "profile_id"), num(row, "total_score") ?? 0);
    }

    const employees: PmsEmployee[] = profiles
      .filter((row) => !text(row, "status") || text(row, "status") === "approved")
      .map((row) => {
        const company = companyById.get(text(row, "company_id")) ?? {};
        const code = text(company, "code");
        const companyName = text(company, "display_name") || text(company, "name_en") || text(company, "legal_name") || "Handyman Group";
        const position = positionById.get(text(row, "position_id")) ?? {};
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
        };
      });

    const scored = employees.filter((row) => row.monthlyScore != null);
    const averageScore = scored.length
      ? Math.round((scored.reduce((sum, row) => sum + (row.monthlyScore ?? 0), 0) / scored.length) * 10) / 10
      : 0;
    const expected = performance.reduce((sum, row) => sum + (num(row, "weeks_expected") ?? 0), 0);
    const submitted = performance.reduce((sum, row) => sum + (num(row, "weeks_submitted") ?? 0), 0);
    const entities: EntityId[] = ["handyman", "maggen", "genesis", "drsolar"];
    const leaderboardMap = new Map<string, { entityId: EntityId; companyName: string; department: string; total: number; count: number }>();
    for (const employee of employees) {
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

    const snapshot: PmsSnapshot = {
      mode: "live",
      syncedAt: new Date().toISOString(),
      errorMessage: null,
      employees,
      summary: {
        averageScore,
        submissionCompliancePct: expected > 0 ? Math.round((submitted / expected) * 100) : submissions.length ? 100 : 0,
        safetyViolations: violations.filter((row) => text(row, "status") !== "voided").length,
        fieldCrew: employees.filter((row) => row.isFieldRole).length,
        byEntity: entities.map((entityId) => {
          const rows = employees.filter((row) => row.entityId === entityId);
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
      safety: violations.slice(0, 20).map((row) => {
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
    preview.errorMessage = error instanceof Error ? error.message : "PMS sync failed";
    await saveSnapshot(preview);
    return preview;
  }
}

async function saveSnapshot(snapshot: PmsSnapshot) {
  await sql(
    `insert into pms_sync_cache (id, synced_at, source, summary_json, employees_json, performance_json, safety_json, error_message)
     values ('latest', now(), $1, $2::jsonb, $3::jsonb, $4::jsonb, $5::jsonb, $6)
     on conflict (id) do update set
       synced_at = excluded.synced_at,
       source = excluded.source,
       summary_json = excluded.summary_json,
       employees_json = excluded.employees_json,
       performance_json = excluded.performance_json,
       safety_json = excluded.safety_json,
       error_message = excluded.error_message`,
    [
      snapshot.mode === "live" ? "supabase_live" : "preview",
      JSON.stringify(snapshot.summary),
      JSON.stringify(snapshot.employees),
      JSON.stringify(snapshot.leaderboard),
      JSON.stringify(snapshot.safety),
      snapshot.errorMessage,
    ],
  );
}

export async function readPmsOverview(): Promise<PmsSnapshot> {
  const rows = await sql<{
    source: string;
    synced_at: string;
    summary_json: PmsSnapshot["summary"] | string;
    employees_json: PmsEmployee[] | string;
    performance_json: PmsSnapshot["leaderboard"] | string;
    safety_json: PmsSnapshot["safety"] | string;
    error_message: string | null;
  }>("select * from pms_sync_cache where id = 'latest'");
  if (!rows[0]) return syncPms();
  if (configured() && rows[0].source !== "supabase_live") return syncPms();
  const parse = <T,>(value: T | string): T => (typeof value === "string" ? (JSON.parse(value) as T) : value);
  return {
    mode: rows[0].source === "supabase_live" ? "live" : "preview",
    syncedAt: rows[0].synced_at,
    errorMessage: rows[0].error_message,
    summary: parse(rows[0].summary_json),
    employees: parse(rows[0].employees_json),
    leaderboard: parse(rows[0].performance_json),
    safety: parse(rows[0].safety_json),
  };
}
