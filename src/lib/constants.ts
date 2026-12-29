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
  "New Lead": 0.08,
  Qualification: 0.12,
  "Sales Outreach": 0.18,
  "Site Survey": 0.25,
  "Quotation / RFQ": 0.4,
  "Docs & Deposit": 0.55,
  "Engineering Review": 0.62,
  "SEDA / TNB / NEM Approval": 0.7,
  "Install Slot": 1,
  "Material Prep": 1,
  "T-7 Progress Payment": 1,
  Installation: 1,
  "Completion & Balance": 1,
  "Handover & O&M": 1,
  "Review & Referral": 1,
};

export const CLOSED_WON_STAGES: DealStage[] = [
  "Install Slot",
  "Material Prep",
  "T-7 Progress Payment",
  "Installation",
  "Completion & Balance",
  "Handover & O&M",
  "Review & Referral",
];

export const OPEN_PIPELINE_STAGES: DealStage[] = [
  "New Lead",
  "Qualification",
  "Sales Outreach",
  "Site Survey",
  "Quotation / RFQ",
  "Docs & Deposit",
  "Engineering Review",
  "SEDA / TNB / NEM Approval",
];

export const CAPTURE_SOURCES = [
  "Website - Inquiry",
  "Website - EZSolar",
  "Meta Ads",
  "TikTok Ads",
  "Google Ads",
  "WhatsApp Direct",
  "Client Referral",
  "Other",
] as const;

export const LEGACY_STAGES: Record<string, DealStage> = {
  "Won / Scheduled": "Install Slot",
};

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
  "rep-1-residential": {
    id: "rep-1-residential",
    name: "Sales Rep 1 — Residential Solar (MagGen)",
    shortName: "Sales Rep 1",
    focus: "Homeowner solar, EZSolar calculator leads, TNB Domestic RP4, NEM/SELCO packages",
  },
  "rep-2-commercial": {
    id: "rep-2-commercial",
    name: "Sales Rep 2 — Commercial & EPCC (B2B)",
    shortName: "Sales Rep 2",
    focus: "C&I rooftops, BIPV, solar farms, investor EPCC, tenders and fabrication",
  },
  "rep-3-southern-drsolar": {
    id: "rep-3-southern-drsolar",
    name: "Sales Rep 3 — Southern & Dr. Solar",
    shortName: "Sales Rep 3",
    focus: "Genesis Solar southern installs plus Dr. Solar O&M and academy enrolments",
  },
};

export const SALES_REP_ALIASES: Record<string, SalesRepId> = {
  rep1: "rep-1-residential",
  rep2: "rep-2-commercial",
  rep3: "rep-3-southern-drsolar",
  "rep-1-residential": "rep-1-residential",
  "rep-2-commercial": "rep-2-commercial",
  "rep-3-southern-drsolar": "rep-3-southern-drsolar",
};

export const CREWS = [
  "Crew Utara A",
  "Crew Central B",
  "Crew Selatan C",
  "Crew EPCC 1",
  "Crew O&M Rapid",
];
