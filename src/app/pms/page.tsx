"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ENTITIES } from "@/lib/constants";
import type { PmsSnapshot } from "@/lib/pms-preview";
import type { WorkerLocation } from "@/lib/gps";
import type { EntityId } from "@/lib/types";
import { ManagementGate } from "@/components/ManagementGate";
import { PmsManagementTabs } from "@/components/PmsManagementTabs";

type Overview = PmsSnapshot & {
  gps: { onSite: number; tracked: number; simulator: boolean };
};

export default function PmsPage() {
  return (
    <ManagementGate>
      <PmsScreen />
    </ManagementGate>
  );
}

function PmsScreen() {
  const [data, setData] = useState<Overview | null>(null);
  const [workers, setWorkers] = useState<WorkerLocation[]>([]);
  const [entity, setEntity] = useState<EntityId | "all">("all");
  const [query, setQuery] = useState("");
  const [syncing, setSyncing] = useState(false);

  async function load() {
    const [overviewRes, workerRes] = await Promise.all([fetch("/api/pms/overview"), fetch("/api/gps/workers")]);
    setData(await overviewRes.json());
    const workerJson = await workerRes.json();
    setWorkers(workerJson.workers ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  const roster = useMemo(() => {
    const rows = data?.employees ?? [];
    return rows.filter((row) => {
      if (entity !== "all" && row.entityId !== entity) return false;
      const hay = `${row.fullName} ${row.employeeCode} ${row.department} ${row.team}`.toLowerCase();
      return hay.includes(query.toLowerCase());
    });
  }, [data, entity, query]);

  if (!data) return <p className="text-sm text-[var(--muted)]">Loading PMS workforce…</p>;

  const gpsById = new Map(workers.map((row) => [row.workerId, row]));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">PMS & workforce</h1>
          <p className="text-sm text-[var(--muted)]">
            Handyman-PMS scores, field crew, and live GPS status for the four operating companies.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={syncing}
          onClick={async () => {
            setSyncing(true);
            const response = await fetch("/api/pms/sync", { method: "POST" });
            if (response.status === 429) {
              setSyncing(false);
              return;
            }
            await load();
            setSyncing(false);
          }}
        >
          {syncing ? "Syncing…" : "Sync now"}
        </button>
      </div>

      <div className="card px-4 py-3 text-sm">
        <span className={`badge mr-2 ${data.partialSync ? "bg-[#f8d7d3] text-[var(--bad)]" : data.mode === "live" ? "bg-[#d7eadc] text-[#0f7a4a]" : "bg-[var(--gold-2)] text-[#3d2d08]"}`}>
          {data.partialSync ? "PARTIAL PMS SYNC" : data.mode === "live" ? "LIVE SUPABASE PMS" : "PMS PREVIEW MODE"}
        </span>
        {data.partialSync
          ? "Some Handyman-PMS tables did not sync completely."
          : data.mode === "live"
            ? "Connected to Handyman-PMS. Management actions write back to the live PMS tables."
            : "Showing realistic Malaysian solar crew scores until PMS Supabase secrets are added."}
        {data.errorMessage ? <span className="ml-2 text-[var(--bad)]">{data.errorMessage}</span> : null}
        {data.summary.suspendedStaff ? (
          <span className="ml-2">{data.summary.suspendedStaff} suspended staff excluded from active counts.</span>
        ) : null}
      </div>

      <PmsManagementTabs />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Group PMS average" value={String(data.summary.averageScore)} />
        <Kpi label="Submission compliance" value={`${data.summary.submissionCompliancePct}%`} />
        <Kpi label="Safety alerts" value={String(data.summary.safetyViolations)} />
        <Kpi label="Field crew" value={`${data.summary.fieldCrew} · ${data.gps.onSite} on site`} />
        <Kpi label="Suspended staff" value={String(data.summary.suspendedStaff ?? 0)} />
      </section>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {data.summary.byEntity.map((row) => (
          <article key={row.entityId} className="card p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{ENTITIES[row.entityId].name}</p>
            <p className="mt-2 text-2xl font-semibold">{row.averageScore}</p>
            <p className="text-sm text-[var(--muted)]">
              {row.fieldCrew} field crew · {row.submissions} scored staff
            </p>
          </article>
        ))}
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Department leaderboard</h2>
        <p className="mb-3 text-sm text-[var(--muted)]">Ranked inside each company and department. Scores are never mixed across departments.</p>
        <div className="space-y-2">
          {data.leaderboard
            .filter((row) => entity === "all" || row.entityId === entity)
            .map((row) => (
              <div key={`${row.entityId}-${row.department}`} className="flex items-center justify-between rounded-2xl border border-[var(--line)] p-3 text-sm">
                <span>
                  <span className="font-semibold">{row.companyName}</span> · {row.department}
                </span>
                <span className="font-semibold">
                  {row.averageScore} · {row.headcount}
                </span>
              </div>
            ))}
        </div>
      </section>

      {data.safety.length > 0 ? (
        <section className="card p-5">
          <h2 className="text-lg font-semibold">Safety violation alerts</h2>
          <div className="mt-3 space-y-2">
            {data.safety.map((row) => (
              <div key={row.id} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
                <p className="font-semibold">
                  {row.employeeName} · {row.code}
                </p>
                <p className="text-[var(--muted)]">
                  {ENTITIES[row.entityId].shortName} · {row.site} · {row.date}
                  {row.major ? " · major" : ""}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="card p-5">
        <div className="mb-3 flex flex-col gap-2 md:flex-row">
          <input className="field" placeholder="Search roster" value={query} onChange={(event) => setQuery(event.target.value)} />
          <select className="field md:w-56" value={entity} onChange={(event) => setEntity(event.target.value as EntityId | "all")}>
            <option value="all">All companies</option>
            {Object.values(ENTITIES).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <h2 className="mb-3 text-lg font-semibold">Employee & field crew roster</h2>
        <div className="space-y-2">
          {roster.map((row) => {
            const gps = gpsById.get(row.id);
            return (
              <article key={row.id} className="rounded-2xl border border-[var(--line)] p-3">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-semibold">
                      {row.fullName} · {row.employeeCode}
                    </p>
                    <p className="text-sm text-[var(--muted)]">
                      {row.companyName} · {row.department} · {row.team} · {row.position}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="badge bg-[var(--paper-2)]">PMS {row.monthlyScore ?? "—"}</span>
                    {row.suspended ? (
                      <span className="badge bg-[#f8d7d3] text-[var(--bad)]">
                        Suspended{row.suspendedUntil ? ` until ${row.suspendedUntil}` : ""}
                      </span>
                    ) : null}
                    <span className="badge bg-[var(--paper-2)]">{gps ? gps.status.replace("_", " ") : "No GPS"}</span>
                    {row.isFieldRole ? (
                      <Link href={`/field-map?worker=${row.id}`} className="font-semibold text-[var(--navy)]">
                        Locate
                      </Link>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <article className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </article>
  );
}
