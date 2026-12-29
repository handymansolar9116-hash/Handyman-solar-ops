import {
  CLOSED_WON_STAGES,
  ENTITIES,
  ENTITY_LIST,
  GROUP_TARGET_MYR,
  OPEN_PIPELINE_STAGES,
  STAGE_PROBABILITY,
} from "./constants";
import { pct } from "./format";
import type {
  CrmStore,
  DashboardKpis,
  Deal,
  EntityFilter,
  EntityPerformance,
} from "./types";

export function countsTowardRevenue(deal: Deal): boolean {
  return deal.countsTowardRevenue !== false;
}

export function isClosedWon(deal: Deal): boolean {
  return countsTowardRevenue(deal) && deal.status !== "lost" && CLOSED_WON_STAGES.includes(deal.stage);
}

export function isOpenPipeline(deal: Deal): boolean {
  return countsTowardRevenue(deal) && deal.status === "open" && OPEN_PIPELINE_STAGES.includes(deal.stage);
}

export function filterDeals(deals: Deal[], entity: EntityFilter): Deal[] {
  if (entity === "all") return deals;
  return deals.filter((deal) => deal.entityId === entity);
}

export function weightedValue(deal: Deal): number {
  if (deal.status === "lost") return 0;
  if (isClosedWon(deal)) return deal.valueMyr;
  return deal.valueMyr * STAGE_PROBABILITY[deal.stage];
}

export function computeKpis(store: CrmStore, entity: EntityFilter = "all"): DashboardKpis {
  const deals = filterDeals(store.deals, entity);
  const now = new Date();
  const year = now.getFullYear();
  const closedWonYtdMyr = deals
    .filter((deal) => isClosedWon(deal) && deal.wonAt && new Date(deal.wonAt).getFullYear() === year)
    .reduce((sum, deal) => sum + deal.valueMyr, 0);
  const weightedPipelineMyr = deals
    .filter(isOpenPipeline)
    .reduce((sum, deal) => sum + weightedValue(deal), 0);
  const pipelineKwp = deals.filter(isOpenPipeline).reduce((sum, deal) => sum + deal.systemKwp, 0);
  const installedKwp = deals
    .filter((deal) => deal.stage === "Installation" || deal.stage === "Completion & Balance" || deal.stage === "Handover & O&M" || deal.stage === "Review & Referral")
    .reduce((sum, deal) => sum + deal.systemKwp, 0);
  const overdueFollowUps = deals.filter(
    (deal) =>
      deal.status === "open" &&
      deal.nextFollowUpAt &&
      new Date(deal.nextFollowUpAt).getTime() < now.getTime() &&
      deal.stage !== "Handover & O&M",
  ).length;
  const pendingHandoffs = store.handoffs.filter((handoff) => {
    if (handoff.status !== "pending") return false;
    if (entity === "all") return true;
    return handoff.fromEntityId === entity || handoff.toEntityId === entity;
  }).length;
  const combinedTargetMyr =
    entity === "all" ? GROUP_TARGET_MYR : ENTITIES[entity].targetMyr;

  return {
    combinedTargetMyr,
    closedWonYtdMyr,
    weightedPipelineMyr,
    pipelineKwp,
    installedKwp,
    overdueFollowUps,
    pendingHandoffs,
    progressPct: pct(closedWonYtdMyr, combinedTargetMyr),
  };
}

export function computeEntityPerformance(store: CrmStore): EntityPerformance[] {
  return ENTITY_LIST.map((entity) => {
    const kpis = computeKpis(store, entity.id);
    const deals = store.deals.filter((deal) => deal.entityId === entity.id);
    return {
      entityId: entity.id,
      name: entity.legalName,
      shortName: entity.shortName,
      targetMyr: entity.targetMyr,
      closedWonYtdMyr: kpis.closedWonYtdMyr,
      weightedPipelineMyr: kpis.weightedPipelineMyr,
      openDeals: deals.filter(isOpenPipeline).length,
      pipelineKwp: kpis.pipelineKwp,
      installedKwp: kpis.installedKwp,
      progressPct: kpis.progressPct,
    };
  });
}

export function pipelineByStage(store: CrmStore, entity: EntityFilter = "all") {
  const deals = filterDeals(store.deals, entity).filter((deal) => deal.status !== "lost");
  const stages = [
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
  return stages.map((stage) => ({
    stage,
    count: deals.filter((deal) => deal.stage === stage).length,
    valueMyr: deals
      .filter((deal) => deal.stage === stage)
      .reduce((sum, deal) => sum + deal.valueMyr, 0),
  }));
}
