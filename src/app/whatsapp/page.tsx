"use client";

import { useEffect, useState } from "react";

type Inbox = {
  mode: string;
  conversations: Array<Record<string, unknown>>;
  templates: Array<Record<string, unknown>>;
  documents: Array<Record<string, unknown>>;
  externalCalls: number;
};

export default function WhatsAppPage() {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [thread, setThread] = useState<{ conversation: Record<string, unknown> | null; messages: Array<Record<string, unknown>> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entity, setEntity] = useState("maggen");
  const [sim, setSim] = useState({ phone: "+60123456789", name: "Sandbox Customer", text: "Hi, I want a solar quote", type: "text", filename: "", entityId: "maggen", segment: "Residential" });
  const [reply, setReply] = useState("");
  const [broadcast, setBroadcast] = useState({ name: "ATAP nurture", templateName: "followup_day_1", entity: "maggen", tier: "Warm", scheme: "Solar ATAP" });
  const [broadcasts, setBroadcasts] = useState<Array<Record<string, unknown>>>([]);
  const [canManage, setCanManage] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  async function load() {
    const me = await fetch("/api/access/me").then((response) => response.json());
    setCanManage(Boolean(me.canViewManagementOps));
    setIsSuperAdmin(Boolean(me.isSuperAdmin));
    const response = await fetch(`/api/whatsapp/inbox?entity=${entity}`);
    const json = await response.json();
    if (!response.ok) {
      setError(json.error ?? "Unable to open WhatsApp inbox");
      return;
    }
    setInbox(json);
    if (me.canViewManagementOps) {
      const campaign = await fetch("/api/broadcasts").then((item) => item.json());
      setBroadcasts(campaign.broadcasts ?? []);
    }
  }

  async function openThread(id: string) {
    setSelected(id);
    const response = await fetch(`/api/whatsapp/conversations/${id}`);
    setThread(await response.json());
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entity]);

  if (error) return <p className="text-sm text-[var(--bad)]">{error}</p>;
  if (!inbox) return <p className="text-sm text-[var(--muted)]">Loading WhatsApp inbox…</p>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">WhatsApp AI intake</h1>
        <p className="text-sm text-[var(--muted)]">
          {inbox.mode === "sandbox"
            ? "Sandbox / Preview mode — test messages stay inside solar-ops and nothing is sent to Meta."
            : "Live WhatsApp Business Cloud API is configured."}{" "}
          AI quotes only the public EZSolar selling price. Discount requests are flagged for human approval.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ["maggen", "MagGen"],
          ["handyman", "Handyman"],
          ["genesis", "Genesis"],
          ["drsolar", "Dr. Solar"],
          ["all", "All entities"],
        ].map(([id, label]) => (
          <button key={id} type="button" className={`btn ${entity === id ? "btn-primary" : "btn-ghost"}`} onClick={() => setEntity(id)}>
            {label}
          </button>
        ))}
      </div>

      {canManage ? (
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">Sandbox simulator</h2>
          <p className="text-sm text-[var(--muted)]">Pilot default is MagGen residential.</p>
          <div className="grid gap-2 md:grid-cols-2">
            <input className="field" value={sim.phone} onChange={(event) => setSim({ ...sim, phone: event.target.value })} placeholder="Phone" />
            <input className="field" value={sim.name} onChange={(event) => setSim({ ...sim, name: event.target.value })} placeholder="Name" />
            <input className="field md:col-span-2" value={sim.text} onChange={(event) => setSim({ ...sim, text: event.target.value })} placeholder="Inbound text or caption" />
            <select className="field" value={sim.type} onChange={(event) => setSim({ ...sim, type: event.target.value })}>
              <option value="text">Text</option>
              <option value="image">Image</option>
              <option value="document">Document</option>
            </select>
            <input className="field" value={sim.filename} onChange={(event) => setSim({ ...sim, filename: event.target.value })} placeholder="Filename, e.g. tnb-bill.jpg" />
            <select className="field" value={sim.entityId} onChange={(event) => setSim({ ...sim, entityId: event.target.value })}>
              <option value="maggen">MagGen</option>
              <option value="handyman">Handyman</option>
              <option value="genesis">Genesis</option>
              <option value="drsolar">Dr. Solar</option>
            </select>
            <select className="field" value={sim.segment} onChange={(event) => setSim({ ...sim, segment: event.target.value })}>
              <option>Residential</option>
              <option>Commercial</option>
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              const response = await fetch("/api/whatsapp/sandbox/inbound", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(sim),
              });
              const json = await response.json();
              if (!response.ok) setError(json.error ?? "Simulator failed");
              await load();
              if (json.conversation?.id) await openThread(json.conversation.id);
            }}
          >
            Post test inbound
          </button>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <section className="card p-3">
          {inbox.conversations.length === 0 ? <p className="text-sm text-[var(--muted)]">No conversations yet.</p> : null}
          {inbox.conversations.map((row) => (
            <button
              key={String(row.id)}
              type="button"
              className={`mb-2 w-full rounded-2xl border border-[var(--line)] p-3 text-left text-sm ${selected === row.id ? "bg-[var(--paper-2)]" : ""}`}
              onClick={() => void openThread(String(row.id))}
            >
              <p className="font-semibold">{String(row.customer_name ?? row.phone)}</p>
              <p className="text-[var(--muted)]">{String(row.phone)} · {row.opted_out ? "opted out" : String(row.status)}</p>
              {row.discount_request ? <p className="text-[var(--bad)]">{String(row.flag_reason ?? "Discount request — human approval required")}</p> : null}
            </button>
          ))}
        </section>
        <section className="card space-y-3 p-4">
          {!thread?.conversation ? <p className="text-sm text-[var(--muted)]">Select a conversation.</p> : null}
          {thread?.messages.map((message) => (
            <div key={String(message.id)} className={`rounded-2xl p-3 text-sm ${message.direction === "inbound" ? "bg-[var(--paper-2)]" : "bg-white border border-[var(--line)]"}`}>
              <p className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">{String(message.direction)} · {String(message.message_type)}</p>
              <p>{String(message.body ?? "")}</p>
            </div>
          ))}
          {thread?.conversation ? (
            <form
              className="flex gap-2"
              onSubmit={async (event) => {
                event.preventDefault();
                const response = await fetch(`/api/whatsapp/conversations/${thread.conversation?.id}`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ body: reply }),
                });
                const json = await response.json();
                if (!response.ok) setError(json.error ?? "Send failed");
                setReply("");
                await openThread(String(thread.conversation?.id));
              }}
            >
              <input className="field" value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Reply inside the 24-hour window" />
              <button className="btn btn-primary" type="submit">Send</button>
            </form>
          ) : null}
        </section>
      </div>

      {canManage ? (
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">Document review queue</h2>
          {inbox.documents.map((item) => (
            <div key={String(item.id)} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
              {String(item.caption)} · {String(item.doc_type)} · {String(item.status)}
              {item.status === "pending" ? (
                <button
                  type="button"
                  className="btn btn-ghost ml-2"
                  onClick={async () => {
                    await fetch("/api/docs/review", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: item.id,
                        docType: item.doc_type === "unknown" ? "tnb_bill" : item.doc_type,
                        accountType: "Domestic",
                        monthlyKwh: 650,
                        billAmountMyr: 420,
                        state: "Selangor",
                      }),
                    });
                    await load();
                  }}
                >
                  Mark reviewed
                </button>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      {canManage ? (
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">Broadcast draft</h2>
          <p className="text-sm text-[var(--muted)]">Campaigns stay drafts until a Super Admin approves them. Sandbox never sends externally.</p>
          <div className="grid gap-2 md:grid-cols-2">
            <input className="field" value={broadcast.name} onChange={(event) => setBroadcast({ ...broadcast, name: event.target.value })} />
            <select className="field" value={broadcast.templateName} onChange={(event) => setBroadcast({ ...broadcast, templateName: event.target.value })}>
              {inbox.templates.map((item) => (
                <option key={String(item.name)} value={String(item.name)}>{String(item.name)}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await fetch("/api/broadcasts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: broadcast.name,
                  templateName: broadcast.templateName,
                  filters: { entity: broadcast.entity, tier: broadcast.tier, scheme: broadcast.scheme },
                }),
              });
              await load();
            }}
          >
            Save draft campaign
          </button>
          {broadcasts.map((item) => (
            <div key={String(item.id)} className="flex items-center justify-between rounded-2xl border border-[var(--line)] p-3 text-sm">
              <span>{String(item.name)} · {String(item.status)}</span>
              {isSuperAdmin && item.status === "draft" ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={async () => {
                    await fetch("/api/broadcasts", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: item.id }),
                    });
                    await load();
                  }}
                >
                  Approve
                </button>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
