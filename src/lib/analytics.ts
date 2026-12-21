import { isT7Due } from "./lifecycle";
import type { AdChannel, CrmStore, Deal, EntityFilter, LeadSource } from "./types";

export type AnalyticsPeriod = "daily" | "weekly" | "monthly" | "quarterly" | "yearly";

function periodStart(period: AnalyticsPeriod, now = new Date()): Date {
  const start = new Date(now);
  if (period === "daily") start.setHours(0, 0, 0, 0);
  if (period === "weekly") start.setDate(start.getDate() - 6);
  if (period === "monthly") start.setDate(1);
  if (period === "quarterly") start.setMonth(Math.floor(start.getMonth() / 3) * 3, 1);
  if (period === "yearly") start.setMonth(0, 1);
  start.setHours(0, 0, 0, 0);
  return start;
}

function inPeriod(iso: string | null | undefined, start: Date): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() >= start.getTime();
}

function paid(deal: Deal, status: Deal["depositStatus"], amount: number | null | undefined): number {
  return status === "Paid" ? amount ?? 0 : 0;
}

export function computeAnalytics(
  store: CrmStore,
  period: AnalyticsPeriod,
  entity: EntityFilter,
  channel: string,
) {
  const start = periodStart(period);
  const deals = store.deals.filter((deal) => {
    if (entity !== "all" && deal.entityId !== entity) return false;
    if (channel !== "all" && deal.source !== channel && deal.originalSource !== channel) return false;
    return inPeriod(deal.createdAt, start) || inPeriod(deal.updatedAt, start);
  });
  const spendRows = (store.adSpend ?? []).filter((row) => {
    if (entity !== "all" && row.entityId !== entity) return false;
    if (channel !== "all" && row.channel !== channel) return false;
    return inPeriod(row.date, start);
  });
  const adSpendMyr = spendRows.reduce((sum, row) => sum + row.amountMyr, 0);
  const qualified = deals.filter((deal) => (deal.leadScore ?? 0) >= 55 && deal.leadTier !== "Disqualified");
  const contacted = deals.filter((deal) => deal.whatsappStatus && deal.whatsappStatus !== "Not Contacted");
  const loaClosed = deals.filter((deal) => deal.loaStatus === "Signed" || deal.depositStatus === "Paid");
  const won = deals.filter((deal) => deal.status === "won");
  const collected10 = deals.reduce((sum, deal) => sum + paid(deal, deal.depositStatus, deal.depositAmountMyr), 0);
  const collected50 = deals.reduce((sum, deal) => sum + paid(deal, deal.progressStatus, deal.progressAmountMyr), 0);
  const collected40 = deals.reduce((sum, deal) => sum + paid(deal, deal.balanceStatus, deal.balanceAmountMyr), 0);
  const revenueCollectedMyr = collected10 + collected50 + collected40;
  const referralLeads = deals.filter((deal) => deal.referredByCode || deal.source === "Client Referral").length;
  const agentLeads = deals.filter((deal) => deal.source === "Physical Sales Agent" || deal.isPhysicalSalesAgent).length;

  return {
    period,
    adSpendMyr,
    totalLeads: deals.length,
    qualifiedPct: deals.length ? Math.round((qualified.length / deals.length) * 100) : 0,
    contactPct: deals.length ? Math.round((contacted.length / deals.length) * 100) : 0,
    loaClosePct: deals.length ? Math.round((loaClosed.length / deals.length) * 100) : 0,
    cplMyr: deals.length ? Math.round(adSpendMyr / deals.length) : 0,
    costPerWonMyr: won.length ? Math.round(adSpendMyr / won.length) : 0,
    collected10Myr: collected10,
    collected50Myr: collected50,
    collected40Myr: collected40,
    revenueCollectedMyr,
    roas: adSpendMyr ? Math.round((revenueCollectedMyr / adSpendMyr) * 100) / 100 : 0,
    referralLeads,
    agentLeads,
    t7Queue: store.deals.filter((deal) => (entity === "all" || deal.entityId === entity) && isT7Due(deal)),
    materialQueue: store.deals.filter(
      (deal) => (entity === "all" || deal.entityId === entity) && deal.materialPrepStatus && deal.materialPrepStatus !== "Ready",
    ),
    agents: store.deals
      .filter((deal) => deal.isPhysicalSalesAgent)
      .map((deal) => ({
        id: deal.id,
        name: deal.customerName,
        tier: deal.agentTier ?? "Bronze",
        commissionRate: deal.agentCommissionRate ?? 0,
        commissionTotalMyr: deal.agentCommissionTotalMyr ?? 0,
      })),
    spendRows,
  };
}

export function isAdChannel(value: string): value is AdChannel {
  return ["Meta Ads", "TikTok Ads", "Google Ads", "Offline/Referral"].includes(value);
}

export function isLeadSource(value: string): value is LeadSource {
  return Boolean(value);
}
