export const ENTITY_IDS = ["handyman", "maggen", "genesis", "drsolar"] as const;
export type EntityId = (typeof ENTITY_IDS)[number];
export type EntityFilter = EntityId | "all";

export const DEAL_STAGES = [
  "New Lead",
  "Site Survey",
  "Quotation / RFQ",
  "SEDA / TNB / NEM Approval",
  "Won / Scheduled",
  "Installation",
  "Handover & O&M",
] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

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
] as const;
export type MalaysianState = (typeof MALAYSIAN_STATES)[number];

export type DealStatus = "open" | "won" | "lost";

export const SALES_REP_IDS = ["rep1", "rep2", "rep3"] as const;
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
  source: string;
  nextFollowUpAt: string | null;
  notes: string;
  isSample: boolean;
  parentDealId: string | null;
  countsTowardRevenue: boolean;
  fromIntake?: boolean;
  monthlyBillMyr?: number | null;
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

export type CrmStore = {
  version: 1;
  usingSampleData: boolean;
  deals: Deal[];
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
