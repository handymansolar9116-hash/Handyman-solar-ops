import { sql } from "./db";
import { createId, nowIso } from "./ids";
import { qualificationDocsComplete } from "./lifecycle";
import { updateStore } from "./store";
import type { Deal } from "./types";
import { whatsappLiveConfigured } from "./phase1-runtime";

const MILESTONES = [
  { key: "site_survey_booked", template: "site_survey_booked" },
  { key: "seda_approved", template: "seda_approved" },
  { key: "install_date_confirmed", template: "install_date_confirmed" },
  { key: "testing_commissioning", template: "testing_commissioning" },
  { key: "handover", template: "handover" },
] as const;

export function step6Complete(deal: Deal) {
  return qualificationDocsComplete(deal) && deal.loaStatus === "Signed" && deal.depositStatus === "Paid";
}

export async function maybeDeliveryHandoff(deal: Deal) {
  if (!step6Complete(deal)) return null;

  await updateStore((store) => {
    const current = store.deals.find((item) => item.id === deal.id);
    if (!current) return;
    current.engineeringStatus = current.engineeringStatus === "Not Started" ? "In Review" : current.engineeringStatus;
    if (current.stage === "Docs & Deposit" || current.stage === "Quotation / RFQ") {
      current.stage = "Engineering Review";
    }
    current.sedaStatus = current.sedaStatus ?? "Pending Docs";
    const existing = store.jobs.find((job) => job.dealId === current.id);
    if (!existing) {
      store.jobs.unshift({
        id: createId("job"),
        dealId: current.id,
        projectName: current.title,
        customerName: current.customerName,
        entityId: current.entityId,
        state: current.state,
        city: current.city,
        systemKwp: current.systemKwp,
        valueMyr: current.valueMyr,
        crew: current.entityId === "genesis" ? "Crew Selatan C" : "Crew Central B",
        status: "scheduled",
        scheduledStart: nowIso(),
        milestones: {
          siteSurvey: false,
          seda: false,
          tnb: false,
          installation: false,
          commissioning: false,
          handover: false,
        },
        isSample: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
    }
  });

  const existingOutbox = await sql<{ id: string }>("select id from pms_project_outbox where deal_id = $1 limit 1", [deal.id]);
  if (!existingOutbox[0]) {
    await sql(
      `insert into pms_project_outbox (id, deal_id, payload_json, status, created_at)
       values ($1, $2, $3::jsonb, 'queued', now())`,
      [
        createId("pmsq"),
        deal.id,
        JSON.stringify({
          project_code: deal.referenceCode ?? deal.id,
          site_name: `${deal.city}, ${deal.state}`,
          client_name: deal.customerName,
          capacity_kwp: deal.systemKwp,
          entityId: deal.entityId,
          note: "Queued only. Handyman-PMS stays read-only until write integration is approved.",
        }),
      ],
    );
  }

  for (const milestone of MILESTONES) {
    const existing = await sql<{ id: string }>(
      "select id from delivery_notifications where deal_id = $1 and milestone = $2 limit 1",
      [deal.id, milestone.key],
    );
    if (existing[0]) continue;
    await sql(
      `insert into delivery_notifications (id, deal_id, milestone, template_name, status, created_at)
       values ($1, $2, $3, $4, $5, now())`,
      [createId("ntf"), deal.id, milestone.key, milestone.template, whatsappLiveConfigured() ? "ready" : "draft"],
    );
  }

  return { queued: true };
}

export async function listDeliveryOutbox() {
  const projects = await sql<Record<string, unknown>>(
    "select id, deal_id, payload_json, status, created_at from pms_project_outbox order by created_at desc limit 30",
  );
  const notifications = await sql<Record<string, unknown>>(
    "select id, deal_id, milestone, template_name, status, created_at from delivery_notifications order by created_at desc limit 40",
  );
  return { projects, notifications };
}

export async function resetDelivery() {
  await sql("delete from pms_project_outbox");
  await sql("delete from delivery_notifications");
}
