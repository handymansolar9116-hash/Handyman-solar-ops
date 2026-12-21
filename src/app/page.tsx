"use client";

import Link from "next/link";
import { ENTITIES } from "@/lib/constants";
import { formatKwp, formatMyr, isOverdue } from "@/lib/format";
import { useEffect, useState } from "react";
import { useAppData } from "@/components/AppDataProvider";
import { EntityRevenueChart, PipelineStageChart } from "@/components/DashboardCharts";

export default function DashboardPage() {
  const { data, loading, error, entity } = useAppData();
  const [funnel, setFunnel] = useState<{ adSpendMyr: number; totalLeads: number; roas: number; loaClosePct: number } | null>(null);
  const [workforce, setWorkforce] = useState<{
    mode: string;
    averageScore: number;
    fieldCrew: number;
    onSite: number;
    safetyViolations: number;
  } | null>(null);

  useEffect(() => {
    void fetch("/api/analytics?period=monthly&entity=all&channel=all")
      .then((response) => response.json())
      .then((json) =>
        setFunnel({
          adSpendMyr: json.adSpendMyr ?? 0,
          totalLeads: json.totalLeads ?? 0,
          roas: json.roas ?? 0,
          loaClosePct: json.loaClosePct ?? 0,
        }),
      )
      .catch(() => undefined);
    void fetch("/api/pms/overview")
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        if (!json) return;
        setWorkforce({
          mode: json.mode,
          averageScore: json.summary?.averageScore ?? 0,
          fieldCrew: json.summary?.fieldCrew ?? 0,
          onSite: json.gps?.onSite ?? 0,
          safetyViolations: json.summary?.safetyViolations ?? 0,
        });
      })
      .catch(() => undefined);
  }, []);

  if (loading && !data) {
    return <p className="text-sm text-[var(--muted)]">Loading group dashboard…</p>;
  }
  if (error || !data) {
    return <p className="text-sm text-[var(--bad)]">{error ?? "No data"}</p>;
  }

  const { kpis, entities, pipelineByStage, store } = data;
  const visibleEntities = entity === "all" ? entities : entities.filter((row) => row.entityId === entity);
  const overdue = store.deals
    .filter((deal) => (entity === "all" || deal.entityId === entity) && deal.status === "open" && isOverdue(deal.nextFollowUpAt))
    .slice(0, 6);
  const pending = store.handoffs.filter((handoff) => {
    if (handoff.status !== "pending") return false;
    if (entity === "all") return true;
    return handoff.fromEntityId === entity || handoff.toEntityId === entity;
  });

  return (
    <div className="space-y-5">
      <section className="card overflow-hidden">
        <div className="bg-[var(--navy)] px-5 py-6 text-white md:px-7">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gold-2)]">
            Combined annual revenue target
          </p>
          <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-3xl font-semibold md:text-4xl">
                {formatMyr(kpis.closedWonYtdMyr)}
                <span className="ml-2 text-lg font-medium text-white/70">
                  / {formatMyr(kpis.combinedTargetMyr)}
                </span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-white/75">
                {entity === "all"
                  ? "Handyman Group of Companies · residential, commercial, solar farm, EPCC, sales, southern installs, O&M, and academy."
                  : `${ENTITIES[entity].legalName} · ${ENTITIES[entity].mandate}`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-4xl font-semibold text-[var(--gold-2)]">{kpis.progressPct}%</p>
              <p className="text-xs uppercase tracking-[0.16em] text-white/60">YTD closed-won</p>
            </div>
          </div>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[var(--gold)]"
              style={{ width: `${Math.min(100, kpis.progressPct)}%` }}
            />
          </div>
        </div>
      </section>

      {funnel ? (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Monthly ad spend" value={formatMyr(funnel.adSpendMyr, true)} hint="Logged Meta, TikTok, Google, offline" />
          <Kpi label="Period leads" value={String(funnel.totalLeads)} hint="Created or updated this month" />
          <Kpi label="LOA close" value={`${funnel.loaClosePct}%`} hint="Signed LOA or paid deposit" />
          <Kpi label="ROAS" value={String(funnel.roas)} hint="Collected payments / ad spend" />
        </section>
      ) : null}

      {workforce ? (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            label="PMS average"
            value={String(workforce.averageScore)}
            hint={workforce.mode === "live" ? "Live Handyman-PMS" : "PMS preview mode"}
          />
          <Kpi label="Field crew" value={String(workforce.fieldCrew)} hint="PMS field roles" />
          <Kpi label="On site now" value={String(workforce.onSite)} hint="Live GPS inside geofence" />
          <Kpi label="Safety alerts" value={String(workforce.safetyViolations)} hint="Open PMS safety records" />
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Weighted pipeline" value={formatMyr(kpis.weightedPipelineMyr, true)} hint="Stage-probability adjusted" />
        <Kpi label="Closed-won YTD" value={formatMyr(kpis.closedWonYtdMyr, true)} hint="Won, installation, handover" />
        <Kpi label="kWp in pipeline" value={formatKwp(kpis.pipelineKwp)} hint="Open stages only" />
        <Kpi label="kWp installed" value={formatKwp(kpis.installedKwp)} hint="Installation + handover" />
        <Kpi
          label="Overdue / handoffs"
          value={`${kpis.overdueFollowUps} / ${kpis.pendingHandoffs}`}
          hint="Follow-ups and cross-entity queue"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {visibleEntities.map((row) => (
          <article key={row.entityId} className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  {ENTITIES[row.entityId].mandate}
                </p>
                <h2 className="mt-1 text-lg font-semibold">{row.name}</h2>
              </div>
              <span className="badge bg-[var(--paper-2)]">{row.progressPct}%</span>
            </div>
            <p className="mt-3 text-2xl font-semibold">
              {formatMyr(row.closedWonYtdMyr, true)}
              <span className="ml-2 text-sm font-medium text-[var(--muted)]">
                of {formatMyr(row.targetMyr, true)}
              </span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--paper-2)]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, row.progressPct)}%`,
                  background: ENTITIES[row.entityId].color,
                }}
              />
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-[var(--muted)]">Pipeline</dt>
                <dd className="font-semibold">{formatMyr(row.weightedPipelineMyr, true)}</dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">Open deals</dt>
                <dd className="font-semibold">{row.openDeals}</dd>
              </div>
              <div>
                <dt className="text-[var(--muted)]">Installed</dt>
                <dd className="font-semibold">{formatKwp(row.installedKwp)}</dd>
              </div>
            </dl>
          </article>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="card p-5">
          <h2 className="text-lg font-semibold">Revenue vs target by entity</h2>
          <p className="mb-3 text-sm text-[var(--muted)]">Closed-won YTD against each company mandate.</p>
          <EntityRevenueChart rows={entities} />
        </article>
        <article className="card p-5">
          <h2 className="text-lg font-semibold">Pipeline value by stage</h2>
          <p className="mb-3 text-sm text-[var(--muted)]">Malaysia solar stages from lead to O&M handover.</p>
          <PipelineStageChart rows={pipelineByStage} />
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Overdue follow-ups</h2>
            <Link href="/crm" className="text-sm font-semibold text-[var(--navy)]">
              Open pipeline
            </Link>
          </div>
          <div className="space-y-3">
            {overdue.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No overdue follow-ups in this view.</p>
            ) : (
              overdue.map((deal) => (
                <Link key={deal.id} href={`/crm/${deal.id}`} className="block rounded-2xl border border-[var(--line)] p-3 hover:bg-[var(--paper)]">
                  <p className="font-semibold">{deal.title}</p>
                  <p className="text-sm text-[var(--muted)]">
                    {deal.customerName} · {deal.city} · {formatMyr(deal.valueMyr)}
                  </p>
                </Link>
              ))
            )}
          </div>
        </article>
        <article className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Pending cross-entity handoffs</h2>
            <Link href="/automation" className="text-sm font-semibold text-[var(--navy)]">
              Review queue
            </Link>
          </div>
          <div className="space-y-3">
            {pending.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No pending handoffs.</p>
            ) : (
              pending.map((handoff) => (
                <div key={handoff.id} className="rounded-2xl border border-[var(--line)] p-3">
                  <p className="font-semibold">{handoff.reason}</p>
                  <p className="text-sm text-[var(--muted)]">
                    {handoff.fromEntityId} → {handoff.toEntityId}
                  </p>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <article className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{hint}</p>
    </article>
  );
}
