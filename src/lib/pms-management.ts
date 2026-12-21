import { sql } from "./db";
import { previewPmsSnapshot } from "./pms-preview";
import type { EntityId } from "./types";

export type ManagementView = {
  mode: "preview" | "live";
  performance: Array<Record<string, unknown>>;
  weekly: Array<Record<string, unknown>>;
  safety: Array<Record<string, unknown>>;
  projects: Array<Record<string, unknown>>;
  assessments: Array<Record<string, unknown>>;
  audit: Array<Record<string, unknown>>;
};

type Row = Record<string, unknown>;

const PAGE_SIZE = 1000;

function liveConfigured() {
  return Boolean(process.env.PMS_SUPABASE_URL?.trim() && process.env.PMS_SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function text(row: Row, key: string): string {
  const value = row[key];
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function mapEntity(code: string, name: string): EntityId {
  const hay = `${code} ${name}`.toUpperCase();
  if (hay.includes("MAGGEN") || code === "MGN" || code === "MG" || code === "MAG") return "maggen";
  if (hay.includes("GENESIS") || code === "GNS" || code === "GS") return "genesis";
  if (hay.includes("DR. SOLAR") || hay.includes("DR SOLAR") || code === "DRS" || code === "DS") return "drsolar";
  return "handyman";
}

function previewView(): ManagementView {
  const employees = previewPmsSnapshot().employees;
  return {
    mode: "preview",
    performance: employees.map((employee, index) => ({
      id: `mp-${employee.id}`,
      profile_id: employee.id,
      employee_name: employee.fullName,
      employee_code: employee.employeeCode,
      entity_id: employee.entityId,
      period_year: 2026,
      period_month: 12,
      status: index === 0 ? "pending_final_approval" : "approved",
      daily_score: 88 + (index % 5),
      weekly_score: 86 + (index % 4),
      safety_score: 95,
      director_score: index === 0 ? null : 90,
      director_pending: index === 0,
      total_score: employee.monthlyScore,
      management_remarks: index === 0 ? "" : "On track",
    })),
    weekly: [
      {
        id: "ws-1",
        profile_id: "pms-hg-02",
        employee_name: "Jason Lim",
        employee_code: "HG-1188",
        entity_id: "handyman",
        period_year: 2026,
        period_month: 12,
        week_no: 2,
        status: "missing",
        is_late: true,
        is_waived: false,
        waiver_reason: null,
      },
      {
        id: "ws-2",
        profile_id: "pms-gs-02",
        employee_name: "Farid Hassan",
        employee_code: "GS-3119",
        entity_id: "genesis",
        period_year: 2026,
        period_month: 12,
        week_no: 1,
        status: "submitted",
        is_late: false,
        is_waived: false,
        waiver_reason: null,
      },
      {
        id: "ws-3",
        profile_id: "pms-ds-01",
        employee_name: "Siti Zulaikha",
        employee_code: "DS-4102",
        entity_id: "drsolar",
        period_year: 2026,
        period_month: 12,
        week_no: 2,
        status: "submitted",
        is_late: true,
        is_waived: false,
        waiver_reason: null,
      },
    ],
    safety: [
      {
        id: "sv-1",
        profile_id: "pms-gs-02",
        employee_name: "Farid Hassan",
        entity_id: "genesis",
        violation_code: "PPE-02",
        deduction: 5,
        is_major: false,
        project_ref: "GS-ISK-12",
        incident_date: "2026-12-12",
        status: "confirmed",
        void_reason: null,
      },
      {
        id: "sv-2",
        profile_id: "pms-hg-01",
        employee_name: "Hafiz Ismail",
        entity_id: "handyman",
        violation_code: "HARNESS-01",
        deduction: 10,
        is_major: true,
        project_ref: "HG-SA-01",
        incident_date: "2026-12-08",
        status: "voided",
        void_reason: "Duplicate report from site supervisor",
      },
    ],
    projects: [
      {
        id: "prj-1",
        project_code: "HG-SA-01",
        site_name: "Shah Alam commercial rooftop",
        status: "in_progress",
        capacity_kwp: 120,
        entity_id: "handyman",
        reports: [
          {
            id: "rpt-1",
            report_date: "2026-12-18",
            stage: "installation",
            status: "submitted",
            files: [{ id: "file-1", original_filename: "roof-progress.jpg", storage_path: "reports/rpt-1/roof-progress.jpg" }],
          },
        ],
      },
    ],
    assessments: [
      {
        id: "ca-1",
        profile_id: "pms-hg-01",
        period_year: 2026,
        period_month: 12,
        kpi_code: "DIRECTOR_LEADERSHIP",
        score: 18,
        max_points: 20,
        remarks: "Crew coaching on Shah Alam job",
      },
    ],
    audit: [],
  };
}

async function readPreview(): Promise<ManagementView> {
  const rows = await sql<{ payload_json: ManagementView | string }>(
    "select payload_json from pms_management_preview where id = 'current'",
  );
  if (!rows[0]) {
    const fresh = previewView();
    await savePreview(fresh);
    return { ...fresh, audit: await listAudit() };
  }
  const payload = typeof rows[0].payload_json === "string" ? JSON.parse(rows[0].payload_json) : rows[0].payload_json;
  return { ...previewView(), ...payload, mode: "preview", audit: await listAudit() };
}

export async function resetPreviewManagement() {
  if (liveConfigured()) return;
  await savePreview(previewView());
}

async function savePreview(view: ManagementView) {
  const payload = { ...view, audit: [] };
  await sql(
    `insert into pms_management_preview (id, payload_json, updated_at)
     values ('current', $1::jsonb, now())
     on conflict (id) do update set payload_json = excluded.payload_json, updated_at = now()`,
    [JSON.stringify(payload)],
  );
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
  if (!response.ok) throw new Error(`${table} read failed (${response.status})`);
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

function assertSafeId(id: string) {
  if (!/^[A-Za-z0-9._:-]+$/.test(id)) throw new Error("Invalid record id.");
}

async function supabasePatch(table: string, id: string, patch: Record<string, unknown>) {
  assertSafeId(id);
  const base = process.env.PMS_SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.PMS_SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(`${base}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error(`${table} update failed (${response.status})`);
  return response.json();
}

async function supabaseInsert(table: string, row: Record<string, unknown>) {
  const base = process.env.PMS_SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.PMS_SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(`${base}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error(`${table} insert failed (${response.status})`);
  return response.json();
}

export async function listAudit() {
  return sql<Record<string, unknown>>(
    `select actor_email, action_type, target_id, payload_json, mode, created_at
     from pms_management_audit_log
     order by created_at desc
     limit 30`,
  );
}

async function writeAudit(actor: string, action: string, targetId: string, payload: unknown, mode: string) {
  await sql(
    `insert into pms_management_audit_log (actor_email, action_type, target_id, payload_json, mode)
     values ($1, $2, $3, $4::jsonb, $5)`,
    [actor, action, targetId, JSON.stringify(payload), mode],
  );
}

function companyLookup(companies: Row[]) {
  return new Map(
    companies.map((company) => {
      const name = text(company, "display_name") || text(company, "legal_name") || text(company, "name_en");
      return [
        text(company, "id"),
        {
          name,
          entityId: mapEntity(text(company, "code"), name),
        },
      ];
    }),
  );
}

export async function readManagementView(): Promise<ManagementView> {
  if (!liveConfigured()) return readPreview();
  const [companies, profiles, performance, weekly, periods, safety, projects, reports, files, assessments] = await Promise.all([
    supabaseGetAll("companies", "select=id,code,display_name,legal_name,name_en"),
    supabaseGetAll("profiles", "select=id,employee_id,full_name,email,company_id,department_id,team_id,position_id,status,suspended_until"),
    supabaseGetAll(
      "monthly_performance",
      "select=id,profile_id,company_id,period_year,period_month,status,daily_score,weekly_score,safety_score,team_score,duties_score,director_score,director_pending,total_score,reviewed_at,approved_at,management_remarks,projects_completed,kwp_completed,rework_count&order=period_year.desc,period_month.desc",
    ),
    supabaseGetAll(
      "weekly_submissions",
      "select=id,submission_no,profile_id,employee_code,company_id,reporting_period_id,period_year,period_month,status,submitted_at,is_late,is_waived,waiver_reason,accepted_at,return_reason",
    ),
    supabaseGetAll(
      "reporting_periods",
      "select=id,period_year,period_month,week_no,start_date,end_date,submission_deadline,is_locked",
    ),
    supabaseGetAll(
      "safety_violations",
      "select=id,company_id,profile_id,violation_code,deduction,is_major,project_ref,site_details,incident_date,remarks,status,confirmed_at,voided_at,void_reason",
    ),
    supabaseGetAll(
      "projects",
      "select=id,company_id,project_code,site_name,project_type,capacity_kwp,status,started_on,completed_on,client_name,outstation_state,lat,lng",
    ),
    supabaseGetAll(
      "installation_reports",
      "select=id,company_id,project_id,report_date,stage,author_id,flagged,status,review_status,submitted_at",
    ),
    supabaseGetAll(
      "installation_report_files",
      "select=id,report_id,company_id,slot,storage_path,original_filename,detected_mime,size_bytes,upload_status,deleted_at",
    ),
    supabaseGetAll(
      "c_level_assessments",
      "select=id,profile_id,company_id,period_year,period_month,kpi_code,score,max_points,remarks,assessed_at",
    ),
  ]);

  const companiesById = companyLookup(companies);
  const profilesById = new Map(profiles.map((profile) => [text(profile, "id"), profile]));
  const periodsById = new Map(periods.map((period) => [text(period, "id"), period]));

  const decorate = (row: Row) => {
    const profile = profilesById.get(text(row, "profile_id"));
    const company = companiesById.get(text(row, "company_id") || text(profile ?? {}, "company_id"));
    return {
      ...row,
      employee_name: text(profile ?? {}, "full_name") || text(row, "employee_code"),
      employee_code: text(profile ?? {}, "employee_id") || text(row, "employee_code"),
      entity_id: company?.entityId ?? "handyman",
      company_name: company?.name ?? "",
    };
  };

  const submittedKeys = new Set(
    weekly.map((row) => `${text(row, "profile_id")}:${text(row, "reporting_period_id")}`),
  );
  const missingWeeks: Row[] = [];
  const activeProfiles = profiles.filter((profile) => text(profile, "status") !== "suspended");
  const recentCutoff = Date.now() - 60 * 24 * 60 * 60 * 1000;
  for (const period of periods) {
    if (period.is_locked === true) continue;
    const end = Date.parse(text(period, "end_date"));
    if (Number.isFinite(end) && end < recentCutoff) continue;
    for (const profile of activeProfiles) {
      const key = `${text(profile, "id")}:${text(period, "id")}`;
      if (submittedKeys.has(key)) continue;
      missingWeeks.push({
        id: `missing:${text(profile, "id")}:${text(period, "id")}`,
        profile_id: text(profile, "id"),
        reporting_period_id: text(period, "id"),
        employee_code: text(profile, "employee_id"),
        company_id: text(profile, "company_id"),
        period_year: period.period_year,
        period_month: period.period_month,
        week_no: period.week_no,
        status: "missing",
        is_late: true,
        is_waived: false,
        waiver_reason: null,
      });
    }
  }

  return {
    mode: "live",
    performance: performance.map(decorate),
    weekly: [...weekly, ...missingWeeks].map((row) => {
      const period = periodsById.get(text(row, "reporting_period_id"));
      return {
        ...decorate(row),
        week_no: row.week_no ?? period?.week_no ?? null,
        start_date: period?.start_date ?? null,
        end_date: period?.end_date ?? null,
      };
    }),
    safety: safety.map(decorate),
    projects: projects.map((project) => {
      const company = companiesById.get(text(project, "company_id"));
      return {
        ...project,
        entity_id: company?.entityId ?? "handyman",
        company_name: company?.name ?? "",
        reports: reports
          .filter((report) => report.project_id === project.id)
          .map((report) => ({
            ...report,
            files: files.filter((file) => file.report_id === report.id && !file.deleted_at),
          })),
      };
    }),
    assessments: assessments.map(decorate),
    audit: await listAudit(),
  };
}

export async function directorReview(
  actor: string,
  input: { id?: string; directorScore?: number; managementRemarks?: string; status?: string },
) {
  if (!input.id) throw new Error("Performance row id is required.");
  if (input.directorScore == null || input.directorScore < 0 || input.directorScore > 100) {
    throw new Error("director_score must be between 0 and 100.");
  }
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    director_score: input.directorScore,
    director_pending: false,
    management_remarks: input.managementRemarks ?? "",
    reviewed_at: now,
  };
  if (input.status === "approved") {
    patch.status = "approved";
    patch.approved_at = now;
  } else if (input.status === "reviewed") {
    patch.status = "reviewed";
  }
  const mode = liveConfigured() ? "live" : "preview";
  if (mode === "live") await supabasePatch("monthly_performance", input.id, patch);
  else {
    const view = await readPreview();
    view.performance = view.performance.map((row) => (row.id === input.id ? { ...row, ...patch } : row));
    await savePreview(view);
  }
  await writeAudit(actor, "director-review", input.id, patch, mode);
  return readManagementView();
}

export async function waiveWeek(
  actor: string,
  input: { id?: string; waiverReason?: string; profileId?: string; reportingPeriodId?: string },
) {
  if (!input.waiverReason?.trim()) throw new Error("waiver_reason is required.");
  const patch = { is_waived: true, waiver_reason: input.waiverReason.trim() };
  const mode = liveConfigured() ? "live" : "preview";
  let targetId = input.id ?? "";
  if (mode === "live") {
    if (input.id && !input.id.startsWith("missing:")) {
      await supabasePatch("weekly_submissions", input.id, patch);
    } else {
      const profileId = input.profileId || input.id?.split(":")[1];
      const reportingPeriodId = input.reportingPeriodId || input.id?.split(":")[2];
      if (!profileId || !reportingPeriodId) throw new Error("Weekly submission id is required.");
      const inserted = (await supabaseInsert("weekly_submissions", {
        profile_id: profileId,
        reporting_period_id: reportingPeriodId,
        status: "waived",
        ...patch,
      })) as Row[];
      targetId = text(inserted[0] ?? {}, "id") || `${profileId}:${reportingPeriodId}`;
    }
  } else {
    if (!input.id) throw new Error("Weekly submission id is required.");
    const view = await readPreview();
    view.weekly = view.weekly.map((row) => (row.id === input.id ? { ...row, ...patch, status: "waived" } : row));
    await savePreview(view);
  }
  await writeAudit(actor, "waive-week", targetId, patch, mode);
  return readManagementView();
}

export async function voidSafety(actor: string, input: { id?: string; voidReason?: string }) {
  if (!input.id) throw new Error("Safety violation id is required.");
  if (!input.voidReason?.trim()) throw new Error("void_reason is required.");
  const patch = { status: "voided", voided_at: new Date().toISOString(), void_reason: input.voidReason.trim() };
  const mode = liveConfigured() ? "live" : "preview";
  if (mode === "live") await supabasePatch("safety_violations", input.id, patch);
  else {
    const view = await readPreview();
    view.safety = view.safety.map((row) => (row.id === input.id ? { ...row, ...patch } : row));
    await savePreview(view);
  }
  await writeAudit(actor, "void-safety", input.id, patch, mode);
  return readManagementView();
}

export async function signEvidence(path: string) {
  const cleaned = path.trim();
  if (!cleaned.startsWith("reports/") && !cleaned.startsWith("projects/")) {
    throw new Error("Evidence path must start with reports/ or projects/.");
  }
  if (cleaned.includes("..") || cleaned.includes("\\") || cleaned.startsWith("/")) {
    throw new Error("Invalid evidence path.");
  }
  if (!liveConfigured()) {
    return { mode: "preview", url: null, label: `Sample preview for ${cleaned}` };
  }
  const base = process.env.PMS_SUPABASE_URL!.replace(/\/$/, "");
  const key = process.env.PMS_SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(`${base}/storage/v1/object/sign/pms-evidence/${cleaned}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expiresIn: 600 }),
  });
  if (!response.ok) throw new Error(`Evidence sign failed (${response.status})`);
  const json = (await response.json()) as { signedURL?: string; signedUrl?: string };
  const signed = json.signedURL || json.signedUrl || "";
  const url = signed.startsWith("http") ? signed : `${base}/storage/v1${signed.startsWith("/") ? signed : `/${signed}`}`;
  return { mode: "live", url, label: cleaned };
}
