import type { Segment } from "./types";

/** Public EZSolar selling prices only. Never HQ cost, dealer tiers, or margins. */
export const EZSOLAR_PUBLIC_PRICE_PER_KWP: Record<Segment, number> = {
  Residential: 3800,
  Commercial: 3400,
  "Solar Farm": 2900,
  EPCC: 3100,
  "O&M": 0,
  "Training Academy": 0,
};

export const ESTIMATE_DISCLAIMER =
  "Estimate, subject to engineering review and TNB/SEDA/ST approval.";

export function publicSellingPriceMyr(segment: Segment, systemKwp: number): number {
  const rate = EZSOLAR_PUBLIC_PRICE_PER_KWP[segment] ?? 3800;
  return Math.round(Math.max(0, systemKwp) * rate);
}

export function estimateQuote(input: {
  segment: Segment;
  systemKwp: number;
  accountType?: string | null;
  discountPct?: number | null;
}) {
  if (input.accountType === "MV" || input.accountType === "HV") {
    return {
      listPriceMyr: publicSellingPriceMyr(input.segment, input.systemKwp),
      estimateMyr: null as number | null,
      paybackYears: null as number | null,
      engineeringLoadStudyRequired: true,
      label: "Engineering load study required",
      disclaimer: ESTIMATE_DISCLAIMER,
    };
  }
  const listPriceMyr = publicSellingPriceMyr(input.segment, input.systemKwp);
  const discountPct = Math.max(0, input.discountPct ?? 0);
  const estimateMyr = Math.round(listPriceMyr * (1 - discountPct / 100));
  return {
    listPriceMyr,
    estimateMyr,
    paybackYears: estimateMyr > 0 ? Math.round((estimateMyr / Math.max(1, input.systemKwp * 900)) * 10) / 10 : null,
    engineeringLoadStudyRequired: false,
    label: ESTIMATE_DISCLAIMER,
    disclaimer: ESTIMATE_DISCLAIMER,
  };
}
