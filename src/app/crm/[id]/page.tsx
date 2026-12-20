"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AssistantPanel } from "@/components/AssistantPanel";
import { LifecyclePanel } from "@/components/LifecyclePanel";
import { DealForm, dealToForm, type DealFormValues } from "@/components/DealForm";
import { useAppData } from "@/components/AppDataProvider";
import { ENTITIES, SALES_REPS } from "@/lib/constants";
import type { SalesRepId } from "@/lib/types";
import { formatDateTime, formatKwp, formatMyr } from "@/lib/format";
import type { Activity, Deal, Handoff, InstallationJob } from "@/lib/types";

type Bundle = {
  deal: Deal;
  activities: Activity[];
  handoffs: Handoff[];
  job: InstallationJob | null;
};

export default function DealDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { refresh } = useAppData();
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const response = await fetch(`/api/deals/${params.id}`, { cache: "no-store" });
    if (!response.ok) {
      setError("Deal not found");
      return;
    }
    setBundle((await response.json()) as Bundle);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  if (error) return <p className="text-sm text-[var(--bad)]">{error}</p>;
  if (!bundle) return <p className="text-sm text-[var(--muted)]">Loading deal…</p>;

  const { deal } = bundle;

  async function save(values: DealFormValues) {
    const response = await fetch(`/api/deals/${deal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        entityId: values.entityId === "auto" ? deal.entityId : values.entityId,
        systemKwp: Number(values.systemKwp),
        valueMyr: Number(values.valueMyr),
        nextFollowUpAt: values.nextFollowUpAt ? new Date(values.nextFollowUpAt).toISOString() : null,
      }),
    });
    if (!response.ok) throw new Error("Unable to save deal");
    setEditing(false);
    await load();
    await refresh();
  }

  return (
    <div className="space-y-4">
      <Link href="/crm" className="text-sm font-semibold text-[var(--navy)]">
        ← Back to pipeline
      </Link>
      <section className="card p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              {ENTITIES[deal.entityId].legalName} · {deal.segment}
            </p>
            <h1 className="mt-1 text-2xl font-semibold">{deal.title}</h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {deal.customerName} · {deal.contactName} · {deal.phone}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {deal.isSample ? <span className="badge bg-[var(--gold-2)]">SAMPLE</span> : null}
            <button type="button" className="btn btn-ghost" onClick={() => setEditing((value) => !value)}>
              {editing ? "Close editor" : "Edit deal"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                if (!confirm("Delete this deal?")) return;
                await fetch(`/api/deals/${deal.id}`, { method: "DELETE" });
                await refresh();
                router.push("/crm");
              }}
            >
              Delete
            </button>
          </div>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Stage" value={deal.stage} />
          <Info label="Value" value={formatMyr(deal.valueMyr)} />
          <Info label="System" value={formatKwp(deal.systemKwp)} />
          <Info label="Site" value={`${deal.city}, ${deal.state}`} />
          <Info label="Owner" value={deal.owner} />
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">Sales rep</dt>
            <select
              className="field mt-1"
              value={deal.salesRepId ?? ""}
              onChange={async (event) => {
                await fetch(`/api/deals/${deal.id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ salesRepId: event.target.value as SalesRepId }),
                });
                await load();
                await refresh();
              }}
            >
              <option value="">Unassigned</option>
              {Object.values(SALES_REPS).map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name}
                </option>
              ))}
            </select>
          </div>
          <Info label="Source" value={deal.source} />
          <Info label="Next follow-up" value={formatDateTime(deal.nextFollowUpAt)} />
          <Info label="Intent" value={deal.intent} />
        </dl>
        {deal.notes ? <p className="mt-4 text-sm leading-6">{deal.notes}</p> : null}
      </section>

      {editing ? (
        <section className="card p-5">
          <DealForm initial={dealToForm(deal)} submitLabel="Save changes" onSubmit={save} onCancel={() => setEditing(false)} />
        </section>
      ) : null}

      <LifecyclePanel
        deal={deal}
        onSaved={async () => {
          await load();
          await refresh();
        }}
      />

      <AssistantPanel dealId={deal.id} />

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="card p-5">
          <h2 className="text-lg font-semibold">Activity log</h2>
          <form
            className="mt-3 flex gap-2"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!note.trim()) return;
              await fetch(`/api/deals/${deal.id}/activities`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: note }),
              });
              setNote("");
              await load();
            }}
          >
            <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Log a call, WhatsApp, or site note" />
            <button className="btn btn-primary" type="submit">
              Add
            </button>
          </form>
          <div className="mt-4 space-y-3">
            {bundle.activities.map((activity) => (
              <div key={activity.id} className="rounded-2xl border border-[var(--line)] p-3">
                <p className="text-sm">{activity.message}</p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {activity.actor} · {formatDateTime(activity.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </article>
        <article className="card p-5">
          <h2 className="text-lg font-semibold">Handoffs & job</h2>
          <div className="mt-3 space-y-3">
            {bundle.handoffs.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No handoffs linked to this deal yet.</p>
            ) : (
              bundle.handoffs.map((handoff) => (
                <div key={handoff.id} className="rounded-2xl border border-[var(--line)] p-3">
                  <p className="font-semibold">{handoff.reason}</p>
                  <p className="text-sm text-[var(--muted)]">{handoff.status}</p>
                  {handoff.status === "pending" ? (
                    <button
                      type="button"
                      className="btn btn-gold mt-2"
                      onClick={async () => {
                        await fetch(`/api/handoffs/${handoff.id}`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "complete" }),
                        });
                        await load();
                        await refresh();
                      }}
                    >
                      Complete handoff
                    </button>
                  ) : null}
                </div>
              ))
            )}
            {bundle.job ? (
              <div className="rounded-2xl bg-[var(--paper)] p-3 text-sm">
                Job {bundle.job.projectName} · {bundle.job.crew} · {bundle.job.status}
              </div>
            ) : null}
          </div>
        </article>
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}
