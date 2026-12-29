import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import { missingDocs, ingestDocument } from "./doc-gatekeeper";
import { estimateQuote, ESTIMATE_DISCLAIMER } from "./ezsolar-pricing";
import { createId, nowIso } from "./ids";
import { recordExternalCall, whatsappLiveConfigured } from "./phase1-runtime";
import { createDeal } from "./operations";
import { readStore, updateStore } from "./store";
import { ENTITIES } from "./constants";
import type { Deal, EntityId } from "./types";

const STOP_WORDS = ["stop", "unsubscribe", "berhenti", "batal"];

export type ConversationRow = {
  id: string;
  deal_id: string | null;
  phone: string;
  entity_id: EntityId;
  sales_rep_id: string | null;
  status: string;
  last_inbound_at: string | null;
  last_outbound_at: string | null;
  opted_in: boolean;
  opted_out: boolean;
  customer_name: string | null;
  discount_request?: boolean;
  flag_reason?: string | null;
  routed_to_sales_rep?: boolean;
  routed_to_management?: boolean;
};

const DISCOUNT_FLAG = "Discount request — human approval required";

export function isDiscountRequest(text: string) {
  return /\b(discount|diskaun|promo|promotion|group[- ]?buy|price match|better price|cheaper|kurang harga|tawar|negotiat)/i.test(text);
}

function normalizePhone(phone: string) {
  return phone.replace(/[^\d+]/g, "");
}

export async function seedWhatsApp() {
  const templates = await sql<{ count: number }>("select count(*)::int as count from wa_templates");
  if (Number(templates[0]?.count ?? 0) === 0) {
    const rows = [
      ["tpl_followup_d1", "followup_day_1", "en", "utility", "Hi {{1}}, just checking if you still want a solar estimate. Reply STOP to opt out."],
      ["tpl_followup_d3", "followup_day_3", "ms", "utility", "Salam {{1}}, kami masih boleh sediakan anggaran solar. Balas STOP untuk berhenti."],
      ["tpl_docs_request", "docs_request", "en", "utility", "Please send your TNB bill, IC/SSM, roof photos, and ownership proof so we can prepare a quote."],
      ["tpl_site_survey", "site_survey_booked", "en", "utility", "Your site survey is booked. We will confirm the time shortly."],
      ["tpl_seda", "seda_approved", "en", "utility", "SEDA approval is in. We will share the next installation step."],
      ["tpl_install", "install_date_confirmed", "en", "utility", "Your installation date is confirmed."],
      ["tpl_tc", "testing_commissioning", "en", "utility", "Testing and commissioning is scheduled."],
      ["tpl_handover", "handover", "en", "utility", "Your solar system handover is complete."],
    ];
    for (const row of rows) {
      await sql(
        `insert into wa_templates (id, name, language, category, body, approved)
         values ($1,$2,$3,$4,$5,true) on conflict (id) do nothing`,
        row,
      );
    }
  }
}

export function verifyWhatsAppSignature(rawBody: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim() ?? "";
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const presented = header.slice("sha256=".length);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(presented, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function withinServiceWindow(lastInboundAt: string | null) {
  if (!lastInboundAt) return false;
  return Date.now() - new Date(lastInboundAt).getTime() <= 24 * 60 * 60 * 1000;
}

async function findOrCreateConversation(phone: string, name: string, deal?: Deal | null) {
  const normalized = normalizePhone(phone);
  const existing = await sql<ConversationRow>("select * from wa_conversations where phone = $1 limit 1", [normalized]);
  if (existing[0]) return existing[0];
  const id = createId("wa");
  await sql(
    `insert into wa_conversations
      (id, deal_id, phone, entity_id, sales_rep_id, status, customer_name, opted_in, opted_out, created_at, updated_at)
     values ($1,$2,$3,$4,$5,'open',$6,true,false,now(),now())`,
    [id, deal?.id ?? null, normalized, deal?.entityId ?? "maggen", deal?.salesRepId ?? "rep-1-residential", name],
  );
  const created = await sql<ConversationRow>("select * from wa_conversations where id = $1", [id]);
  return created[0];
}

async function addMessage(conversationId: string, direction: "inbound" | "outbound", type: string, body: string, mediaPath?: string | null, templateName?: string | null) {
  const id = createId("wam");
  await sql(
    `insert into wa_messages (id, conversation_id, direction, message_type, body, media_path, template_name, created_at)
     values ($1,$2,$3,$4,$5,$6,$7, now())`,
    [id, conversationId, direction, type, body, mediaPath ?? null, templateName ?? null],
  );
  if (direction === "inbound") {
    await sql("update wa_conversations set last_inbound_at = now(), updated_at = now() where id = $1", [conversationId]);
  } else {
    await sql("update wa_conversations set last_outbound_at = now(), updated_at = now() where id = $1", [conversationId]);
  }
  return id;
}

async function sendLive(phone: string, payload: Record<string, unknown>) {
  await recordExternalCall();
  const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: phone, ...payload }),
  });
  if (!response.ok) throw new Error(`WhatsApp send failed (${response.status})`);
}

export async function sendConversationMessage(input: {
  conversationId: string;
  body?: string;
  templateName?: string;
  language?: string;
}) {
  const rows = await sql<ConversationRow>("select * from wa_conversations where id = $1", [input.conversationId]);
  const conversation = rows[0];
  if (!conversation) throw new Error("Conversation not found.");
  if (conversation.opted_out) throw new Error("Customer opted out. Messages are blocked.");
  const inWindow = withinServiceWindow(conversation.last_inbound_at);
  if (!inWindow && !input.templateName) {
    throw new Error("Outside the 24-hour window only approved templates can be sent.");
  }
  if (input.templateName) {
    const templates = await sql<{ name: string; approved: boolean; body: string }>(
      "select name, approved, body from wa_templates where name = $1 limit 1",
      [input.templateName],
    );
    if (!templates[0]?.approved) throw new Error("Template is not approved.");
    const body = input.body || templates[0].body;
    await addMessage(conversation.id, "outbound", "template", body, null, input.templateName);
    if (whatsappLiveConfigured()) {
      await sendLive(conversation.phone, {
        type: "template",
        template: { name: input.templateName, language: { code: input.language || "en" } },
      });
    }
    return { mode: whatsappLiveConfigured() ? "live" : "sandbox", body };
  }
  const body = input.body?.trim() ?? "";
  if (!body) throw new Error("Message body is required.");
  await addMessage(conversation.id, "outbound", "text", body);
  if (whatsappLiveConfigured()) {
    await sendLive(conversation.phone, { type: "text", text: { body } });
  }
  return { mode: whatsappLiveConfigured() ? "live" : "sandbox", body };
}

async function flagDiscountRequest(conversation: ConversationRow, deal: Deal | null) {
  const salesRepId = conversation.sales_rep_id || deal?.salesRepId || "rep-1-residential";
  await sql(
    `update wa_conversations
     set discount_request = true,
         flag_reason = $2,
         status = 'discount_review',
         sales_rep_id = $3,
         routed_to_sales_rep = true,
         routed_to_management = true,
         updated_at = now()
     where id = $1`,
    [conversation.id, DISCOUNT_FLAG, salesRepId],
  );
  if (deal) {
    await updateStore((store) => {
      const current = store.deals.find((item) => item.id === deal.id);
      if (!current) return;
      current.salesRepId = (current.salesRepId ?? salesRepId) as Deal["salesRepId"];
      current.notes = `${current.notes ? `${current.notes}\n` : ""}${DISCOUNT_FLAG}. Routed to ${salesRepId} and management.`;
      store.activities.unshift({
        id: createId("act"),
        dealId: current.id,
        type: "follow_up",
        message: `${DISCOUNT_FLAG}. Routed to assigned sales rep and management.`,
        createdAt: nowIso(),
        actor: "WhatsApp AI",
      });
    });
  }
}

async function aiReply(conversation: ConversationRow, inbound: string, deal: Deal | null) {
  if (STOP_WORDS.includes(inbound.trim().toLowerCase())) {
    await sql("update wa_conversations set opted_out = true, opted_in = false, status = 'opted_out', updated_at = now() where id = $1", [
      conversation.id,
    ]);
    await addMessage(conversation.id, "outbound", "text", "You have been opted out. We will not send further WhatsApp messages.");
    return;
  }
  if (isDiscountRequest(inbound)) {
    await flagDiscountRequest(conversation, deal);
    await addMessage(
      conversation.id,
      "outbound",
      "text",
      "Thank you. A consultant will follow up on pricing. I can only share the public EZSolar selling price, and any discount needs human approval.",
    );
    return;
  }
  const missing = deal ? await missingDocs(deal.id) : ["latest TNB bill", "IC or SSM", "roof photos", "ownership proof"];
  const brand = ENTITIES[deal?.entityId ?? conversation.entity_id]?.name ?? "Handyman Group";
  let body = `Salam${conversation.customer_name ? ` ${conversation.customer_name.split(" ")[0]}` : ""}, thank you for contacting ${brand}.`;
  if (missing.length) {
    body += ` Please send: ${missing.join(", ")}.`;
  } else if (deal) {
    const quote = estimateQuote({
      segment: deal.segment,
      systemKwp: deal.systemKwp,
      accountType: deal.tnbAccountType,
      discountPct: 0,
    });
    body += quote.engineeringLoadStudyRequired
      ? " Engineering load study required before a payback figure."
      : ` Public EZSolar selling price is RM ${quote.listPriceMyr.toLocaleString("en-MY")}. ${ESTIMATE_DISCLAIMER}`;
    body += " Docs complete — ready to quote.";
  }
  await addMessage(conversation.id, "outbound", "text", body);
}

export async function receiveInbound(input: {
  phone: string;
  name?: string;
  text?: string;
  type?: "text" | "image" | "document";
  mediaPath?: string | null;
  filename?: string;
  entityId?: EntityId;
  segment?: Deal["segment"];
}) {
  await seedWhatsApp();
  const store = await readStore();
  const phone = normalizePhone(input.phone);
  let deal =
    store.deals.find((item) => normalizePhone(item.phone) === phone) ??
    store.deals.find((item) => item.phone.replace(/\D/g, "").endsWith(phone.replace(/\D/g, "").slice(-8))) ??
    null;
  if (!deal) {
    deal = await createDeal({
      title: `${input.name || "WhatsApp"} solar enquiry`,
      customerName: input.name || "WhatsApp lead",
      contactName: input.name || "WhatsApp lead",
      phone,
      email: "",
      autoRoute: false,
      entityId: input.entityId ?? "maggen",
      segment: input.segment ?? "Residential",
      intent: "sales",
      state: "Selangor",
      city: "Shah Alam",
      systemKwp: 5,
      valueMyr: 19000,
      owner: "WhatsApp AI",
      source: "WhatsApp Direct",
      notes: "Created from WhatsApp intake.",
    });
  }
  const conversation = await findOrCreateConversation(phone, input.name || deal?.contactName || "WhatsApp lead", deal);
  if (deal && !conversation.deal_id) {
    await sql("update wa_conversations set deal_id = $2, entity_id = $3, sales_rep_id = $4 where id = $1", [
      conversation.id,
      deal.id,
      deal.entityId,
      deal.salesRepId ?? null,
    ]);
  }
  const type = input.type ?? "text";
  const text = input.text ?? "";
  await addMessage(conversation.id, "inbound", type, text, input.mediaPath);
  if (deal) {
    await updateStore((storeState) => {
      const current = storeState.deals.find((item) => item.id === deal.id);
      if (!current) return;
      current.whatsappStatus = "Replied";
      current.lastContactedAt = nowIso();
    });
  }
  if (type === "image" || type === "document") {
    await ingestDocument({
      dealId: deal?.id ?? conversation.deal_id,
      conversationId: conversation.id,
      caption: text,
      filename: input.filename,
      mediaPath: input.mediaPath,
      text,
    });
  }
  const fresh = (await sql<ConversationRow>("select * from wa_conversations where id = $1", [conversation.id]))[0];
  const latestDeal = deal ? (await readStore()).deals.find((item) => item.id === deal.id) ?? deal : null;
  if (!fresh.opted_out) await aiReply(fresh, text, latestDeal);
  return getConversation(conversation.id);
}

export async function handleWhatsAppWebhook(payload: Record<string, unknown>) {
  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  for (const entry of entries as Array<Record<string, unknown>>) {
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const change of changes as Array<Record<string, unknown>>) {
      const value = (change.value ?? {}) as Record<string, unknown>;
      const contacts = Array.isArray(value.contacts) ? (value.contacts as Array<Record<string, unknown>>) : [];
      const messages = Array.isArray(value.messages) ? (value.messages as Array<Record<string, unknown>>) : [];
      for (const message of messages) {
        const type = String(message.type ?? "text") as "text" | "image" | "document";
        const text =
          type === "text"
            ? String((message.text as { body?: string } | undefined)?.body ?? "")
            : String((message[type] as { caption?: string } | undefined)?.caption ?? type);
        await receiveInbound({
          phone: String(message.from ?? ""),
          name: String((contacts[0]?.profile as { name?: string } | undefined)?.name ?? ""),
          text,
          type: type === "image" || type === "document" ? type : "text",
          mediaPath: String((message[type] as { id?: string } | undefined)?.id ?? "") || null,
        });
      }
    }
  }
}

export async function listConversations(filter?: { salesRepId?: string | null; management?: boolean; entityId?: EntityId | "all" }) {
  await seedWhatsApp();
  const rows = await sql<ConversationRow>("select * from wa_conversations order by updated_at desc");
  const scoped = filter?.management ? rows : rows.filter((row) => row.sales_rep_id && row.sales_rep_id === filter?.salesRepId);
  if (!filter?.entityId || filter.entityId === "all") return scoped;
  return scoped.filter((row) => row.entity_id === filter.entityId);
}

export async function getConversation(id: string) {
  const conversations = await sql<ConversationRow>("select * from wa_conversations where id = $1", [id]);
  const messages = await sql<Record<string, unknown>>(
    "select id, direction, message_type, body, media_path, template_name, created_at from wa_messages where conversation_id = $1 order by created_at",
    [id],
  );
  return { conversation: conversations[0] ?? null, messages };
}

export async function listTemplates() {
  await seedWhatsApp();
  return sql<Record<string, unknown>>("select id, name, language, category, body, approved from wa_templates order by name");
}

export async function resetWhatsApp() {
  await sql("delete from wa_messages");
  await sql("delete from wa_conversations");
  await sql("delete from wa_broadcasts");
}
