import { ENTITIES, GROUP_TARGET_MYR, SALES_REPS } from "./constants";
import { isOverdue } from "./format";
import { computeEntityPerformance, computeKpis, isClosedWon, isOpenPipeline } from "./kpis";
import type {
  CrmStore,
  Deal,
  OfficeRoleId,
  SalesRepId,
} from "./types";

export function assignSalesRep(deal: Pick<Deal, "entityId" | "segment">): SalesRepId {
  if (
    deal.entityId === "genesis" ||
    deal.entityId === "drsolar" ||
    deal.segment === "O&M" ||
    deal.segment === "Training Academy"
  ) {
    return "rep3";
  }
  if (deal.segment === "Commercial" || deal.segment === "Solar Farm" || deal.segment === "EPCC") {
    return "rep2";
  }
  return "rep1";
}

export function withSalesRep(deal: Deal): Deal {
  return {
    ...deal,
    salesRepId: deal.salesRepId ?? assignSalesRep(deal),
  };
}

export type DeskStats = {
  activeDeals: number;
  openPipelineMyr: number;
  wonRevenueMyr: number;
  targetMyr: number;
  pendingItems: number;
  status: "Active" | "Ready";
};

export type OfficeRole = {
  id: OfficeRoleId;
  wing: "executive" | "csuite" | "sales";
  title: string;
  name: string;
  mandate: string;
  pipelineHref: string;
  handoffHref: string;
};

export const OFFICE_ROLES: OfficeRole[] = [
  {
    id: "ceo",
    wing: "executive",
    title: "CEO (Owner)",
    name: "CEO",
    mandate: "Group strategy and final approvals · RM35M/yr group target",
    pipelineHref: "/crm",
    handoffHref: "/automation",
  },
  {
    id: "kai",
    wing: "executive",
    title: "Chief of Staff",
    name: "Kai",
    mandate: "Cross-entity coordination, executive briefings and routines",
    pipelineHref: "/crm",
    handoffHref: "/automation",
  },
  {
    id: "cro",
    wing: "csuite",
    title: "Chief Revenue Officer",
    name: "CRO — Handyman Group",
    mandate: "RM35M/yr pipeline, MagGen Energy sales, lead routing and conversion SLAs",
    pipelineHref: "/crm?entity=maggen",
    handoffHref: "/automation",
  },
  {
    id: "coo",
    wing: "csuite",
    title: "Chief Operating Officer",
    name: "COO — Handyman Group",
    mandate: "Handyman EPCC RM18M, Genesis southern ops RM3M, Dr. Solar O&M and academy RM2M, won-deal handoffs",
    pipelineHref: "/crm?entity=handyman",
    handoffHref: "/automation",
  },
  {
    id: "cfo",
    wing: "csuite",
    title: "Chief Financial Officer",
    name: "CFO — Handyman Group",
    mandate: "Cost vs selling-price guardrails, progress billing, payables, entity P&L vs targets",
    pipelineHref: "/crm",
    handoffHref: "/automation",
  },
  {
    id: "cmo",
    wing: "csuite",
    title: "Chief Marketing Officer",
    name: "CMO — Handyman Group",
    mandate: "Brand across all 4 entities, website and EZSolar funnel, campaigns and lead-source attribution",
    pipelineHref: "/crm?view=sources",
    handoffHref: "/automation",
  },
  {
    id: "cto",
    wing: "csuite",
    title: "Chief Technology & Automation Officer",
    name: "CTO — Handyman Group",
    mandate: "solar-ops CRM, calculator and pricing sync, webhooks, AI automations and security",
    pipelineHref: "/automation",
    handoffHref: "/automation",
  },
  {
    id: "rep1",
    wing: "sales",
    title: "Sales Floor · reports to CRO",
    name: SALES_REPS.rep1.name,
    mandate: SALES_REPS.rep1.focus,
    pipelineHref: "/crm?rep=rep1",
    handoffHref: "/automation",
  },
  {
    id: "rep2",
    wing: "sales",
    title: "Sales Floor · reports to CRO",
    name: SALES_REPS.rep2.name,
    mandate: SALES_REPS.rep2.focus,
    pipelineHref: "/crm?rep=rep2",
    handoffHref: "/automation",
  },
  {
    id: "rep3",
    wing: "sales",
    title: "Sales Floor · reports to CRO",
    name: SALES_REPS.rep3.name,
    mandate: SALES_REPS.rep3.focus,
    pipelineHref: "/crm?rep=rep3",
    handoffHref: "/automation",
  },
];

function dealsForRole(store: CrmStore, roleId: OfficeRoleId): Deal[] {
  const deals = store.deals.map(withSalesRep);
  switch (roleId) {
    case "rep1":
    case "rep2":
    case "rep3":
      return deals.filter((deal) => deal.salesRepId === roleId);
    case "cro":
      return deals;
    case "coo":
      return deals.filter(
        (deal) =>
          deal.entityId === "handyman" ||
          deal.entityId === "genesis" ||
          deal.entityId === "drsolar",
      );
    case "cmo":
      return deals.filter((deal) => Boolean(deal.source));
    case "cto":
      return deals;
    case "kai":
    case "ceo":
    case "cfo":
    default:
      return deals;
  }
}

function targetForRole(roleId: OfficeRoleId): number {
  if (roleId === "rep1") return ENTITIES.maggen.targetMyr;
  if (roleId === "rep2") return ENTITIES.handyman.targetMyr;
  if (roleId === "rep3") return ENTITIES.genesis.targetMyr + ENTITIES.drsolar.targetMyr;
  if (roleId === "coo") {
    return ENTITIES.handyman.targetMyr + ENTITIES.genesis.targetMyr + ENTITIES.drsolar.targetMyr;
  }
  if (roleId === "cro") return GROUP_TARGET_MYR;
  return GROUP_TARGET_MYR;
}

export function deskStats(store: CrmStore, roleId: OfficeRoleId): DeskStats {
  const deals = dealsForRole(store, roleId);
  const open = deals.filter(isOpenPipeline);
  const won = deals.filter(isClosedWon);
  const pendingFollowUps = deals.filter(
    (deal) => deal.status === "open" && isOverdue(deal.nextFollowUpAt),
  ).length;
  const pendingHandoffs = store.handoffs.filter((handoff) => {
    if (handoff.status !== "pending") return false;
    if (roleId === "rep1" || roleId === "rep2" || roleId === "rep3") {
      const source = store.deals.find((deal) => deal.id === handoff.fromDealId);
      return source ? withSalesRep(source).salesRepId === roleId : false;
    }
    return true;
  }).length;
  const pendingItems = pendingFollowUps + pendingHandoffs;
  return {
    activeDeals: open.length,
    openPipelineMyr: open.reduce((sum, deal) => sum + deal.valueMyr, 0),
    wonRevenueMyr: won.reduce((sum, deal) => sum + deal.valueMyr, 0),
    targetMyr: targetForRole(roleId),
    pendingItems,
    status: pendingItems > 0 || open.length > 0 ? "Active" : "Ready",
  };
}

export function roleQueue(store: CrmStore, roleId: OfficeRoleId) {
  const deals = dealsForRole(store, roleId)
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const sources = Object.entries(
    store.deals.reduce<Record<string, { count: number; valueMyr: number }>>((acc, deal) => {
      const key = deal.source || "Unknown";
      acc[key] ??= { count: 0, valueMyr: 0 };
      acc[key].count += 1;
      acc[key].valueMyr += deal.valueMyr;
      return acc;
    }, {}),
  )
    .map(([source, row]) => ({ source, ...row }))
    .sort((a, b) => b.count - a.count);

  return {
    deals: deals.slice(0, 12),
    handoffs: store.handoffs.filter((handoff) => handoff.status === "pending"),
    entities: computeEntityPerformance(store),
    kpis: computeKpis(store, "all"),
    sources,
    intakeCount: store.deals.filter((deal) => deal.fromIntake).length,
    jobs: store.jobs.length,
    omContracts: store.omContracts.length,
    cohorts: store.cohorts.length,
  };
}

export function normalizeStoreDeals(store: CrmStore): boolean {
  let changed = false;
  store.deals = store.deals.map((deal) => {
    if (deal.salesRepId) return deal;
    changed = true;
    return withSalesRep(deal);
  });
  return changed;
}
