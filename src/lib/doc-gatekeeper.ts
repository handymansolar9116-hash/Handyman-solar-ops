import { sql } from "./db";
import { estimateQuote } from "./ezsolar-pricing";
import { createId, nowIso } from "./ids";
import { qualificationDocsComplete, scoreLead } from "./lifecycle";
import { queueConversionEvent } from "./capi";
import { readStore, updateStore } from "./store";
import type { Deal, MalaysianState } from "./types";
import { MALAYSIAN_STATES } from "./types";

export type DocType = "tnb_bill" | "ic_or_ssm" | "roof_photo" | "ownership_proof" | "unknown";

export function classifyDocument(caption: string, filename = ""): DocType {
  const hay = `${caption} ${filename}`.toLowerCase();
  if (/(tnb|bill|bil|akaun|electric)/.test(hay)) return "tnb_bill";
  if (/\b(ic|mykad|ssm|nric|identity)\b/.test(hay)) return "ic_or_ssm";
  if (/(ownership|geran|cukai|hak milik|grant title)/.test(hay)) return "ownership_proof";
  if (/\b(roof|bumbung|atap)\b/.test(hay)) return "roof_photo";
  return "unknown";
}

function parseTnbText(text: string) {
  const amount = text.match(/rm\s*([0-9]+(?:\.[0-9]+)?)/i);
  const kwh = text.match(/([0-9]+(?:\.[0-9]+)?)\s*kwh/i);
  const accountType = /mv|medium voltage/i.test(text)
    ? "MV"
    : /lv|non-domestic|commercial/i.test(text)
      ? "LV non-domestic"
      : /domestic|residential|rumah/i.test(text)
        ? "Domestic"
        : null;
  const state = MALAYSIAN_STATES.find((item) => text.toLowerCase().includes(item.toLowerCase())) ?? null;
  return {
    accountType,
    monthlyKwh: kwh ? Number(kwh[1]) : null,
    billAmountMyr: amount ? Number(amount[1]) : null,
    state,
  };
}

async function maybeLlmExtract(text: string) {
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey || !text.trim()) return null;
  const baseUrl = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || "gpt-4o-mini",
      temperature: 0,
      messages: [
        {
          role: "user",
          content: `Extract JSON only with keys accountType (Domestic|LV non-domestic|MV|HV), monthlyKwh, billAmountMyr, state from this Malaysian TNB bill text:\n${text.slice(0, 2000)}`,
        },
      ],
    }),
  });
  if (!response.ok) return null;
  const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = json.choices?.[0]?.message?.content ?? "";
  try {
    return JSON.parse(content.replace(/```json|```/g, "").trim()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function applyDocumentToDeal(dealId: string, docType: DocType, fields?: {
  accountType?: string | null;
  monthlyKwh?: number | null;
  billAmountMyr?: number | null;
  state?: string | null;
}) {
  let updated: Deal | null = null;
  await updateStore((store) => {
    const deal = store.deals.find((item) => item.id === dealId);
    if (!deal) return;
    deal.docsChecklist = deal.docsChecklist ?? { icOrSsm: false, tnbBill: false, roofPhotos: false, ownershipProof: false };
    if (docType === "ic_or_ssm") deal.docsChecklist.icOrSsm = true;
    if (docType === "roof_photo") deal.docsChecklist.roofPhotos = true;
    if (docType === "ownership_proof") {
      deal.docsChecklist.ownershipProof = true;
      deal.ownershipStatus = deal.ownershipStatus ?? "Owned";
    }
    if (docType === "tnb_bill") {
      deal.docsChecklist.tnbBill = true;
      if (fields?.billAmountMyr) deal.monthlyBillMyr = fields.billAmountMyr;
      if (fields?.monthlyKwh) deal.monthlyKwh = fields.monthlyKwh;
      if (fields?.accountType) deal.tnbAccountType = fields.accountType as Deal["tnbAccountType"];
      if (fields?.state && (MALAYSIAN_STATES as readonly string[]).includes(fields.state)) {
        deal.state = fields.state as MalaysianState;
      }
    }
    const scored = scoreLead(deal);
    deal.leadScore = scored.leadScore;
    deal.leadTier = scored.leadTier;
    const quote = estimateQuote({
      segment: deal.segment,
      systemKwp: deal.systemKwp,
      accountType: deal.tnbAccountType,
      discountPct: deal.discountPct,
    });
    deal.listPriceMyr = quote.listPriceMyr;
    deal.quoteEstimateMyr = quote.estimateMyr;
    deal.engineeringLoadStudyRequired = quote.engineeringLoadStudyRequired;
    deal.docsReadyForQuote = qualificationDocsComplete(deal);
    if (deal.docsReadyForQuote) {
      deal.stage = deal.stage === "New Lead" || deal.stage === "Qualification" ? "Sales Outreach" : deal.stage;
      deal.notes = `${deal.notes ? `${deal.notes}\n` : ""}Docs complete — ready to quote.`;
    }
    deal.updatedAt = nowIso();
    updated = deal;
  });
  const saved = updated as Deal | null;
  if (saved && docType === "tnb_bill") {
    await queueConversionEvent(saved, "qualified_lead", saved.monthlyBillMyr ?? saved.valueMyr ?? 0);
  }
  return saved;
}

export async function ingestDocument(input: {
  dealId?: string | null;
  conversationId?: string | null;
  caption: string;
  filename?: string;
  mediaPath?: string | null;
  text?: string;
}) {
  const docType = classifyDocument(input.caption, input.filename);
  const parsed = parseTnbText(`${input.caption} ${input.text ?? ""}`);
  const llm = docType === "tnb_bill" ? await maybeLlmExtract(`${input.caption} ${input.text ?? ""}`) : null;
  const fields = {
    accountType: (llm?.accountType as string) || parsed.accountType,
    monthlyKwh: Number(llm?.monthlyKwh ?? parsed.monthlyKwh) || parsed.monthlyKwh,
    billAmountMyr: Number(llm?.billAmountMyr ?? parsed.billAmountMyr) || parsed.billAmountMyr,
    state: (llm?.state as string) || parsed.state,
  };
  const needsReview = docType === "unknown" || (docType === "tnb_bill" && (!fields.billAmountMyr || !fields.accountType));
  const id = createId("doc");
  await sql(
    `insert into doc_review_queue
      (id, deal_id, conversation_id, media_path, caption, doc_type, status, account_type, monthly_kwh, bill_amount_myr, state, extracted_json, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb, now())`,
    [
      id,
      input.dealId ?? null,
      input.conversationId ?? null,
      input.mediaPath ?? null,
      input.caption,
      docType,
      needsReview ? "pending" : "applied",
      fields.accountType,
      fields.monthlyKwh,
      fields.billAmountMyr,
      fields.state,
      JSON.stringify(fields),
    ],
  );
  if (!needsReview && input.dealId) {
    await applyDocumentToDeal(input.dealId, docType, fields);
  }
  return { id, docType, needsReview, fields };
}

export async function reviewDocument(id: string, fields: {
  docType: DocType;
  accountType?: string | null;
  monthlyKwh?: number | null;
  billAmountMyr?: number | null;
  state?: string | null;
}) {
  const rows = await sql<{ deal_id: string | null }>("select deal_id from doc_review_queue where id = $1", [id]);
  if (!rows[0]) throw new Error("Document review item not found.");
  await sql(
    `update doc_review_queue
     set doc_type = $2, account_type = $3, monthly_kwh = $4, bill_amount_myr = $5, state = $6, status = 'applied', reviewed_at = now()
     where id = $1`,
    [id, fields.docType, fields.accountType ?? null, fields.monthlyKwh ?? null, fields.billAmountMyr ?? null, fields.state ?? null],
  );
  if (rows[0].deal_id && fields.docType !== "unknown") {
    await applyDocumentToDeal(rows[0].deal_id, fields.docType, fields);
  }
  return listDocQueue();
}

export async function listDocQueue() {
  return sql<Record<string, unknown>>(
    `select id, deal_id, conversation_id, media_path, caption, doc_type, status, account_type, monthly_kwh, bill_amount_myr, state, created_at
     from doc_review_queue order by created_at desc limit 40`,
  );
}

export async function missingDocs(dealId: string) {
  const store = await readStore();
  const deal = store.deals.find((item) => item.id === dealId);
  if (!deal) return [];
  const docs = deal.docsChecklist ?? { icOrSsm: false, tnbBill: false, roofPhotos: false, ownershipProof: false };
  return [
    !docs.tnbBill ? "latest TNB bill" : null,
    !docs.icOrSsm ? "IC or SSM" : null,
    !docs.roofPhotos ? "roof photos" : null,
    !docs.ownershipProof ? "ownership proof" : null,
  ].filter(Boolean) as string[];
}

export async function resetDocQueue() {
  await sql("delete from doc_review_queue");
}
