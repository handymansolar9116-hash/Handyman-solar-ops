"use client";

import { useEffect, useState } from "react";
import { ENTITY_LIST } from "@/lib/constants";
import { formatMyr } from "@/lib/format";
import type { AnalyticsPeriod } from "@/lib/analytics";
import type { EntityFilter } from "@/lib/types";

const PERIODS: AnalyticsPeriod[] = ["daily", "weekly", "monthly", "quarterly", "yearly"];
const CHANNELS = ["all", "Meta Ads", "TikTok Ads", "Google Ads", "Offline/Referral", "Website - EZSolar", "Website - Inquiry", "Client Referral"];

type Analytics = {
  adSpendMyr: number;
  totalLeads: number;
  qualifiedPct: number;
  contactPct: number;
  loaClosePct: number;
  cplMyr: number;
  costPerWonMyr: number;
  collected10Myr: number;
  collected50Myr: number;
  collected40Myr: number;
  revenueCollectedMyr: number;
  roas: number;
  referralLeads: number;
  agentLeads: number;
  cashCollectedMyr?: number;
  ghostedOpportunityMyr?: number;
  ghostedCount?: number;
  agents: Array<{ id: string; name: string; tier: string; commissionRate: number; commissionTotalMyr: number }>;
  spendRows: Array<{ id: string; date: string; channel: string; amountMyr: number; entityId: string }>;
};

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<AnalyticsPeriod>("monthly");
  const [entity, setEntity] = useState<EntityFilter>("all");
  const [channel, setChannel] = useState("all");
  const [data, setData] = useState<Analytics | null>(null);
  const [form, setForm] = useState({ date: "2026-12-20", entityId: "maggen", channel: "Meta Ads", amountMyr: "1000", notes: "" });

  async function load() {
    const response = await fetch(`/api/analytics?period=${period}&entity=${entity}&channel=${encodeURIComponent(channel)}`);
    setData(await response.json());
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, entity, channel]);

  if (!data) return <p className="text-sm text-[var(--muted)]">Loading ad and conversion analytics…</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Ad spend & funnel analytics</h1>
        <p className="text-sm text-[var(--muted)]">Daily to yearly conversion, cost, and payment milestones.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((item) => (
          <button key={item} type="button" className={`btn ${period === item ? "btn-primary" : "btn-ghost"}`} onClick={() => setPeriod(item)}>
            {item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <select className="field" value={entity} onChange={(event) => setEntity(event.target.value as EntityFilter)}>
          <option value="all">All Group</option>
          {ENTITY_LIST.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select className="field" value={channel} onChange={(event) => setChannel(event.target.value)}>
          {CHANNELS.map((item) => (
            <option key={item} value={item}>
              {item === "all" ? "All channels" : item}
            </option>
          ))}
        </select>
      </div>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Ad spend" value={formatMyr(data.adSpendMyr)} />
        <Kpi label="Total leads" value={String(data.totalLeads)} />
        <Kpi label="Qualified" value={`${data.qualifiedPct}%`} />
        <Kpi label="Contacted" value={`${data.contactPct}%`} />
        <Kpi label="LOA close" value={`${data.loaClosePct}%`} />
        <Kpi label="CPL" value={formatMyr(data.cplMyr)} />
        <Kpi label="Cost per won deal" value={formatMyr(data.costPerWonMyr)} />
        <Kpi label="ROAS" value={`${data.roas}x`} />
        <Kpi label="Collected 10%" value={formatMyr(data.collected10Myr)} />
        <Kpi label="Collected 50%" value={formatMyr(data.collected50Myr)} />
        <Kpi label="Collected 40%" value={formatMyr(data.collected40Myr)} />
        <Kpi label="Referral / agent leads" value={`${data.referralLeads} / ${data.agentLeads}`} />
        <Kpi label="Cash collected" value={formatMyr(data.cashCollectedMyr ?? data.revenueCollectedMyr)} />
        <Kpi label="Ghosted / lost opportunity" value={`${formatMyr(data.ghostedOpportunityMyr ?? 0)} · ${data.ghostedCount ?? 0}`} />
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Log ad spend</h2>
        <form
          className="mt-3 grid gap-2 md:grid-cols-5"
          onSubmit={async (event) => {
            event.preventDefault();
            await fetch("/api/ad-spend", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...form, amountMyr: Number(form.amountMyr) }),
            });
            await load();
          }}
        >
          <input className="field" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
          <select className="field" value={form.entityId} onChange={(event) => setForm({ ...form, entityId: event.target.value })}>
            {ENTITY_LIST.map((item) => (
              <option key={item.id} value={item.id}>
                {item.shortName}
              </option>
            ))}
          </select>
          <select className="field" value={form.channel} onChange={(event) => setForm({ ...form, channel: event.target.value })}>
            {["Meta Ads", "TikTok Ads", "Google Ads", "Offline/Referral"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <input className="field" type="number" value={form.amountMyr} onChange={(event) => setForm({ ...form, amountMyr: event.target.value })} />
          <button className="btn btn-primary" type="submit">
            Save spend
          </button>
        </form>
        <div className="mt-4 space-y-2">
          {data.spendRows.map((row) => (
            <div key={row.id} className="flex justify-between rounded-2xl border border-[var(--line)] p-3 text-sm">
              <span>
                {row.date} · {row.channel}
              </span>
              <span className="font-semibold">{formatMyr(row.amountMyr)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Physical sales agents</h2>
        <div className="mt-3 space-y-2">
          {data.agents.length === 0 ? <p className="text-sm text-[var(--muted)]">No physical sales agents yet.</p> : null}
          {data.agents.map((agent) => (
            <div key={agent.id} className="flex justify-between rounded-2xl border border-[var(--line)] p-3 text-sm">
              <span>
                {agent.name} · {agent.tier}
              </span>
              <span>{Math.round(agent.commissionRate * 100)}%</span>
            </div>
          ))}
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
