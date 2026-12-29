"use client";

import { useEffect, useState } from "react";
import { ManagementGate } from "@/components/ManagementGate";
import { formatMyr } from "@/lib/format";

type Ledger = {
  cashCollectedMyr: number;
  ageing: Record<string, number>;
  rows: Array<Record<string, unknown>>;
};

export default function FinancePage() {
  return (
    <ManagementGate>
      <FinanceScreen />
    </ManagementGate>
  );
}

function FinanceScreen() {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  const [outbox, setOutbox] = useState<{ projects: Array<Record<string, unknown>>; notifications: Array<Record<string, unknown>> } | null>(null);
  const [floor, setFloor] = useState<string>("");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [dealId, setDealId] = useState("");

  async function load() {
    const me = await fetch("/api/access/me").then((response) => response.json());
    setIsSuperAdmin(Boolean(me.isSuperAdmin));
    setLedger(await fetch("/api/finance/ledger").then((response) => response.json()));
    setEvents((await fetch("/api/capi/events").then((response) => response.json())).events ?? []);
    setOutbox(await fetch("/api/delivery/outbox").then((response) => response.json()));
    if (me.isSuperAdmin) {
      const settings = await fetch("/api/finance/settings").then((response) => response.json());
      setFloor(String(settings.discountFloorPct ?? ""));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (!ledger) return <p className="text-sm text-[var(--muted)]">Loading finance ledger…</p>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Finance guardrails</h1>
        <p className="text-sm text-[var(--muted)]">Collections, retention ageing, conversion queue, and PMS project outbox. Management only.</p>
      </div>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="card p-4"><p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">Cash collected</p><p className="mt-2 text-2xl font-semibold">{formatMyr(ledger.cashCollectedMyr)}</p></article>
        {Object.entries(ledger.ageing).map(([key, value]) => (
          <article key={key} className="card p-4"><p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">{key}</p><p className="mt-2 text-2xl font-semibold">{formatMyr(value)}</p></article>
        ))}
      </section>
      {isSuperAdmin ? (
        <form
          className="card flex flex-col gap-2 p-4 md:flex-row"
          onSubmit={async (event) => {
            event.preventDefault();
            await fetch("/api/finance/settings", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ discountFloorPct: Number(floor) }),
            });
            await load();
          }}
        >
          <input className="field" value={floor} onChange={(event) => setFloor(event.target.value)} placeholder="Discount floor %" />
          <button className="btn btn-primary" type="submit">Save floor</button>
        </form>
      ) : null}
      <form
        className="card flex flex-col gap-2 p-4 md:flex-row"
        onSubmit={async (event) => {
          event.preventDefault();
          await fetch("/api/finance/approve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dealId, reason: "Approved from finance desk" }),
          });
          await load();
        }}
      >
        <input className="field" value={dealId} onChange={(event) => setDealId(event.target.value)} placeholder="Deal id for margin approval" />
        <button className="btn btn-primary" type="submit">Log margin approval</button>
      </form>
      <section className="card p-4">
        <h2 className="font-semibold">Ledger</h2>
        <div className="mt-3 space-y-2">
          {ledger.rows.slice(0, 40).map((row, index) => (
            <div key={index} className="flex justify-between rounded-2xl border border-[var(--line)] p-3 text-sm">
              <span>{String(row.customerName)} · {String(row.milestone)} · {String(row.ageing)}</span>
              <span>{formatMyr(Number(row.amountMyr ?? 0))}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="card p-4">
        <h2 className="font-semibold">Ad conversion queue</h2>
        {events.map((event) => (
          <p key={String(event.id)} className="mt-2 text-sm">{String(event.event_name)} · {String(event.status)} · RM {String(event.value_myr)}</p>
        ))}
      </section>
      <section className="card p-4">
        <h2 className="font-semibold">PMS project outbox</h2>
        <p className="text-sm text-[var(--muted)]">Queued only. Handyman-PMS stays read-only.</p>
        {(outbox?.projects ?? []).map((row) => (
          <p key={String(row.id)} className="mt-2 text-sm">{String(row.deal_id)} · {String(row.status)}</p>
        ))}
      </section>
    </div>
  );
}
