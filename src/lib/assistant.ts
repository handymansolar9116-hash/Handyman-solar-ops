import { ENTITIES } from "./constants";
import { formatKwp, formatMyr } from "./format";
import type { AssistantKind, AssistantResult, Deal } from "./types";

function greeting(deal: Deal): string {
  return deal.contactName.split(" ")[0] || deal.customerName;
}

function ruleBased(deal: Deal, kind: AssistantKind): AssistantResult {
  const entity = ENTITIES[deal.entityId];
  const size = formatKwp(deal.systemKwp);
  const value = formatMyr(deal.valueMyr);
  const first = greeting(deal);

  if (kind === "whatsapp") {
    const bodyByStage: Partial<Record<Deal["stage"], string>> = {
      "New Lead": `Salam ${first}, this is ${deal.owner} from ${entity.name}. Thank you for enquiring about a ${size} ${deal.segment.toLowerCase()} solar system in ${deal.city}, ${deal.state}. Indicative investment is ${value}. May I book a site survey this week?`,
      "Site Survey": `Hi ${first}, ${deal.owner} from ${entity.name} here. We have completed / scheduled the site survey for your ${size} system in ${deal.city}. I will send the quotation shortly. Any shading, roof, or TNB meter constraints we should capture?`,
      "Quotation / RFQ": `Hi ${first}, following up on the ${value} quotation for your ${size} system. Happy to walk through panel brand, inverter, workmanship warranty, and SEDA/NEM timeline. Shall we lock a review call tomorrow?`,
      "SEDA / TNB / NEM Approval": `Hi ${first}, your ${size} project is now in SEDA / TNB / NEM approval. ${entity.name} is tracking the submission. I will update you as soon as the authority feedback arrives.`,
      "Install Slot": `Hi ${first}, thank you for confirming the ${value} project. Installation is being scheduled for ${deal.city}. Please share preferred access dates and site PIC contact.`,
      Installation: `Hi ${first}, installation of your ${size} system in ${deal.city} is underway with ${entity.name}. We will share daily progress and the commissioning window.`,
      "Handover & O&M": `Hi ${first}, congratulations on handover of your ${size} system. Dr. Solar can activate preventive maintenance so generation stays on target. Shall I send the O&M proposal?`,
    };
    return {
      kind,
      title: "WhatsApp follow-up",
      body: bodyByStage[deal.stage] ?? `Hi ${first}, ${deal.owner} from ${entity.name} is following up on your ${size} ${deal.segment.toLowerCase()} project in ${deal.city}. Current stage: ${deal.stage}.`,
      source: "rules",
    };
  }

  if (kind === "email") {
    const body = [
      `Subject: ${deal.title} — ${deal.stage} update from ${entity.name}`,
      "",
      `Dear ${deal.contactName},`,
      "",
      `Thank you for working with ${entity.legalName} on ${deal.title}.`,
      "",
      `Project snapshot`,
      `- Customer: ${deal.customerName}`,
      `- Site: ${deal.city}, ${deal.state}`,
      `- Segment: ${deal.segment}`,
      `- System size: ${size}`,
      `- Commercial value: ${value}`,
      `- Current stage: ${deal.stage}`,
      "",
      stageEmailParagraph(deal),
      "",
      `Please reply to this email or WhatsApp ${deal.phone} if you would like us to proceed with the next step.`,
      "",
      `Best regards,`,
      `${deal.owner}`,
      `${entity.legalName}`,
      `Handyman Group of Companies`,
    ].join("\n");
    return { kind, title: "Email follow-up", body, source: "rules" };
  }

  if (kind === "checklist") {
    const body = [
      `Quotation / RFQ checklist — ${deal.title}`,
      `Entity: ${entity.legalName}`,
      `Site: ${deal.city}, ${deal.state} · ${size} · ${value}`,
      "",
      "1. Confirm customer legal name, SSM (if B2B), and billing address.",
      "2. Capture TNB account number, meter phase, and latest 12-month consumption.",
      "3. Complete site survey: roof type, orientation, shading, structure, cable route.",
      "4. Size DC/AC ratio, inverter, and protection to Malaysian grid code.",
      "5. Confirm NEM / SELCO / C&I pathway and SEDA submission owner.",
      "6. Price modules, inverter, BOS, labour, CIDB, insurance, and logistics in RM.",
      "7. State workmanship warranty, product warranty, and performance assumptions.",
      "8. Include payment milestones: booking, delivery, installation, commissioning.",
      deal.segment === "EPCC" || deal.segment === "Solar Farm"
        ? "9. Attach EPCC programme, land/lease notes, interconnection study, and investor returns."
        : "9. Attach layout drawing, generation estimate, and savings illustration.",
      deal.entityId === "genesis"
        ? "10. Confirm southern logistics for Johor / Melaka / Negeri Sembilan crew mobilisation."
        : "10. Confirm crew availability and authority submission timeline.",
    ].join("\n");
    return { kind, title: "Quotation / RFQ checklist", body, source: "rules" };
  }

  const renewal = [
    `O&M renewal reminder — ${deal.customerName}`,
    "",
    `Salam ${first},`,
    "",
    `Dr. Solar looks after operations and maintenance for solar assets across Peninsular Malaysia. Your ${size} system in ${deal.city}, ${deal.state} is at ${deal.stage}.`,
    "",
    `Recommended O&M cover:`,
    `- Quarterly visual inspection and inverter health check`,
    `- Module cleaning suited to local soiling`,
    `- Generation vs. forecast report`,
    `- Priority breakdown response`,
    `- Annual thermography for commercial / EPCC sites`,
    "",
    `Indicative annual O&M for this system: ${formatMyr(Math.max(1800, Math.round(deal.systemKwp * 85)))}.`,
    `Reply to renew or schedule the next preventive visit.`,
    "",
    `Dr. Solar · Handyman Group`,
  ].join("\n");
  return { kind, title: "O&M renewal reminder", body: renewal, source: "rules" };
}

function stageEmailParagraph(deal: Deal): string {
  switch (deal.stage) {
    case "New Lead":
      return "We would like to arrange a site survey and confirm your consumption profile so the proposal is accurate.";
    case "Site Survey":
      return "The survey findings will feed a firm quotation covering equipment, authority submissions, and installation programme.";
    case "Quotation / RFQ":
      return "Please review the commercial offer. We can refine equipment options or payment milestones before SEDA / TNB submission.";
    case "SEDA / TNB / NEM Approval":
      return "Authority approval is in progress. Installation will be scheduled as soon as the relevant consent is received.";
    case "Install Slot":
      return "Thank you for the award. Our installation partner will confirm mobilisation dates and site requirements.";
    case "Installation":
      return "Works are in progress. We will notify you ahead of testing, TNB inspection, and commissioning.";
    case "Handover & O&M":
      return "The system has been handed over. Dr. Solar can maintain generation performance under an annual O&M contract.";
    default:
      return `Your project is currently at ${deal.stage}. We will update you on the next milestone.`;
  }
}

function redactPii(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted email]")
    .replace(/(\+?6?0\d[\d\s-]{7,}\d)/g, "[redacted phone]")
    .replace(/\b\d{1,4}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}\s+(?:jalan|lorong|persiaran|street|road|taman)\b/gi, "[redacted address]");
}

function redactedDealContext(deal: Deal) {
  return {
    entityId: deal.entityId,
    segment: deal.segment,
    intent: deal.intent,
    state: deal.state,
    stage: deal.stage,
    systemKwp: deal.systemKwp,
    valueMyr: deal.valueMyr,
  };
}

async function llmGenerate(
  deal: Deal,
  kind: AssistantKind,
  allowExternalAi: boolean,
): Promise<string | null> {
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  if (!allowExternalAi || !apiKey) return null;

  const baseUrl = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL || "gpt-4o-mini";
  const fallback = ruleBased(deal, kind);

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        {
          role: "system",
          content:
            "You write concise Malaysian solar CRM follow-ups. Use RM for currency, kWp for system size, and keep a professional WhatsApp or email tone. Return only the ready-to-copy message. Do not invent customer names, phone numbers, or emails.",
        },
        {
          role: "user",
          content: `Kind: ${kind}\nRedacted deal context: ${JSON.stringify(redactedDealContext(deal))}\nDraft to improve:\n${redactPii(fallback.body)}`,
        },
      ],
    }),
  });

  if (!response.ok) return null;
  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return json.choices?.[0]?.message?.content?.trim() || null;
}

export async function generateAssistant(
  deal: Deal,
  kind: AssistantKind,
  allowExternalAi = false,
): Promise<AssistantResult> {
  const local = ruleBased(deal, kind);
  try {
    const llm = await llmGenerate(deal, kind, allowExternalAi);
    if (llm) {
      return { ...local, body: llm, source: "llm" };
    }
  } catch {
    // Fall back to deterministic generation when the optional LLM is unavailable.
  }
  return local;
}

export const ASSISTANT_KINDS: { kind: AssistantKind; label: string }[] = [
  { kind: "whatsapp", label: "WhatsApp" },
  { kind: "email", label: "Email" },
  { kind: "checklist", label: "RFQ checklist" },
  { kind: "om_renewal", label: "O&M reminder" },
];
