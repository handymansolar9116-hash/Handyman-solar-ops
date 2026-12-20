import type {
  DealStage,
  EntityId,
  JobMilestoneKey,
  LeadIntent,
  MalaysianState,
  SalesRepId,
  Segment,
} from "./types";

export const GROUP_TARGET_MYR = 35_000_000;

export const ENTITIES: Record<
  EntityId,
  {
    id: EntityId;
    name: string;
    shortName: string;
    legalName: string;
    targetMyr: number;
    mandate: string;
    color: string;
  }
> = {
  handyman: {
    id: "handyman",
    name: "Handyman Group",
    shortName: "Handyman",
    legalName: "Handyman Group Sdn Bhd",
    targetMyr: 18_000_000,
    mandate:
      "Residential, commercial, solar farm, and EPCC installations for solar investors",
    color: "#0c2340",
  },
  maggen: {
    id: "maggen",
    name: "MagGen Energy",
    shortName: "MagGen",
    legalName: "MagGen Energy Sdn Bhd",
    targetMyr: 12_000_000,
    mandate: "B2B and B2C solar sales across Peninsular Malaysia",
    color: "#c4841d",
  },
  genesis: {
    id: "genesis",
    name: "Genesis Solar",
    shortName: "Genesis",
    legalName: "Genesis Solar Energy Sdn Bhd",
    targetMyr: 3_000_000,
    mandate: "Southern Malaysia solar installation — Johor, Melaka, Negeri Sembilan",
    color: "#0f6e6b",
  },
  drsolar: {
    id: "drsolar",
    name: "Dr. Solar",
    shortName: "Dr. Solar",
    legalName: "Dr. Solar",
    targetMyr: 2_000_000,
    mandate: "Peninsular Malaysia solar O&M and training academy",
    color: "#9a3412",
  },
};

export const ENTITY_LIST = Object.values(ENTITIES);

export const SOUTHERN_STATES: MalaysianState[] = [
  "Johor",
  "Melaka",
  "Negeri Sembilan",
];

export const STAGE_PROBABILITY: Record<DealStage, number> = {
  "New Lead": 0.1,
  "Site Survey": 0.25,
  "Quotation / RFQ": 0.4,
  "SEDA / TNB / NEM Approval": 0.7,
  "Won / Scheduled": 1,
  Installation: 1,
  "Handover & O&M": 1,
};

export const CLOSED_WON_STAGES: DealStage[] = [
  "Won / Scheduled",
  "Installation",
  "Handover & O&M",
];

export const OPEN_PIPELINE_STAGES: DealStage[] = [
  "New Lead",
  "Site Survey",
  "Quotation / RFQ",
  "SEDA / TNB / NEM Approval",
];

export const CAPTURE_SOURCES = [
  "Website",
  "Facebook Ad",
  "TikTok Ad",
  "Referral",
  "Other",
] as const;

export const SEGMENT_INTENT: Record<Segment, LeadIntent> = {
  Residential: "sales",
  Commercial: "sales",
  "Solar Farm": "solar_farm",
  EPCC: "epcc",
  "O&M": "om",
  "Training Academy": "training",
};

export const INTENT_LABELS: Record<LeadIntent, string> = {
  sales: "B2B / B2C sales",
  installation: "Installation",
  epcc: "EPCC",
  solar_farm: "Solar farm",
  om: "O&M / servicing",
  training: "Training academy",
};

export const JOB_MILESTONES: { key: JobMilestoneKey; label: string }[] = [
  { key: "siteSurvey", label: "Site survey" },
  { key: "seda", label: "SEDA" },
  { key: "tnb", label: "TNB / NEM" },
  { key: "installation", label: "Installation" },
  { key: "commissioning", label: "Commissioning" },
  { key: "handover", label: "Handover" },
];

export const OWNERS = [
  "Aina Rahman",
  "Farid Hassan",
  "Mei Ling Tan",
  "Hafiz Ismail",
  "Priya Nair",
  "Jason Lim",
  "Siti Zulaikha",
  "Kumar Selvam",
];

export const SALES_REPS: Record<
  SalesRepId,
  { id: SalesRepId; name: string; shortName: string; focus: string }
> = {
  rep1: {
    id: "rep1",
    name: "Sales Rep 1 — Residential Solar (MagGen)",
    shortName: "Sales Rep 1",
    focus: "Homeowner solar, EZSolar calculator leads, TNB Domestic RP4, NEM/SELCO packages",
  },
  rep2: {
    id: "rep2",
    name: "Sales Rep 2 — Commercial & EPCC (B2B)",
    shortName: "Sales Rep 2",
    focus: "C&I rooftops, BIPV, solar farms, investor EPCC, tenders and fabrication",
  },
  rep3: {
    id: "rep3",
    name: "Sales Rep 3 — Southern & Dr. Solar",
    shortName: "Sales Rep 3",
    focus: "Genesis Solar southern installs plus Dr. Solar O&M and academy enrolments",
  },
};

export const CREWS = [
  "Crew Utara A",
  "Crew Central B",
  "Crew Selatan C",
  "Crew EPCC 1",
  "Crew O&M Rapid",
];
