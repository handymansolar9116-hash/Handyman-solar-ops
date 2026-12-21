import { SEGMENT_INTENT } from "./constants";
import { standardizeSource } from "./lifecycle";
import { createDeal } from "./operations";
import { routeLead } from "./routing";
import { readStore } from "./store";
import {
  MALAYSIAN_STATES,
  SEGMENTS,
  type Deal,
  type EntityId,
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
  estimatedKwp?: number | string;
  monthlyBillMyr?: number | string;
  monthlyBillRm?: number | string;
  source?: string;
  notes?: string;
  referenceCode?: string;
  assignedEntity?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  gclid?: string;
  fbclid?: string;
  ttclid?: string;
  landingPage?: string;
  referrer?: string;
  referredByCode?: string;
  propertyType?: string;
  roofType?: string;
  ownershipStatus?: string;
  installTimeline?: string;
};

const SEGMENT_ALIASES: Record<string, Segment> = {
  residential: "Residential",
  commercial: "Commercial",
  industrial: "Commercial",
  solar_farm: "Solar Farm",
  "solar farm": "Solar Farm",
  bipv: "EPCC",
  epcc: "EPCC",
  safety: "O&M",
  om: "O&M",
  "o&m": "O&M",
  training: "Training Academy",
  "training academy": "Training Academy",
};

const STATE_ALIASES: Record<string, MalaysianState> = {
  penang: "Pulau Pinang",
  "pulau pinang": "Pulau Pinang",
  "negeri sembilan": "Negeri Sembilan",
  "kuala lumpur": "Kuala Lumpur",
  sabah: "Sabah",
  sarawak: "Sarawak",
  labuan: "Labuan",
};

function asNumber(value: number | string | undefined): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function normalizeSegment(segment: string | undefined): Segment | null {
  if (!segment) return null;
  if ((SEGMENTS as readonly string[]).includes(segment)) return segment as Segment;
  return SEGMENT_ALIASES[segment.trim().toLowerCase()] ?? null;
}

export function normalizeState(state: string | undefined): MalaysianState | null {
  if (!state) return null;
  if ((MALAYSIAN_STATES as readonly string[]).includes(state)) return state as MalaysianState;
  return STATE_ALIASES[state.trim().toLowerCase()] ?? null;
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
  return standardizeSource(source, standardizeSource(fallback, "Website - Inquiry"));
}

export function validateIntake(payload: IntakePayload): string | null {
  if (!payload.contactName?.trim()) return "Contact name is required.";
  if (!payload.phone?.trim() && !payload.email?.trim()) {
    return "Phone/WhatsApp or email is required.";
  }
  if (!normalizeState(payload.state)) return "A valid Malaysian state is required.";
  if (!normalizeSegment(payload.segment)) return "A valid segment is required.";
  const systemKwp = asNumber(payload.systemKwp ?? payload.estimatedKwp);
  const monthlyBillMyr = asNumber(payload.monthlyBillMyr ?? payload.monthlyBillRm);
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

  const segment = normalizeSegment(payload.segment)!;
  const state = normalizeState(payload.state)!;
  const monthlyBillMyr = asNumber(payload.monthlyBillMyr ?? payload.monthlyBillRm);
  const systemKwp = estimateKwp(segment, asNumber(payload.systemKwp ?? payload.estimatedKwp), monthlyBillMyr);
  const company = payload.company?.trim() ?? "";
  const contactName = payload.contactName!.trim();
  const intent: LeadIntent = SEGMENT_INTENT[segment];
  const source = normalizeSource(payload.source, fallbackSource);
  const store = await readStore();
  const referenceCode = payload.referenceCode?.trim() ?? "";
  if (referenceCode) {
    const existing = store.deals.find((deal) => deal.referenceCode === referenceCode);
    if (existing) return existing;
  }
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
  const assigned = (payload.assignedEntity as EntityId | undefined) ?? routed.entityId;

  const deal = await createDeal({
    title: `${company || contactName} · ${segment} enquiry`,
    customerName: company || contactName,
    contactName,
    phone: payload.phone?.trim() ?? "",
    email: payload.email?.trim() ?? "",
    autoRoute: !payload.assignedEntity,
    entityId: payload.assignedEntity ? assigned : undefined,
    segment,
    intent,
    state,
    city: payload.city?.trim() || "Site TBC",
    systemKwp,
    valueMyr: estimateValue(segment, systemKwp),
    owner: ownerByEntity[assigned] ?? ownerByEntity[routed.entityId],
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

  const { updateDeal } = await import("./operations");
  return updateDeal(deal.id, {
    referenceCode: payload.referenceCode ?? null,
    assignedEntity: assigned,
    utmSource: payload.utm_source ?? null,
    utmMedium: payload.utm_medium ?? null,
    utmCampaign: payload.utm_campaign ?? null,
    utmContent: payload.utm_content ?? null,
    utmTerm: payload.utm_term ?? null,
    gclid: payload.gclid ?? null,
    fbclid: payload.fbclid ?? null,
    ttclid: payload.ttclid ?? null,
    landingPage: payload.landingPage ?? null,
    referrer: payload.referrer ?? null,
    referredByCode: payload.referredByCode ?? null,
    propertyType: payload.propertyType ?? null,
    roofType: payload.roofType ?? null,
    ownershipStatus: payload.ownershipStatus ?? null,
    installTimeline: payload.installTimeline ?? null,
    stage: "Qualification",
  });
}
