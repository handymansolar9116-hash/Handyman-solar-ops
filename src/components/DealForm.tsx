"use client";

import { useMemo, useState } from "react";
import { ENTITY_LIST, INTENT_LABELS, OWNERS, SEGMENT_INTENT } from "@/lib/constants";
import {
  DEAL_STAGES,
  LEAD_INTENTS,
  MALAYSIAN_STATES,
  SEGMENTS,
  type Deal,
  type EntityId,
  type LeadIntent,
  type MalaysianState,
  type Segment,
} from "@/lib/types";

export type DealFormValues = {
  title: string;
  customerName: string;
  contactName: string;
  phone: string;
  email: string;
  entityId: EntityId | "auto";
  segment: Segment;
  intent: LeadIntent;
  state: MalaysianState;
  city: string;
  systemKwp: string;
  valueMyr: string;
  stage: Deal["stage"];
  owner: string;
  source: string;
  nextFollowUpAt: string;
  notes: string;
};

const empty: DealFormValues = {
  title: "",
  customerName: "",
  contactName: "",
  phone: "",
  email: "",
  entityId: "auto",
  segment: "Residential",
  intent: "sales",
  state: "Selangor",
  city: "",
  systemKwp: "",
  valueMyr: "",
  stage: "New Lead",
  owner: OWNERS[0],
  source: "Manual",
  nextFollowUpAt: "",
  notes: "",
};

export function dealToForm(deal: Deal): DealFormValues {
  return {
    title: deal.title,
    customerName: deal.customerName,
    contactName: deal.contactName,
    phone: deal.phone,
    email: deal.email,
    entityId: deal.entityId,
    segment: deal.segment,
    intent: deal.intent,
    state: deal.state,
    city: deal.city,
    systemKwp: String(deal.systemKwp),
    valueMyr: String(deal.valueMyr),
    stage: deal.stage,
    owner: deal.owner,
    source: deal.source,
    nextFollowUpAt: deal.nextFollowUpAt ? deal.nextFollowUpAt.slice(0, 10) : "",
    notes: deal.notes,
  };
}

export function DealForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: DealFormValues;
  submitLabel: string;
  onSubmit: (values: DealFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<DealFormValues>(initial ?? empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const intentOptions = useMemo(() => LEAD_INTENTS, []);

  function set<K extends keyof DealFormValues>(key: K, value: DealFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  return (
    <form
      className="grid gap-3 md:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        setError(null);
        try {
          await onSubmit(values);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Unable to save");
        } finally {
          setSaving(false);
        }
      }}
    >
      <Field label="Deal title">
        <input className="field" required value={values.title} onChange={(e) => set("title", e.target.value)} />
      </Field>
      <Field label="Customer">
        <input className="field" required value={values.customerName} onChange={(e) => set("customerName", e.target.value)} />
      </Field>
      <Field label="Contact name">
        <input className="field" required value={values.contactName} onChange={(e) => set("contactName", e.target.value)} />
      </Field>
      <Field label="Phone">
        <input className="field" value={values.phone} onChange={(e) => set("phone", e.target.value)} />
      </Field>
      <Field label="Email">
        <input className="field" type="email" value={values.email} onChange={(e) => set("email", e.target.value)} />
      </Field>
      <Field label="Segment">
        <select
          className="field"
          value={values.segment}
          onChange={(e) => {
            const segment = e.target.value as Segment;
            setValues((current) => ({
              ...current,
              segment,
              intent: SEGMENT_INTENT[segment],
            }));
          }}
        >
          {SEGMENTS.map((segment) => (
            <option key={segment}>{segment}</option>
          ))}
        </select>
      </Field>
      <Field label="Intent">
        <select className="field" value={values.intent} onChange={(e) => set("intent", e.target.value as LeadIntent)}>
          {intentOptions.map((intent) => (
            <option key={intent} value={intent}>
              {INTENT_LABELS[intent]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Entity">
        <select
          className="field"
          value={values.entityId}
          onChange={(e) => set("entityId", e.target.value as DealFormValues["entityId"])}
        >
          <option value="auto">Auto-route</option>
          {ENTITY_LIST.map((entity) => (
            <option key={entity.id} value={entity.id}>
              {entity.legalName}
            </option>
          ))}
        </select>
      </Field>
      <Field label="State">
        <select className="field" value={values.state} onChange={(e) => set("state", e.target.value as MalaysianState)}>
          {MALAYSIAN_STATES.map((state) => (
            <option key={state}>{state}</option>
          ))}
        </select>
      </Field>
      <Field label="City">
        <input className="field" required value={values.city} onChange={(e) => set("city", e.target.value)} />
      </Field>
      <Field label="System size (kWp)">
        <input className="field" type="number" min="0" step="0.1" value={values.systemKwp} onChange={(e) => set("systemKwp", e.target.value)} />
      </Field>
      <Field label="Value (RM)">
        <input className="field" type="number" min="0" value={values.valueMyr} onChange={(e) => set("valueMyr", e.target.value)} />
      </Field>
      <Field label="Stage">
        <select className="field" value={values.stage} onChange={(e) => set("stage", e.target.value as Deal["stage"])}>
          {DEAL_STAGES.map((stage) => (
            <option key={stage}>{stage}</option>
          ))}
        </select>
      </Field>
      <Field label="Owner">
        <select className="field" value={values.owner} onChange={(e) => set("owner", e.target.value)}>
          {OWNERS.map((owner) => (
            <option key={owner}>{owner}</option>
          ))}
        </select>
      </Field>
      <Field label="Source">
        <input className="field" value={values.source} onChange={(e) => set("source", e.target.value)} />
      </Field>
      <Field label="Next follow-up">
        <input className="field" type="date" value={values.nextFollowUpAt} onChange={(e) => set("nextFollowUpAt", e.target.value)} />
      </Field>
      <div className="md:col-span-2">
        <Field label="Notes">
          <textarea className="field min-h-24" value={values.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
      </div>
      {error ? <p className="md:col-span-2 text-sm text-[var(--bad)]">{error}</p> : null}
      <div className="md:col-span-2 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-[var(--muted)]">{label}</span>
      {children}
    </label>
  );
}
