import { sql } from "./db";
import { createId } from "./ids";
import { sendConversationMessage, seedWhatsApp } from "./whatsapp";
import { readStore } from "./store";
import type { EntityId, LeadTier } from "./types";

const DEFAULT_STEPS = [1, 3, 7, 14];

export async function seedCadence() {
  const rows = await sql<{ count: number }>("select count(*)::int as count from sla_cadence");
  if (Number(rows[0]?.count ?? 0) > 0) return;
  const entities: EntityId[] = ["handyman", "maggen", "genesis", "drsolar"];
  const tiers: LeadTier[] = ["Hot", "Warm", "Nurture"];
  for (const entityId of entities) {
    for (const tier of tiers) {
      await sql(
        `insert into sla_cadence (id, entity_id, lead_tier, steps_json, nurture_after_days)
         values ($1,$2,$3,$4::jsonb,$5)`,
        [createId("sla"), entityId, tier, JSON.stringify(DEFAULT_STEPS), 14],
      );
    }
  }
}

export async function listCadence() {
  await seedCadence();
  return sql<Record<string, unknown>>("select id, entity_id, lead_tier, steps_json, nurture_after_days from sla_cadence order by entity_id, lead_tier");
}

export async function ghostedOpportunity(entity: EntityId | "all" = "all") {
  const store = await readStore();
  const silent = store.deals.filter((deal) => {
    if (entity !== "all" && deal.entityId !== entity) return false;
    if (deal.status !== "open") return false;
    return deal.whatsappStatus === "No Response" || deal.whatsappStatus === "Sent" || deal.leadTier === "Nurture";
  });
  return {
    count: silent.length,
    valueMyr: silent.reduce((sum, deal) => sum + (deal.valueMyr || 0), 0),
    deals: silent.map((deal) => ({ id: deal.id, name: deal.customerName, valueMyr: deal.valueMyr, tier: deal.leadTier })),
  };
}

export async function runSlaTick() {
  await seedWhatsApp();
  await seedCadence();
  const conversations = await sql<{
    id: string;
    deal_id: string | null;
    last_inbound_at: string | null;
    last_outbound_at: string | null;
    opted_out: boolean;
  }>("select id, deal_id, last_inbound_at, last_outbound_at, opted_out from wa_conversations");
  let drafted = 0;
  for (const conversation of conversations) {
    if (conversation.opted_out) continue;
    const last = conversation.last_inbound_at || conversation.last_outbound_at;
    if (!last) continue;
    const silentDays = (Date.now() - new Date(last).getTime()) / (24 * 60 * 60 * 1000);
    if (silentDays < 1) continue;
    try {
      await sendConversationMessage({ conversationId: conversation.id, templateName: "followup_day_1" });
      drafted += 1;
    } catch {
      // Window or opt-out rules can skip a conversation without failing the tick.
    }
  }
  return { drafted };
}

export async function createBroadcast(input: {
  name: string;
  templateName: string;
  filters: Record<string, unknown>;
  createdBy: string;
}) {
  const id = createId("bc");
  await sql(
    `insert into wa_broadcasts (id, name, filters_json, template_name, status, created_by, created_at)
     values ($1,$2,$3::jsonb,$4,'draft',$5, now())`,
    [id, input.name, JSON.stringify(input.filters), input.templateName, input.createdBy],
  );
  return listBroadcasts();
}

export async function approveBroadcast(id: string, actor: string) {
  await sql(
    "update wa_broadcasts set status = 'approved', approved_by = $2, approved_at = now() where id = $1 and status = 'draft'",
    [id, actor],
  );
  return listBroadcasts();
}

export async function listBroadcasts() {
  return sql<Record<string, unknown>>(
    "select id, name, filters_json, template_name, status, created_by, approved_by, created_at, approved_at from wa_broadcasts order by created_at desc",
  );
}
