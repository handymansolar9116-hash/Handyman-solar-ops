export const ENTITY_IDS = ["handyman", "maggen", "genesis", "drsolar"] as const;
export type EntityId = (typeof ENTITY_IDS)[number];
export type EntityFilter = EntityId | "all";

export const DEAL_STAGES = [
  "New Lead",
  "Qualification",
  "Sales Outreach",
  "Site Survey",
  "Quotation / RFQ",
  "Docs & Deposit",
  "Engineering Review",
  "SEDA / TNB / NEM Approval",
  "Install Slot",
  "Material Prep",
  "T-7 Progress Payment",
  "Installation",
  "Completion & Balance",
  "Handover & O&M",
  "Review & Referral",
] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const LEAD_SOURCES = [
  "Website - EZSolar",
  "Website - Inquiry",
  "Meta Ads",
  "TikTok Ads",
  "Google Ads",
  "WhatsApp Direct",
  "Client Referral",
  "Physical Sales Agent",
  "Walk-in / Event",
  "Partner / EPCC",
  "Other",
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_TIERS = ["Hot", "Warm", "Nurture", "Disqualified"] as const;
export type LeadTier = (typeof LEAD_TIERS)[number];

export const WHATSAPP_STATUSES = ["Not Contacted", "Sent", "Replied", "Booked", "No Response"] as const;
export type WhatsAppStatus = (typeof WHATSAPP_STATUSES)[number];

export const PAYMENT_STATUSES = ["Unbilled", "Invoiced", "Paid"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SEDA_STATUSES = ["Pending Docs", "Submitted", "Approved", "Revision Needed"] as const;
export type SedaStatus = (typeof SEDA_STATUSES)[number];

export const MATERIAL_PREP_STATUSES = ["Pending", "Staging", "Ready"] as const;
export type MaterialPrepStatus = (typeof MATERIAL_PREP_STATUSES)[number];

export const AD_CHANNELS = ["Meta Ads", "TikTok Ads", "Google Ads", "Offline/Referral"] as const;
export type AdChannel = (typeof AD_CHANNELS)[number];

export const SEGMENTS = [
  "Residential",
  "Commercial",
  "Solar Farm",
  "EPCC",
  "O&M",
  "Training Academy",
] as const;
export type Segment = (typeof SEGMENTS)[number];

export const LEAD_INTENTS = [
  "sales",
  "installation",
  "epcc",
  "solar_farm",
  "om",
  "training",
] as const;
export type LeadIntent = (typeof LEAD_INTENTS)[number];

export const MALAYSIAN_STATES = [
  "Johor",
  "Kedah",
  "Kelantan",
  "Melaka",
  "Negeri Sembilan",
  "Pahang",
  "Perak",
  "Perlis",
  "Pulau Pinang",
  "Selangor",
  "Terengganu",
  "Kuala Lumpur",
  "Putrajaya",
  "Sabah",
  "Sarawak",
  "Labuan",
] as const;
export type MalaysianState = (typeof MALAYSIAN_STATES)[number];

export type DealStatus = "open" | "won" | "lost";

export const SALES_REP_IDS = [
  "rep-1-residential",
  "rep-2-commercial",
  "rep-3-southern-drsolar",
] as const;
export type SalesRepId = (typeof SALES_REP_IDS)[number];

export const OFFICE_ROLE_IDS = [
  "ceo",
  "kai",
  "cro",
  "coo",
  "cfo",
  "cmo",
  "cto",
  "rep1",
  "rep2",
  "rep3",
] as const;
export type OfficeRoleId = (typeof OFFICE_ROLE_IDS)[number];

export type Deal = {
  id: string;
  title: string;
  customerName: string;
  contactName: string;
  phone: string;
  email: string;
  entityId: EntityId;
  segment: Segment;
  intent: LeadIntent;
  state: MalaysianState;
  city: string;
  systemKwp: number;
  valueMyr: number;
  stage: DealStage;
  status: DealStatus;
  owner: string;
  salesRepId?: SalesRepId | null;
  source: LeadSource | string;
  originalSource?: LeadSource | string;
  referenceCode?: string | null;
  assignedEntity?: EntityId | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
  gclid?: string | null;
  fbclid?: string | null;
  ttclid?: string | null;
  landingPage?: string | null;
  referrer?: string | null;
  propertyType?: string | null;
  roofType?: string | null;
  ownershipStatus?: string | null;
  installTimeline?: string | null;
  leadScore?: number | null;
  leadTier?: LeadTier | null;
  whatsappStatus?: WhatsAppStatus | null;
  whatsappThreadUrl?: string | null;
  whatsappNotes?: string | null;
  lastContactedAt?: string | null;
  docsChecklist?: {
    icOrSsm: boolean;
    tnbBill: boolean;
    roofPhotos: boolean;
    ownershipProof: boolean;
  };
  loaStatus?: "Not Issued" | "Issued" | "Signed" | null;
  loaSignedAt?: string | null;
  depositInvoiceNo?: string | null;
  depositAmountMyr?: number | null;
  depositStatus?: PaymentStatus | null;
  depositPaidAt?: string | null;
  engineeringStatus?: "Not Started" | "In Review" | "Complete" | null;
  sedaSubmittedAt?: string | null;
  sedaReference?: string | null;
  sedaStatus?: SedaStatus | null;
  confirmedInstallDate?: string | null;
  assignedCrew?: string | null;
  materialPrepStatus?: MaterialPrepStatus | null;
  progressInvoiceNo?: string | null;
  progressAmountMyr?: number | null;
  progressStatus?: PaymentStatus | null;
  progressPaidAt?: string | null;
  completionReportUrl?: string | null;
  completionReportRef?: string | null;
  completionReportedAt?: string | null;
  balanceInvoiceNo?: string | null;
  balanceAmountMyr?: number | null;
  balanceStatus?: PaymentStatus | null;
  balancePaidAt?: string | null;
  reviewRequestStatus?: "Not Sent" | "Sent" | "Received" | null;
  reviewRating?: number | null;
  reviewLink?: string | null;
  referralCode?: string | null;
  referredByCode?: string | null;
  referredByDealId?: string | null;
  referralRewardStatus?: "None" | "Pending" | "Paid" | null;
  referralRewardMyr?: number | null;
  isPhysicalSalesAgent?: boolean;
  agentTier?: "Bronze" | "Silver" | "Gold" | null;
  agentCommissionRate?: number | null;
  agentCommissionTotalMyr?: number | null;
  nextFollowUpAt: string | null;
  notes: string;
  isSample: boolean;
  parentDealId: string | null;
  countsTowardRevenue: boolean;
  fromIntake?: boolean;
  monthlyBillMyr?: number | null;
  monthlyKwh?: number | null;
  tnbAccountType?: "Domestic" | "LV non-domestic" | "MV" | "HV" | null;
  schemeInterest?: string | null;
  discountPct?: number | null;
  listPriceMyr?: number | null;
  quoteEstimateMyr?: number | null;
  engineeringLoadStudyRequired?: boolean;
  docsReadyForQuote?: boolean;
  marginApprovalRequired?: boolean;
  createdAt: string;
  updatedAt: string;
  wonAt: string | null;
};

export type Activity = {
  id: string;
  dealId: string;
  type: "note" | "stage" | "handoff" | "follow_up" | "system";
  message: string;
  createdAt: string;
  actor: string;
};

export type RoutingRule = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  priority: number;
  targetEntityId: EntityId;
  segments: Segment[];
  states: MalaysianState[];
  intents: LeadIntent[];
  keywords: string[];
};

export type RoutingMatch = {
  entityId: EntityId;
  ruleId: string | null;
  ruleName: string;
  reason: string;
};

export type HandoffType = "sales_to_install" | "install_to_om";
export type HandoffStatus = "pending" | "completed" | "cancelled";

export type Handoff = {
  id: string;
  type: HandoffType;
  fromDealId: string;
  toDealId: string | null;
  toJobId: string | null;
  fromEntityId: EntityId;
  toEntityId: EntityId;
  status: HandoffStatus;
  reason: string;
  createdAt: string;
  completedAt: string | null;
};

export type JobMilestoneKey =
  | "siteSurvey"
  | "seda"
  | "tnb"
  | "installation"
  | "commissioning"
  | "handover";

export type InstallationJob = {
  id: string;
  dealId: string;
  projectName: string;
  customerName: string;
  entityId: EntityId;
  state: MalaysianState;
  city: string;
  systemKwp: number;
  valueMyr: number;
  crew: string;
  status: "scheduled" | "in_progress" | "commissioning" | "completed";
  scheduledStart: string;
  milestones: Record<JobMilestoneKey, boolean>;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
};

export type OmContract = {
  id: string;
  customerName: string;
  siteName: string;
  state: MalaysianState;
  city: string;
  systemKwp: number;
  annualValueMyr: number;
  startDate: string;
  renewalDate: string;
  nextVisitDate: string;
  status: "active" | "renewal_due" | "expired";
  sourceDealId: string | null;
  isSample: boolean;
};

export type TrainingCohort = {
  id: string;
  name: string;
  location: string;
  startDate: string;
  endDate: string;
  capacity: number;
  feeMyr: number;
  status: "upcoming" | "in_progress" | "completed";
  isSample: boolean;
};

export type Enrollment = {
  id: string;
  cohortId: string;
  participantName: string;
  phone: string;
  company: string;
  paid: boolean;
  isSample: boolean;
};

export type AutomationSettings = {
  autoCreateHandoffs: boolean;
  autoCompleteHandoffs: boolean;
};

export type AdSpendEntry = {
  id: string;
  date: string;
  entityId: EntityId;
  channel: AdChannel;
  amountMyr: number;
  notes: string;
  isSample: boolean;
};

export type CrmStore = {
  version: 1;
  usingSampleData: boolean;
  deals: Deal[];
  adSpend: AdSpendEntry[];
  activities: Activity[];
  routingRules: RoutingRule[];
  handoffs: Handoff[];
  jobs: InstallationJob[];
  omContracts: OmContract[];
  cohorts: TrainingCohort[];
  enrollments: Enrollment[];
  settings: AutomationSettings;
};

export type DashboardKpis = {
  combinedTargetMyr: number;
  closedWonYtdMyr: number;
  weightedPipelineMyr: number;
  pipelineKwp: number;
  installedKwp: number;
  overdueFollowUps: number;
  pendingHandoffs: number;
  progressPct: number;
};

export type EntityPerformance = {
  entityId: EntityId;
  name: string;
  shortName: string;
  targetMyr: number;
  closedWonYtdMyr: number;
  weightedPipelineMyr: number;
  openDeals: number;
  pipelineKwp: number;
  installedKwp: number;
  progressPct: number;
};

export type AssistantKind = "whatsapp" | "email" | "checklist" | "om_renewal";

export type AssistantResult = {
  kind: AssistantKind;
  title: string;
  body: string;
  source: "rules" | "llm";
};

export type SimulateLeadInput = {
  customerName: string;
  segment: Segment;
  state: MalaysianState;
  intent: LeadIntent;
  notes?: string;
  systemKwp?: number;
  valueMyr?: number;
};
