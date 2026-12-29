"use client";

import { useState } from "react";
import { formatMyr } from "@/lib/format";
import type { Deal } from "@/lib/types";

const SLOTS = ["2026-12-28", "2026-12-30", "2027-01-04", "2027-01-08"];

export function LifecyclePanel({ deal, onSaved }: { deal: Deal; onSaved: () => Promise<void> }) {
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<string | null>(null);

  async function patch(body: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    const response = await fetch(`/api/deals/${deal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await response.json();
    if (!response.ok) setError(json.error ?? "Unable to update deal");
    await onSaved();
    setSaving(false);
  }

  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">15-stage lifecycle</h2>
        <span className="badge bg-[var(--paper-2)]">
          Score {deal.leadScore ?? "—"} · {deal.leadTier ?? "Unscored"}
        </span>
      </div>
      <p className="text-sm text-[var(--muted)]">
        Original source {deal.originalSource ?? deal.source}
        {deal.referenceCode ? ` · Ref ${deal.referenceCode}` : ""}
        {deal.utmCampaign ? ` · ${deal.utmCampaign}` : ""}
      </p>
      {error ? <p className="text-sm text-[var(--bad)]">{error}</p> : null}
      {deal.marginApprovalRequired ? <p className="text-sm text-[var(--bad)]">Margin approval required — LOA is blocked.</p> : null}
      {deal.docsReadyForQuote ? <p className="text-sm">Docs complete — ready to quote.</p> : null}
      <p className="text-sm text-[var(--muted)]">
        {deal.engineeringLoadStudyRequired
          ? "Engineering load study required"
          : deal.segment === "O&M" || deal.segment === "Training Academy"
            ? "Public EZSolar selling price applies to installation quotes. Estimate, subject to engineering review and TNB/SEDA/ST approval."
            : `Public EZSolar estimate ${deal.quoteEstimateMyr != null ? `RM ${deal.quoteEstimateMyr.toLocaleString("en-MY")}` : "pending"}. Estimate, subject to engineering review and TNB/SEDA/ST approval.`}
      </p>
      <label className="text-sm font-semibold">
        Discount %
        <input
          className="field mt-1"
          type="number"
          defaultValue={deal.discountPct ?? 0}
          onBlur={(event) => void patch({ discountPct: Number(event.target.value) })}
        />
      </label>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm font-semibold">
          WhatsApp status
          <select
            className="field mt-1"
            value={deal.whatsappStatus ?? "Not Contacted"}
            onChange={(event) => void patch({ whatsappStatus: event.target.value, lastContactedAt: new Date().toISOString() })}
          >
            {["Not Contacted", "Sent", "Replied", "Booked", "No Response"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          LOA status
          <select className="field mt-1" value={deal.loaStatus ?? "Not Issued"} onChange={(event) => void patch({ loaStatus: event.target.value, loaSignedAt: event.target.value === "Signed" ? new Date().toISOString() : deal.loaSignedAt })}>
            {["Not Issued", "Issued", "Signed"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-2 md:grid-cols-4">
        {(
          [
            ["icOrSsm", "IC / SSM"],
            ["tnbBill", "TNB bill"],
            ["roofPhotos", "Roof photos"],
            ["ownershipProof", "Ownership proof"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(deal.docsChecklist?.[key])}
              onChange={(event) =>
                void patch({
                  docsChecklist: { ...(deal.docsChecklist ?? { icOrSsm: false, tnbBill: false, roofPhotos: false, ownershipProof: false }), [key]: event.target.checked },
                })
              }
            />
            {label}
          </label>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <PaymentField label="10% deposit" status={deal.depositStatus} amount={deal.depositAmountMyr} onStatus={(status) => void patch({ depositStatus: status, depositPaidAt: status === "Paid" ? new Date().toISOString() : null, depositInvoiceNo: deal.depositInvoiceNo ?? `INV-10-${deal.id.slice(-4)}` })} />
        <PaymentField label="50% T-7" status={deal.progressStatus} amount={deal.progressAmountMyr} onStatus={(status) => void patch({ progressStatus: status, progressPaidAt: status === "Paid" ? new Date().toISOString() : null, progressInvoiceNo: deal.progressInvoiceNo ?? `INV-50-${deal.id.slice(-4)}` })} />
        <PaymentField label="40% balance" status={deal.balanceStatus} amount={deal.balanceAmountMyr} onStatus={(status) => void patch({ balanceStatus: status, balancePaidAt: status === "Paid" ? new Date().toISOString() : null, balanceInvoiceNo: deal.balanceInvoiceNo ?? `INV-40-${deal.id.slice(-4)}` })} />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm font-semibold">
          SEDA status
          <select className="field mt-1" value={deal.sedaStatus ?? "Pending Docs"} onChange={(event) => void patch({ sedaStatus: event.target.value, sedaSubmittedAt: event.target.value === "Submitted" ? new Date().toISOString() : deal.sedaSubmittedAt })}>
            {["Pending Docs", "Submitted", "Approved", "Revision Needed"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Material prep
          <select className="field mt-1" value={deal.materialPrepStatus ?? "Pending"} onChange={(event) => void patch({ materialPrepStatus: event.target.value })}>
            {["Pending", "Staging", "Ready"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      {deal.sedaStatus === "Approved" ? (
        <div>
          <p className="text-sm font-semibold">Available install slots</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SLOTS.map((slot) => (
              <button key={slot} type="button" className="btn btn-ghost" disabled={saving} onClick={() => void patch({ confirmedInstallDate: slot, assignedCrew: deal.assignedCrew ?? "Crew Central B" })}>
                {slot}
              </button>
            ))}
          </div>
          {deal.confirmedInstallDate ? <p className="mt-2 text-sm">Confirmed {deal.confirmedInstallDate}</p> : null}
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-sm font-semibold">
          Review rating
          <input className="field mt-1" type="number" min={1} max={5} defaultValue={deal.reviewRating ?? ""} onBlur={(event) => void patch({ reviewRating: Number(event.target.value), reviewRequestStatus: "Received" })} />
        </label>
        <label className="text-sm font-semibold">
          Referral code
          <input className="field mt-1" readOnly value={deal.referralCode ?? "Issued after handover"} />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={Boolean(deal.isPhysicalSalesAgent)} onChange={(event) => void patch({ isPhysicalSalesAgent: event.target.checked, agentTier: event.target.checked ? "Bronze" : null, agentCommissionRate: event.target.checked ? 0.02 : null })} />
          Physical sales agent
        </label>
      </div>
    </section>
  );
}

function PaymentField({
  label,
  status,
  amount,
  onStatus,
}: {
  label: string;
  status?: string | null;
  amount?: number | null;
  onStatus: (status: string) => void;
}) {
  return (
    <label className="text-sm font-semibold">
      {label} · {formatMyr(amount ?? 0)}
      <select className="field mt-1" value={status ?? "Unbilled"} onChange={(event) => onStatus(event.target.value)}>
        {["Unbilled", "Invoiced", "Paid"].map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
    </label>
  );
}
