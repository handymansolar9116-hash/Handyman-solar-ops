"use client";

import { useEffect, useMemo, useState } from "react";
import { useAppData } from "@/components/AppDataProvider";
import { ENTITIES, INTENT_LABELS } from "@/lib/constants";
import {
  LEAD_INTENTS,
  MALAYSIAN_STATES,
  SEGMENTS,
  type LeadIntent,
  type MalaysianState,
  type RoutingMatch,
  type RoutingRule,
  type Segment,
} from "@/lib/types";

export default function AutomationPage() {
  const { data, refresh } = useAppData();
  const [rules, setRules] = useState<RoutingRule[] | null>(null);
  const [simulate, setSimulate] = useState({
    customerName: "Simulated customer",
    segment: "Residential" as Segment,
    state: "Johor" as MalaysianState,
    intent: "sales" as LeadIntent,
    notes: "Need a home solar quotation",
  });
  const [match, setMatch] = useState<RoutingMatch | null>(null);
  const [recentLeads, setRecentLeads] = useState<
    Array<{
      id: string;
      title: string;
      contactName: string;
      entityId: string;
      state: string;
      segment: string;
      source: string;
    }>
  >([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [canManage, setCanManage] = useState(false);
  const captureUrl =
    typeof window === "undefined" ? "/capture" : `${window.location.origin}/capture`;
  const intakeUrl =
    typeof window === "undefined" ? "/api/leads/intake" : `${window.location.origin}/api/leads/intake`;

  const currentRules = rules ?? data?.store.routingRules ?? [];
  const pending = useMemo(
    () => data?.store.handoffs.filter((item) => item.status === "pending") ?? [],
    [data],
  );

  useEffect(() => {
    void fetch("/api/leads/recent", { cache: "no-store" })
      .then((response) => response.json())
      .then((json: { leads?: typeof recentLeads }) => setRecentLeads(json.leads ?? []))
      .catch(() => setRecentLeads([]));
  }, [data]);

  useEffect(() => {
    void fetch("/api/access/me")
      .then((response) => response.json())
      .then((json) => setCanManage(Boolean(json.canViewManagementOps)))
      .catch(() => undefined);
  }, []);

  if (!data) return <p className="text-sm text-[var(--muted)]">Loading automation…</p>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">AI automation & handoff engine</h1>
        <p className="text-sm text-[var(--muted)]">
          Route new leads by scope and region, then hand won sales to installers and completed jobs to Dr. Solar.
        </p>
      </div>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Intake & webhooks</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Website and ad leads land here, then auto-route to the right group company.
        </p>
        <div className="mt-3 space-y-3 text-sm">
          <CopyRow
            label="Capture page"
            value={captureUrl}
            copied={copied}
            onCopy={setCopied}
          />
          <CopyRow
            label="Webhook URL"
            value={intakeUrl}
            copied={copied}
            onCopy={setCopied}
          />
          <pre className="overflow-x-auto rounded-2xl bg-[var(--paper)] p-4 text-xs leading-6">{`POST ${intakeUrl}
Authorization: Bearer <SOLAR_OPS_LEAD_WEBHOOK_TOKEN>
Content-Type: application/json

{
  "contactName": "Aisha Rahman",
  "company": "",
  "phone": "+6012-000 1111",
  "email": "aisha@example.my",
  "state": "Selangor",
  "segment": "Residential",
  "systemKwp": 10.5,
  "monthlyBillMyr": 450,
  "source": "Facebook",
  "notes": "From lead ad"
}

Use the same payload from Facebook Lead Ads, TikTok Lead Gen, Zapier, Make, or n8n.
Map source to Website, Facebook, TikTok, Gmail RFQ, Market Search, or Referral.`}</pre>
        </div>
        <div className="mt-4 space-y-2">
          <h3 className="font-semibold">Recent captured leads</h3>
          {recentLeads.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No website or webhook leads yet.</p>
          ) : (
            recentLeads.map((lead) => (
              <a key={lead.id} href={`/crm/${lead.id}`} className="block rounded-2xl border border-[var(--line)] p-3">
                <p className="font-semibold">{lead.title}</p>
                <p className="text-sm text-[var(--muted)]">
                  {lead.contactName} · {lead.segment} · {lead.state} · {lead.source} · {lead.entityId}
                </p>
              </a>
            ))
          )}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Test / simulate lead routing</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <input
            className="field"
            value={simulate.customerName}
            onChange={(e) => setSimulate({ ...simulate, customerName: e.target.value })}
          />
          <select
            className="field"
            value={simulate.segment}
            onChange={(e) => setSimulate({ ...simulate, segment: e.target.value as Segment })}
          >
            {SEGMENTS.map((segment) => (
              <option key={segment}>{segment}</option>
            ))}
          </select>
          <select
            className="field"
            value={simulate.state}
            onChange={(e) => setSimulate({ ...simulate, state: e.target.value as MalaysianState })}
          >
            {MALAYSIAN_STATES.map((state) => (
              <option key={state}>{state}</option>
            ))}
          </select>
          <select
            className="field"
            value={simulate.intent}
            onChange={(e) => setSimulate({ ...simulate, intent: e.target.value as LeadIntent })}
          >
            {LEAD_INTENTS.map((intent) => (
              <option key={intent} value={intent}>
                {INTENT_LABELS[intent]}
              </option>
            ))}
          </select>
          <textarea
            className="field md:col-span-2"
            value={simulate.notes}
            onChange={(e) => setSimulate({ ...simulate, notes: e.target.value })}
          />
        </div>
        <button
          type="button"
          className="btn btn-gold mt-3"
          onClick={async () => {
            const response = await fetch("/api/routing/simulate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(simulate),
            });
            const json = (await response.json()) as { match: RoutingMatch };
            setMatch(json.match);
          }}
        >
          Simulate routing
        </button>
        {match ? (
          <div className="mt-3 rounded-2xl bg-[var(--paper)] p-4">
            <p className="font-semibold">{ENTITIES[match.entityId].legalName}</p>
            <p className="text-sm text-[var(--muted)]">{match.reason}</p>
          </div>
        ) : null}
      </section>

      <section className="card p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="text-lg font-semibold">Editable routing rules</h2>
          {canManage ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await fetch("/api/routing-rules", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ rules: currentRules }),
                });
                setRules(null);
                await refresh();
              }}
            >
              Save rules
            </button>
          ) : null}
        </div>
        <div className="mt-4 space-y-3">
          {currentRules
            .slice()
            .sort((a, b) => a.priority - b.priority)
            .map((rule) => (
              <article key={rule.id} className="rounded-2xl border border-[var(--line)] p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <input
                    className="field"
                    value={rule.name}
                    onChange={(e) =>
                      setRules(
                        currentRules.map((item) =>
                          item.id === rule.id ? { ...item, name: e.target.value } : item,
                        ),
                      )
                    }
                  />
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) =>
                        setRules(
                          currentRules.map((item) =>
                            item.id === rule.id ? { ...item, enabled: e.target.checked } : item,
                          ),
                        )
                      }
                    />
                    Enabled
                  </label>
                </div>
                <p className="mt-2 text-sm text-[var(--muted)]">{rule.description}</p>
                <div className="mt-3 grid gap-2 md:grid-cols-3">
                  <label className="text-sm">
                    Priority
                    <input
                      className="field mt-1"
                      type="number"
                      value={rule.priority}
                      onChange={(e) =>
                        setRules(
                          currentRules.map((item) =>
                            item.id === rule.id ? { ...item, priority: Number(e.target.value) } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label className="text-sm">
                    Target entity
                    <select
                      className="field mt-1"
                      value={rule.targetEntityId}
                      onChange={(e) =>
                        setRules(
                          currentRules.map((item) =>
                            item.id === rule.id
                              ? { ...item, targetEntityId: e.target.value as RoutingRule["targetEntityId"] }
                              : item,
                          ),
                        )
                      }
                    >
                      {Object.values(ENTITIES).map((entity) => (
                        <option key={entity.id} value={entity.id}>
                          {entity.shortName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-sm text-[var(--muted)] md:self-end">
                    Intents: {rule.intents.join(", ") || "any"} · States: {rule.states.join(", ") || "any"}
                  </p>
                </div>
              </article>
            ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Handoff settings</h2>
        <div className="mt-3 flex flex-col gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={data.store.settings.autoCreateHandoffs}
              onChange={async (e) => {
                await fetch("/api/settings", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    ...data.store.settings,
                    autoCreateHandoffs: e.target.checked,
                  }),
                });
                await refresh();
              }}
            />
            Automatically create handoffs when MagGen deals are won or installations are handed over
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={data.store.settings.autoCompleteHandoffs}
              onChange={async (e) => {
                await fetch("/api/settings", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    ...data.store.settings,
                    autoCompleteHandoffs: e.target.checked,
                  }),
                });
                await refresh();
              }}
            />
            Automatically complete handoffs and open the downstream job or O&M lead
          </label>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold">Cross-entity handoff queue</h2>
        <div className="mt-3 space-y-3">
          {pending.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No pending handoffs.</p>
          ) : (
            pending.map((handoff) => (
              <article key={handoff.id} className="rounded-2xl border border-[var(--line)] p-4">
                <p className="font-semibold">{handoff.reason}</p>
                <p className="text-sm text-[var(--muted)]">
                  {ENTITIES[handoff.fromEntityId].shortName} → {ENTITIES[handoff.toEntityId].shortName}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="btn btn-gold"
                    onClick={async () => {
                      await fetch(`/api/handoffs/${handoff.id}`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "complete" }),
                      });
                      await refresh();
                    }}
                  >
                    Complete handoff
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={async () => {
                      await fetch(`/api/handoffs/${handoff.id}`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "cancel" }),
                      });
                      await refresh();
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function CopyRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: string | null;
  onCopy: (value: string | null) => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-[var(--line)] p-3 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">{label}</p>
        <p className="break-all font-semibold">{value}</p>
      </div>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          onCopy(label);
        }}
      >
        {copied === label ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
