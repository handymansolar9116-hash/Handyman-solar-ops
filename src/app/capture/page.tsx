"use client";

import { FormEvent, useState } from "react";
import { CAPTURE_SOURCES } from "@/lib/constants";
import { MALAYSIAN_STATES, SEGMENTS, type MalaysianState, type Segment } from "@/lib/types";

export default function CapturePage() {
  const [submitted, setSubmitted] = useState<{ id: string; entityId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/leads/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactName: form.get("contactName"),
        company: form.get("company"),
        phone: form.get("phone"),
        email: form.get("email"),
        state: form.get("state"),
        city: form.get("city"),
        segment: form.get("segment"),
        systemKwp: form.get("systemKwp"),
        monthlyBillMyr: form.get("monthlyBillMyr"),
        source: form.get("source"),
        notes: form.get("notes"),
      }),
    });
    const json = (await response.json()) as { id?: string; entityId?: string; error?: string };
    setSaving(false);
    if (!response.ok || !json.id || !json.entityId) {
      setError(json.error ?? "Unable to submit enquiry");
      return;
    }
    setSubmitted({ id: json.id, entityId: json.entityId });
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
        Handyman Group Sdn Bhd
      </p>
      <h1 className="mt-2 text-3xl font-semibold">Solar enquiry</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Tell us about your site. We will route the lead to MagGen Energy, Handyman Group, Genesis Solar, or Dr. Solar.
      </p>

      {submitted ? (
        <section className="card mt-6 p-5">
          <h2 className="text-lg font-semibold">Thank you</h2>
          <p className="mt-2 text-sm">
            Your enquiry was received and assigned for follow-up. Reference {submitted.id}.
          </p>
        </section>
      ) : (
        <form className="card mt-6 grid gap-3 p-5" onSubmit={onSubmit}>
          <label className="text-sm font-semibold">
            Contact name
            <input className="field mt-1" name="contactName" required />
          </label>
          <label className="text-sm font-semibold">
            Company (optional)
            <input className="field mt-1" name="company" />
          </label>
          <label className="text-sm font-semibold">
            Phone / WhatsApp
            <input className="field mt-1" name="phone" required />
          </label>
          <label className="text-sm font-semibold">
            Email
            <input className="field mt-1" name="email" type="email" />
          </label>
          <label className="text-sm font-semibold">
            State / region
            <select className="field mt-1" name="state" defaultValue="Selangor">
              {MALAYSIAN_STATES.map((state: MalaysianState) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            City (optional)
            <input className="field mt-1" name="city" />
          </label>
          <label className="text-sm font-semibold">
            Segment
            <select className="field mt-1" name="segment" defaultValue="Residential">
              {SEGMENTS.map((segment: Segment) => (
                <option key={segment}>{segment}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Estimated system size (kWp)
            <input className="field mt-1" name="systemKwp" type="number" min="0" step="0.1" />
          </label>
          <label className="text-sm font-semibold">
            Or monthly TNB bill (RM)
            <input className="field mt-1" name="monthlyBillMyr" type="number" min="0" />
          </label>
          <label className="text-sm font-semibold">
            Lead source
            <select className="field mt-1" name="source" defaultValue="Website - Inquiry">
              {CAPTURE_SOURCES.map((source) => (
                <option key={source}>{source}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Notes
            <textarea className="field mt-1 min-h-24" name="notes" />
          </label>
          {error ? <p className="text-sm text-[var(--bad)]">{error}</p> : null}
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? "Sending…" : "Submit enquiry"}
          </button>
        </form>
      )}
    </main>
  );
}
