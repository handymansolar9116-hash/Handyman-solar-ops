"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { DealForm, type DealFormValues } from "@/components/DealForm";
import { useAppData } from "@/components/AppDataProvider";
import { ENTITIES } from "@/lib/constants";
import { formatKwp, formatMyr, isOverdue } from "@/lib/format";
import { SALES_REP_ALIASES } from "@/lib/constants";
import { DEAL_STAGES, type Deal, type DealStage } from "@/lib/types";

export default function CrmPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading pipeline…</p>}>
      <CrmBoard />
    </Suspense>
  );
}

function CrmBoard() {
  const { data, entity, refresh, loading } = useAppData();
  const searchParams = useSearchParams();
  const repFilter = searchParams.get("rep");
  const entityParam = searchParams.get("entity");
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const deals = useMemo(() => {
    const rows = data?.store.deals ?? [];
    return rows.filter((deal) => {
      if (entity !== "all" && deal.entityId !== entity) return false;
      if (entityParam && deal.entityId !== entityParam) return false;
      if (repFilter && SALES_REP_ALIASES[deal.salesRepId ?? ""] !== SALES_REP_ALIASES[repFilter] && deal.salesRepId !== repFilter) return false;
      const hay = `${deal.title} ${deal.customerName} ${deal.city} ${deal.state} ${deal.owner}`.toLowerCase();
      return hay.includes(query.toLowerCase());
    });
  }, [data, entity, entityParam, query, repFilter]);

  async function createFromForm(values: DealFormValues) {
    const response = await fetch("/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        autoRoute: values.entityId === "auto",
        entityId: values.entityId === "auto" ? undefined : values.entityId,
        systemKwp: Number(values.systemKwp),
        valueMyr: Number(values.valueMyr),
        nextFollowUpAt: values.nextFollowUpAt ? new Date(values.nextFollowUpAt).toISOString() : null,
      }),
    });
    if (!response.ok) throw new Error("Unable to create deal");
    setCreating(false);
    await refresh();
  }

  async function moveStage(deal: Deal, stage: DealStage) {
    await fetch(`/api/deals/${deal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage }),
    });
    await refresh();
  }

  if (loading && !data) return <p className="text-sm text-[var(--muted)]">Loading pipeline…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Solar sales pipeline</h1>
          <p className="text-sm text-[var(--muted)]">
            Malaysia stages from new lead through SEDA / TNB / NEM, installation, and O&M handover.
            {repFilter ? ` Filtered to ${repFilter.replace("rep", "Sales Rep ")}.` : ""}
            {entityParam ? ` Entity filter: ${entityParam}.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`btn ${view === "kanban" ? "btn-primary" : "btn-ghost"}`} onClick={() => setView("kanban")}>
            Kanban
          </button>
          <button type="button" className={`btn ${view === "table" ? "btn-primary" : "btn-ghost"}`} onClick={() => setView("table")}>
            Table
          </button>
          <button type="button" className="btn btn-gold" onClick={() => setCreating(true)}>
            Add lead
          </button>
        </div>
      </div>

      <input
        className="field"
        placeholder="Search customer, city, owner, or project"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {creating ? (
        <section className="card p-4 md:p-5">
          <h2 className="mb-3 text-lg font-semibold">New lead / deal</h2>
          <DealForm submitLabel="Create and route" onSubmit={createFromForm} onCancel={() => setCreating(false)} />
        </section>
      ) : null}

      {view === "kanban" ? (
        <div className="flex gap-3 overflow-x-auto pb-3 scrollbar-thin">
          {DEAL_STAGES.map((stage) => {
            const column = deals.filter((deal) => deal.stage === stage);
            return (
              <section key={stage} className="card min-w-[260px] flex-1 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{stage}</h2>
                  <span className="badge bg-[var(--paper-2)]">{column.length}</span>
                </div>
                <div className="space-y-2">
                  {column.map((deal) => (
                    <article
                      key={deal.id}
                      className="rounded-2xl border border-[var(--line)] bg-white p-3"
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/plain", deal.id)}
                    >
                      <Link href={`/crm/${deal.id}`} className="font-semibold hover:underline">
                        {deal.title}
                      </Link>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {ENTITIES[deal.entityId].shortName} · {deal.city}
                      </p>
                      <p className="mt-2 text-sm font-semibold">
                        {formatMyr(deal.valueMyr)} · {formatKwp(deal.systemKwp)}
                      </p>
                      {isOverdue(deal.nextFollowUpAt) ? (
                        <p className="mt-1 text-xs font-semibold text-[var(--bad)]">Follow-up overdue</p>
                      ) : null}
                      <select
                        className="field mt-2 text-xs"
                        value={deal.stage}
                        onChange={(e) => void moveStage(deal, e.target.value as DealStage)}
                      >
                        {DEAL_STAGES.map((item) => (
                          <option key={item}>{item}</option>
                        ))}
                      </select>
                    </article>
                  ))}
                </div>
                <div
                  className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-2 text-center text-xs text-[var(--muted)]"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    const id = event.dataTransfer.getData("text/plain");
                    const deal = deals.find((item) => item.id === id);
                    if (deal) void moveStage(deal, stage);
                  }}
                >
                  Drop to move here
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-[var(--line)] text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3">Deal</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">kWp</th>
                <th className="px-4 py-3">Value</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((deal) => (
                <tr key={deal.id} className="border-b border-[var(--line)] last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/crm/${deal.id}`} className="font-semibold hover:underline">
                      {deal.title}
                    </Link>
                    <p className="text-xs text-[var(--muted)]">{deal.customerName}</p>
                  </td>
                  <td className="px-4 py-3">{ENTITIES[deal.entityId].shortName}</td>
                  <td className="px-4 py-3">{deal.stage}</td>
                  <td className="px-4 py-3">
                    {deal.city}, {deal.state}
                  </td>
                  <td className="px-4 py-3">{formatKwp(deal.systemKwp)}</td>
                  <td className="px-4 py-3 font-semibold">{formatMyr(deal.valueMyr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
