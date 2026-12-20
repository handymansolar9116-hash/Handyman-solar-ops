import { SEGMENT_INTENT } from "./constants";
import { createDeal } from "./operations";
import { routeLead } from "./routing";
import { readStore } from "./store";
import {
  MALAYSIAN_STATES,
  SEGMENTS,
  type Deal,
  type LeadIntent,
  type MalaysianState,
  type Segment,
} from "./types";

export type IntakePayload = {
  contactName?: string;
  company?: string;
  phone?: string;
  email?: string;
  state?: string;
  city?: string;
  segment?: string;
  systemKwp?: number | string;
  monthlyBillMyr?: number | string;
  source?: string;
  notes?: string;
};

const SOURCE_ALIASES: Record<string, string> = {
  website: "Website",
  facebook: "Facebook",
  "facebook ad": "Facebook Ad",
  tiktok: "TikTok",
  "tiktok ad": "TikTok Ad",
  referral: "Referral",
  other: "Other",
  "gmail rfq": "Gmail RFQ",
  "market search": "Market Search",
};

function asNumber(value: number | string | undefined): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function estimateKwp(segment: Segment, systemKwp: number, monthlyBillMyr: number): number {
  if (systemKwp > 0) return systemKwp;
  if (monthlyBillMyr <= 0) return 0;
  const divisor = segment === "Residential" ? 70 : 90;
  return Math.round((monthlyBillMyr / divisor) * 10) / 10;
}

function estimateValue(segment: Segment, systemKwp: number): number {
  if (systemKwp <= 0) return 0;
  const rate =
    segment === "Residential"
      ? 3800
      : segment === "Commercial"
        ? 2600
        : segment === "O&M"
          ? 85
          : segment === "Training Academy"
            ? 0
            : 1800;
  return Math.round(systemKwp * rate);
}

export function normalizeSource(source: string | undefined, fallback: string): string {
  const raw = (source ?? "").trim();
  if (!raw) return fallback;
  return SOURCE_ALIASES[raw.toLowerCase()] ?? raw;
}

export function validateIntake(payload: IntakePayload): string | null {
  if (!payload.contactName?.trim()) return "Contact name is required.";
  if (!payload.phone?.trim() && !payload.email?.trim()) {
    return "Phone/WhatsApp or email is required.";
  }
  if (!payload.state || !MALAYSIAN_STATES.includes(payload.state as MalaysianState)) {
    return "A valid Malaysian state is required.";
  }
  if (!payload.segment || !SEGMENTS.includes(payload.segment as Segment)) {
    return "A valid segment is required.";
  }
  const systemKwp = asNumber(payload.systemKwp);
  const monthlyBillMyr = asNumber(payload.monthlyBillMyr);
  if (systemKwp < 0 || monthlyBillMyr < 0) return "System size and TNB bill must be zero or more.";
  if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
    return "Email is invalid.";
  }
  return null;
}

export async function createIntakeLead(
  payload: IntakePayload,
  fallbackSource: string,
): Promise<Deal> {
  const error = validateIntake(payload);
  if (error) throw new Error(error);

  const segment = payload.segment as Segment;
  const state = payload.state as MalaysianState;
  const monthlyBillMyr = asNumber(payload.monthlyBillMyr);
  const systemKwp = estimateKwp(segment, asNumber(payload.systemKwp), monthlyBillMyr);
  const company = payload.company?.trim() ?? "";
  const contactName = payload.contactName!.trim();
  const intent: LeadIntent = SEGMENT_INTENT[segment];
  const source = normalizeSource(payload.source, fallbackSource);
  const store = await readStore();
  const routed = routeLead(
    {
      customerName: company || contactName,
      segment,
      state,
      intent,
      notes: payload.notes,
      systemKwp,
    },
    store.routingRules,
  );
  const ownerByEntity = {
    maggen: "Aina Rahman",
    handyman: "Hafiz Ismail",
    genesis: "Kumar Selvam",
    drsolar: "Siti Zulaikha",
  } as const;

  return createDeal({
    title: `${company || contactName} · ${segment} enquiry`,
    customerName: company || contactName,
    contactName,
    phone: payload.phone?.trim() ?? "",
    email: payload.email?.trim() ?? "",
    autoRoute: true,
    segment,
    intent,
    state,
    city: payload.city?.trim() || "Site TBC",
    systemKwp,
    valueMyr: estimateValue(segment, systemKwp),
    owner: ownerByEntity[routed.entityId],
    salesRepId: undefined,
    source,
    notes: [
      payload.notes?.trim() ?? "",
      monthlyBillMyr > 0 ? `Monthly TNB bill: RM${monthlyBillMyr}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    fromIntake: true,
    monthlyBillMyr: monthlyBillMyr || null,
    nextFollowUpAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
}
