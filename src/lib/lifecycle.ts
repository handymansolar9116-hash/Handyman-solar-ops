import { estimateQuote } from "./ezsolar-pricing";
import { LEAD_SOURCES, type Deal, type DealStage, type LeadSource, type LeadTier, type SalesRepId } from "./types";
import { LEGACY_STAGES, SALES_REP_ALIASES } from "./constants";

const SOURCE_ALIASES: Record<string, LeadSource> = {
  website: "Website - Inquiry",
  "website - inquiry": "Website - Inquiry",
  "website - ezsolar": "Website - EZSolar",
  ezsolar: "Website - EZSolar",
  facebook: "Meta Ads",
  "facebook ad": "Meta Ads",
  "meta ads": "Meta Ads",
  meta: "Meta Ads",
  tiktok: "TikTok Ads",
  "tiktok ad": "TikTok Ads",
  "tiktok ads": "TikTok Ads",
  google: "Google Ads",
  "google ads": "Google Ads",
  whatsapp: "WhatsApp Direct",
  "whatsapp direct": "WhatsApp Direct",
  referral: "Client Referral",
  "client referral": "Client Referral",
  "physical sales agent": "Physical Sales Agent",
  "walk-in / event": "Walk-in / Event",
  "walk-in": "Walk-in / Event",
  "partner / epcc": "Partner / EPCC",
  "maggen handoff": "Partner / EPCC",
  "installation handover": "Partner / EPCC",
  other: "Other",
  manual: "Other",
  webhook: "Other",
};

export function standardizeSource(source: string | undefined, fallback: LeadSource = "Other"): LeadSource {
  const raw = (source ?? "").trim();
  if (!raw) return fallback;
  if ((LEAD_SOURCES as readonly string[]).includes(raw)) return raw as LeadSource;
  return SOURCE_ALIASES[raw.toLowerCase()] ?? "Other";
}

export function canonicalStage(stage: string | undefined): DealStage {
  if (!stage) return "New Lead";
  return LEGACY_STAGES[stage] ?? (stage as DealStage);
}

export function canonicalSalesRep(id: string | null | undefined): SalesRepId | null {
  if (!id) return null;
  return SALES_REP_ALIASES[id] ?? null;
}

export function scoreLead(deal: Pick<Deal, "monthlyBillMyr" | "propertyType" | "roofType" | "ownershipStatus" | "installTimeline" | "segment" | "systemKwp">): {
  leadScore: number;
  leadTier: LeadTier;
} {
  let score = 20;
  const bill = deal.monthlyBillMyr ?? 0;
  if (bill >= 800) score += 25;
  else if (bill >= 400) score += 18;
  else if (bill >= 200) score += 10;
  if ((deal.systemKwp ?? 0) >= 10) score += 10;
  if (deal.ownershipStatus === "Owned") score += 15;
  if (deal.ownershipStatus === "Rented") score -= 20;
  if (deal.roofType === "Metal" || deal.roofType === "Concrete") score += 10;
  if (deal.propertyType === "Factory" || deal.propertyType === "Commercial") score += 8;
  if (deal.installTimeline === "0-3 months") score += 15;
  else if (deal.installTimeline === "3-6 months") score += 8;
  if (deal.segment === "O&M" || deal.segment === "Training Academy") score += 5;
  score = Math.max(0, Math.min(100, score));
  const leadTier: LeadTier = score >= 75 ? "Hot" : score >= 55 ? "Warm" : score >= 35 ? "Nurture" : "Disqualified";
  return { leadScore: score, leadTier };
}

export function referralCodeFor(dealId: string): string {
  return `HM-REF-${dealId.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase()}`;
}

export function qualificationDocsComplete(deal: Deal): boolean {
  const docs = deal.docsChecklist;
  return Boolean(docs?.icOrSsm && docs.tnbBill && docs.roofPhotos && docs.ownershipProof);
}

export function docsComplete(deal: Deal): boolean {
  return qualificationDocsComplete(deal) && deal.depositStatus === "Paid";
}

export function isT7Due(deal: Deal, now = new Date()): boolean {
  if (!deal.confirmedInstallDate || deal.progressStatus === "Paid") return false;
  const install = new Date(deal.confirmedInstallDate).getTime();
  const diffDays = (install - now.getTime()) / (24 * 60 * 60 * 1000);
  return diffDays >= 0 && diffDays <= 7;
}

export function normalizeDeal(deal: Deal): Deal {
  const stage = canonicalStage(deal.stage);
  const source = standardizeSource(String(deal.source ?? "Other"));
  const originalSource = standardizeSource(String(deal.originalSource ?? deal.source ?? "Other"));
  const salesRepId = canonicalSalesRep(deal.salesRepId ?? undefined) ?? deal.salesRepId ?? null;
  const scored = deal.leadScore == null ? scoreLead(deal) : { leadScore: deal.leadScore, leadTier: deal.leadTier ?? scoreLead(deal).leadTier };
  const wonLike = ["Install Slot", "Material Prep", "T-7 Progress Payment", "Installation", "Completion & Balance", "Handover & O&M", "Review & Referral"].includes(stage);
  const quote = estimateQuote({
    segment: deal.segment,
    systemKwp: deal.systemKwp,
    accountType: deal.tnbAccountType,
    discountPct: deal.discountPct,
  });
  return {
    ...deal,
    stage,
    source,
    originalSource,
    salesRepId,
    assignedEntity: deal.assignedEntity ?? deal.entityId,
    whatsappStatus: deal.whatsappStatus ?? "Not Contacted",
    docsChecklist: deal.docsChecklist ?? { icOrSsm: false, tnbBill: false, roofPhotos: false, ownershipProof: false },
    loaStatus: deal.loaStatus ?? "Not Issued",
    depositAmountMyr: deal.depositAmountMyr ?? Math.round((deal.valueMyr || 0) * 0.1),
    depositStatus: deal.depositStatus ?? "Unbilled",
    engineeringStatus: deal.engineeringStatus ?? "Not Started",
    sedaStatus: deal.sedaStatus ?? "Pending Docs",
    materialPrepStatus: deal.materialPrepStatus ?? null,
    progressAmountMyr: deal.progressAmountMyr ?? Math.round((deal.valueMyr || 0) * 0.5),
    progressStatus: deal.progressStatus ?? "Unbilled",
    balanceAmountMyr: deal.balanceAmountMyr ?? Math.round((deal.valueMyr || 0) * 0.4),
    balanceStatus: deal.balanceStatus ?? "Unbilled",
    reviewRequestStatus: deal.reviewRequestStatus ?? "Not Sent",
    referralCode: deal.referralCode ?? (wonLike ? referralCodeFor(deal.id) : null),
    referralRewardStatus: deal.referralRewardStatus ?? "None",
    isPhysicalSalesAgent: Boolean(deal.isPhysicalSalesAgent),
    leadScore: scored.leadScore,
    leadTier: scored.leadTier,
    listPriceMyr: deal.listPriceMyr ?? quote.listPriceMyr,
    quoteEstimateMyr: deal.quoteEstimateMyr ?? quote.estimateMyr,
    engineeringLoadStudyRequired: deal.engineeringLoadStudyRequired ?? quote.engineeringLoadStudyRequired,
    docsReadyForQuote: deal.docsReadyForQuote ?? qualificationDocsComplete(deal),
  };
}
