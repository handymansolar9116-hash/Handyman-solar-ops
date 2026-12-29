"use client";

import { useEffect, useMemo, useState } from "react";
import { ENTITIES } from "@/lib/constants";
import type { EntityId } from "@/lib/types";

type View = {
  mode: string;
  performance: Array<Record<string, unknown>>;
  weekly: Array<Record<string, unknown>>;
  safety: Array<Record<string, unknown>>;
  projects: Array<Record<string, unknown>>;
  assessments: Array<Record<string, unknown>>;
  audit: Array<Record<string, unknown>>;
};

const TABS = ["Workforce KPIs", "Weekly compliance", "Safety", "Projects", "Audit log"] as const;

function formatAuditPayload(payload: unknown) {
  const value = typeof payload === "string" ? safeParse(payload) : payload;
  if (!value || typeof value !== "object") return "";
  const row = value as Record<string, unknown>;
  return [row.management_remarks, row.waiver_reason, row.void_reason, row.director_score != null ? `director ${row.director_score}` : ""]
    .filter(Boolean)
    .join(" · ");
}

function safeParse(payload: string) {
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

export function PmsManagementTabs() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Workforce KPIs");
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entity, setEntity] = useState<EntityId | "all">("all");
  const [period, setPeriod] = useState("all");
  const [status, setStatus] = useState("all");
  const [review, setReview] = useState<Record<string, unknown> | null>(null);
  const [waive, setWaive] = useState<Record<string, unknown> | null>(null);
  const [voidRow, setVoidRow] = useState<Record<string, unknown> | null>(null);
  const [directorScore, setDirectorScore] = useState("90");
  const [remarks, setRemarks] = useState("");
  const [reviewStatus, setReviewStatus] = useState("reviewed");
  const [waiverReason, setWaiverReason] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [evidence, setEvidence] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/pms/management");
    const json = await response.json();
    if (!response.ok) {
      setError(json.error ?? "Unable to load management view");
      return;
    }
    setView(json);
  }

  useEffect(() => {
    void load();
  }, []);

  async function act(path: string, body: Record<string, unknown>) {
    setError(null);
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await response.json();
    if (!response.ok) {
      setError(json.error ?? "Action failed");
      return false;
    }
    setView(json);
    return true;
  }

  const periods = useMemo(() => {
    const values = new Set(
      (view?.performance ?? []).map((row) => `${row.period_year}-${String(row.period_month).padStart(2, "0")}`),
    );
    return [...values];
  }, [view]);

  function matches(row: Record<string, unknown>) {
    if (entity !== "all" && row.entity_id !== entity) return false;
    if (period !== "all" && `${row.period_year}-${String(row.period_month).padStart(2, "0")}` !== period) return false;
    if (status !== "all" && String(row.status) !== status) return false;
    return true;
  }

  if (!view) return <p className="text-sm text-[var(--muted)]">Loading management view…</p>;

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">Connected management view</h2>
        <p className="text-sm text-[var(--muted)]">
          Super Admin and assigned management can review KPIs, waive missing weeks, void safety records, and open project evidence.
          {view.mode === "preview" ? " Preview Mode is using local sample PMS records until Supabase secrets are set." : " Live Handyman-PMS writes are enabled."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button key={item} type="button" className={`btn ${tab === item ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
      </div>
      {tab !== "Audit log" && tab !== "Projects" ? (
        <div className="flex flex-wrap gap-2">
          <select className="field field-compact" value={entity} onChange={(event) => setEntity(event.target.value as EntityId | "all")}>
            <option value="all">All entities</option>
            {Object.values(ENTITIES).map((item) => (
              <option key={item.id} value={item.id}>
                {item.shortName}
              </option>
            ))}
          </select>
          <select className="field field-compact" value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="all">All periods</option>
            {periods.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select className="field field-compact" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="pending_final_approval">Pending approval</option>
            <option value="approved">Approved</option>
            <option value="reviewed">Reviewed</option>
            <option value="missing">Missing</option>
            <option value="submitted">Submitted</option>
            <option value="waived">Waived</option>
            <option value="confirmed">Confirmed</option>
            <option value="voided">Voided</option>
          </select>
        </div>
      ) : null}
      {error ? <p className="text-sm text-[var(--bad)]">{error}</p> : null}

      {tab === "Workforce KPIs" ? (
        <div className="overflow-x-auto card">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
              <tr>
                <th className="px-3 py-2">Staff</th>
                <th className="px-3 py-2">Period</th>
                <th className="px-3 py-2">Daily</th>
                <th className="px-3 py-2">Weekly</th>
                <th className="px-3 py-2">Safety</th>
                <th className="px-3 py-2">Director</th>
                <th className="px-3 py-2">Total</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Remarks</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {view.performance.filter(matches).map((row) => (
                <tr key={String(row.id)} className="border-t border-[var(--line)]">
                  <td className="px-3 py-2 font-semibold">{String(row.employee_name ?? row.profile_id)}</td>
                  <td className="px-3 py-2">
                    {String(row.period_year)}-{String(row.period_month).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-2">{String(row.daily_score ?? "—")}</td>
                  <td className="px-3 py-2">{String(row.weekly_score ?? "—")}</td>
                  <td className="px-3 py-2">{String(row.safety_score ?? "—")}</td>
                  <td className="px-3 py-2">{row.director_pending ? "Pending" : String(row.director_score ?? "—")}</td>
                  <td className="px-3 py-2">{String(row.total_score ?? "—")}</td>
                  <td className="px-3 py-2">{String(row.status)}</td>
                  <td className="px-3 py-2">{String(row.management_remarks || "—")}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setReview(row);
                        setDirectorScore(String(row.director_score ?? 90));
                        setRemarks(String(row.management_remarks ?? ""));
                        setReviewStatus(row.status === "approved" ? "approved" : "reviewed");
                      }}
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "Weekly compliance" ? (
        <div className="space-y-2">
          {view.weekly.filter(matches).map((row) => (
            <article key={String(row.id)} className="card p-4 text-sm">
              <p className="font-semibold">
                {String(row.employee_name ?? row.employee_code)} · {String(row.period_year)}-{String(row.period_month)} week {String(row.week_no ?? "")}
              </p>
              <p className="text-[var(--muted)]">
                {String(row.status)}
                {row.is_late ? " · late or missing" : ""}
                {row.is_waived ? ` · waived: ${String(row.waiver_reason)}` : ""}
              </p>
              {!row.is_waived && (row.status === "missing" || row.is_late) ? (
                <button type="button" className="btn btn-ghost mt-2" onClick={() => { setWaive(row); setWaiverReason(""); }}>
                  Waive missing week
                </button>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}

      {tab === "Safety" ? (
        <div className="space-y-2">
          {view.safety.filter((row) => (entity === "all" || row.entity_id === entity) && (status === "all" || String(row.status) === status)).map((row) => (
            <article key={String(row.id)} className="card p-4 text-sm">
              <p className="font-semibold">
                {String(row.employee_name ?? row.profile_id)} · {String(row.violation_code)}
              </p>
              <p className="text-[var(--muted)]">
                Deduction {String(row.deduction)} · {row.is_major ? "major" : "minor"} · {String(row.project_ref)} · {String(row.incident_date)} · {String(row.status)}
                {row.void_reason ? ` · ${String(row.void_reason)}` : ""}
              </p>
              {row.status !== "voided" ? (
                <button type="button" className="btn btn-ghost mt-2" onClick={() => { setVoidRow(row); setVoidReason(""); }}>
                  Void violation
                </button>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}

      {tab === "Projects" ? (
        <div className="space-y-2">
          {view.projects.map((project) => (
            <article key={String(project.id)} className="card p-4 text-sm">
              <p className="font-semibold">
                {String(project.project_code)} · {String(project.site_name)}
              </p>
              <p className="text-[var(--muted)]">
                {String(project.status)} · {String(project.capacity_kwp)} kWp
              </p>
              {((project.reports as Array<Record<string, unknown>>) ?? []).map((report) => (
                <div key={String(report.id)} className="mt-2 rounded-2xl border border-[var(--line)] p-3">
                  <p>
                    Report {String(report.report_date)} · {String(report.stage)} · {String(report.status)}
                  </p>
                  {((report.files as Array<Record<string, unknown>>) ?? []).map((file) => (
                    <button
                      key={String(file.id)}
                      type="button"
                      className="mt-1 block font-semibold text-[var(--navy)]"
                      onClick={async () => {
                        const response = await fetch(`/api/pms/evidence?path=${encodeURIComponent(String(file.storage_path))}`);
                        const json = await response.json();
                        if (json.url) window.open(json.url, "_blank");
                        else setEvidence(json.label ?? json.error ?? "Preview unavailable");
                      }}
                    >
                      {String(file.original_filename)}
                    </button>
                  ))}
                </div>
              ))}
            </article>
          ))}
          {evidence ? <p className="rounded-2xl border border-[var(--line)] bg-white p-3 text-sm">{evidence}</p> : null}
        </div>
      ) : null}

      {tab === "Audit log" ? (
        <div className="space-y-2">
          {view.audit.length === 0 ? <p className="text-sm text-[var(--muted)]">No management actions yet.</p> : null}
          {view.audit.map((row, index) => (
            <article key={index} className="card p-3 text-sm">
              <p>
                {String(row.created_at)} · {String(row.actor_email)} · {String(row.action_type)} · {String(row.target_id)} · {String(row.mode)}
              </p>
              <p className="text-[var(--muted)]">{formatAuditPayload(row.payload_json)}</p>
            </article>
          ))}
        </div>
      ) : null}

      {review ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-4 md:items-center">
          <form
            className="card w-full max-w-lg space-y-3 p-5"
            onSubmit={async (event) => {
              event.preventDefault();
              const ok = await act("/api/pms/actions/director-review", {
                id: review.id,
                directorScore: Number(directorScore),
                managementRemarks: remarks,
                status: reviewStatus,
              });
              if (ok) setReview(null);
            }}
          >
            <h3 className="text-lg font-semibold">Director C-Level review</h3>
            <p className="text-sm text-[var(--muted)]">{String(review.employee_name)}</p>
            {(view.assessments ?? [])
              .filter((item) => item.profile_id === review.profile_id && item.period_year === review.period_year && item.period_month === review.period_month)
              .map((item) => (
                <p key={String(item.id)} className="text-sm">
                  {String(item.kpi_code)}: {String(item.score)}/{String(item.max_points)} · {String(item.remarks ?? "")}
                </p>
              ))}
            <label className="block text-sm">
              Director score
              <input className="field mt-1" type="number" min={0} max={100} value={directorScore} onChange={(event) => setDirectorScore(event.target.value)} required />
            </label>
            <label className="block text-sm">
              Management remarks
              <textarea className="field mt-1" value={remarks} onChange={(event) => setRemarks(event.target.value)} />
            </label>
            <label className="block text-sm">
              Status
              <select className="field mt-1" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value)}>
                <option value="reviewed">Reviewed</option>
                <option value="approved">Approved</option>
              </select>
            </label>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">Save review</button>
              <button type="button" className="btn btn-ghost" onClick={() => setReview(null)}>Cancel</button>
            </div>
          </form>
        </div>
      ) : null}

      {waive ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-4 md:items-center">
          <form
            className="card w-full max-w-lg space-y-3 p-5"
            onSubmit={async (event) => {
              event.preventDefault();
              const ok = await act("/api/pms/actions/waive-week", {
                id: waive.id,
                profileId: waive.profile_id,
                reportingPeriodId: waive.reporting_period_id,
                waiverReason,
              });
              if (ok) setWaive(null);
            }}
          >
            <h3 className="text-lg font-semibold">Waive missing week</h3>
            <p className="text-sm text-[var(--muted)]">{String(waive.employee_name)}</p>
            <label className="block text-sm">
              Waiver reason
              <textarea className="field mt-1" value={waiverReason} onChange={(event) => setWaiverReason(event.target.value)} required />
            </label>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">Save waiver</button>
              <button type="button" className="btn btn-ghost" onClick={() => setWaive(null)}>Cancel</button>
            </div>
          </form>
        </div>
      ) : null}

      {voidRow ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-4 md:items-center">
          <form
            className="card w-full max-w-lg space-y-3 p-5"
            onSubmit={async (event) => {
              event.preventDefault();
              const ok = await act("/api/pms/actions/void-safety", { id: voidRow.id, voidReason });
              if (ok) setVoidRow(null);
            }}
          >
            <h3 className="text-lg font-semibold">Void safety violation</h3>
            <p className="text-sm text-[var(--muted)]">
              {String(voidRow.employee_name)} · {String(voidRow.violation_code)}
            </p>
            <label className="block text-sm">
              Void reason
              <textarea className="field mt-1" value={voidReason} onChange={(event) => setVoidReason(event.target.value)} required />
            </label>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary">Confirm void</button>
              <button type="button" className="btn btn-ghost" onClick={() => setVoidRow(null)}>Cancel</button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
