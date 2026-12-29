import { queueConversionEvent } from "./capi";
import { maybeDeliveryHandoff } from "./delivery";
import { estimateQuote } from "./ezsolar-pricing";
import { assertLoaAllowed, evaluateDiscount } from "./finance";
import { CLOSED_WON_STAGES, SEGMENT_INTENT } from "./constants";
import { canonicalSalesRep, canonicalStage, docsComplete, normalizeDeal, referralCodeFor, standardizeSource } from "./lifecycle";
import { assignSalesRep } from "./office";
import { createId, nowIso } from "./ids";
import { installerForState, routeLead } from "./routing";
import type { NewDealInput } from "./seed";
import { readStore, updateStore } from "./store";
import type {
  Activity,
  CrmStore,
  Deal,
  DealStage,
  Enrollment,
  Handoff,
  InstallationJob,
  JobMilestoneKey,
  RoutingRule,
} from "./types";

function addActivity(
  store: CrmStore,
  dealId: string,
  type: Activity["type"],
  message: string,
  actor = "Ops desk",
) {
  store.activities.unshift({
    id: createId("act"),
    dealId,
    type,
    message,
    createdAt: nowIso(),
    actor,
  });
}

function findDeal(store: CrmStore, id: string): Deal {
  const deal = store.deals.find((item) => item.id === id);
  if (!deal) {
    throw new Error("Deal not found");
  }
  return deal;
}

function markWonIfNeeded(deal: Deal) {
  if (CLOSED_WON_STAGES.includes(deal.stage) && deal.status !== "lost") {
    deal.status = "won";
    deal.wonAt ??= nowIso();
  } else if (deal.status !== "lost") {
    deal.status = "open";
  }
}

function ensureJobForDeal(store: CrmStore, deal: Deal): InstallationJob {
  const existing = store.jobs.find((job) => job.dealId === deal.id);
  if (existing) return existing;
  const job: InstallationJob = {
    id: createId("job"),
    dealId: deal.id,
    projectName: deal.title,
    customerName: deal.customerName,
    entityId: deal.entityId,
    state: deal.state,
    city: deal.city,
    systemKwp: deal.systemKwp,
    valueMyr: deal.valueMyr,
    crew: deal.entityId === "genesis" ? "Crew Selatan C" : "Crew Central B",
    status: deal.stage === "Installation" ? "in_progress" : "scheduled",
    scheduledStart: nowIso(),
    milestones: {
      siteSurvey: true,
      seda: deal.stage !== "Install Slot",
      tnb: deal.stage === "Installation" || deal.stage === "Handover & O&M",
      installation: deal.stage === "Installation" || deal.stage === "Handover & O&M",
      commissioning: deal.stage === "Handover & O&M",
      handover: deal.stage === "Handover & O&M",
    },
    isSample: false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.jobs.unshift(job);
  return job;
}

function maybeCreateHandoff(store: CrmStore, deal: Deal): Handoff | null {
  if (!store.settings.autoCreateHandoffs) return null;

  if (
    deal.entityId === "maggen" &&
    deal.stage === "Install Slot" &&
    deal.status === "won"
  ) {
    const exists = store.handoffs.find(
      (item) => item.fromDealId === deal.id && item.type === "sales_to_install",
    );
    if (exists) return exists;
    const toEntityId = installerForState(deal.state);
    const handoff: Handoff = {
      id: createId("ho"),
      type: "sales_to_install",
      fromDealId: deal.id,
      toDealId: null,
      toJobId: null,
      fromEntityId: "maggen",
      toEntityId,
      status: "pending",
      reason: `MagGen deal won in ${deal.state}. Installation routes to ${
        toEntityId === "genesis" ? "Genesis Solar" : "Handyman Group"
      }.`,
      createdAt: nowIso(),
      completedAt: null,
    };
    store.handoffs.unshift(handoff);
    addActivity(store, deal.id, "handoff", handoff.reason, "Handoff engine");
    return handoff;
  }

  if (deal.stage === "Handover & O&M" && deal.entityId !== "drsolar") {
    const exists = store.handoffs.find(
      (item) => item.fromDealId === deal.id && item.type === "install_to_om",
    );
    if (exists) return exists;
    const handoff: Handoff = {
      id: createId("ho"),
      type: "install_to_om",
      fromDealId: deal.id,
      toDealId: null,
      toJobId: null,
      fromEntityId: deal.entityId,
      toEntityId: "drsolar",
      status: "pending",
      reason: `Installation handed over in ${deal.state}. Generate Dr. Solar O&M lead.`,
      createdAt: nowIso(),
      completedAt: null,
    };
    store.handoffs.unshift(handoff);
    addActivity(store, deal.id, "handoff", handoff.reason, "Handoff engine");
    return handoff;
  }

  return null;
}

export async function createDeal(input: NewDealInput): Promise<Deal> {
  let created!: Deal;
  await updateStore((store) => {
    const intent = input.intent || SEGMENT_INTENT[input.segment];
    const routed = routeLead(
      {
        customerName: input.customerName,
        segment: input.segment,
        state: input.state,
        intent,
        notes: input.notes,
        systemKwp: input.systemKwp,
        valueMyr: input.valueMyr,
      },
      store.routingRules,
    );
    const entityId =
      input.autoRoute === false && input.entityId ? input.entityId : routed.entityId;
    const timestamp = nowIso();
    created = {
      id: createId("deal"),
      title: input.title,
      customerName: input.customerName,
      contactName: input.contactName,
      phone: input.phone,
      email: input.email,
      entityId,
      segment: input.segment,
      intent,
      state: input.state,
      city: input.city,
      systemKwp: Number(input.systemKwp) || 0,
      valueMyr: Number(input.valueMyr) || 0,
      stage: canonicalStage(input.stage ?? "New Lead"),
      status: "open",
      owner: input.owner,
      salesRepId: canonicalSalesRep(input.salesRepId ?? undefined) ?? assignSalesRep({ entityId, segment: input.segment }),
      source: standardizeSource(input.source || "Other"),
      originalSource: standardizeSource(input.source || "Other"),
      nextFollowUpAt: input.nextFollowUpAt ?? null,
      notes: input.notes ?? "",
      isSample: false,
      parentDealId: null,
      countsTowardRevenue: true,
      fromIntake: Boolean(input.fromIntake),
      monthlyBillMyr: input.monthlyBillMyr ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
      wonAt: null,
    };
    created = normalizeDeal(created);
    markWonIfNeeded(created);
    store.deals.unshift(created);
    addActivity(
      store,
      created.id,
      "system",
      `Lead created and routed to ${created.entityId} via ${routed.ruleName}.`,
    );
    const handoff = maybeCreateHandoff(store, created);
    if (handoff && store.settings.autoCompleteHandoffs) {
      completeHandoffInStore(store, handoff.id);
    }
  });
  return created;
}

export async function updateDeal(
  id: string,
  patch: Partial<Deal>,
): Promise<Deal> {
  const currentStore = await readStore();
  const current = currentStore.deals.find((item) => item.id === id);
  if (!current) throw new Error("Deal not found");
  if (patch.loaStatus) {
    await assertLoaAllowed({ ...current, discountPct: patch.discountPct ?? current.discountPct }, patch.loaStatus);
  }
  let updated!: Deal;
  await updateStore((store) => {
    const deal = findDeal(store, id);
    const previousStage = deal.stage;
    const originalSource = deal.originalSource ?? deal.source;
    const safePatch = { ...patch };
    delete safePatch.originalSource;
    delete safePatch.marginApprovalRequired;
    Object.assign(deal, safePatch, {
      id: deal.id,
      originalSource,
      stage: safePatch.stage ? canonicalStage(safePatch.stage) : deal.stage,
      salesRepId: safePatch.salesRepId ? canonicalSalesRep(safePatch.salesRepId) : deal.salesRepId,
      source: safePatch.source ? standardizeSource(String(safePatch.source)) : deal.source,
      updatedAt: nowIso(),
    });
    Object.assign(deal, normalizeDeal(deal));
    const quote = estimateQuote({
      segment: deal.segment,
      systemKwp: deal.systemKwp,
      accountType: deal.tnbAccountType,
      discountPct: deal.discountPct,
    });
    deal.listPriceMyr = quote.listPriceMyr;
    deal.quoteEstimateMyr = quote.estimateMyr;
    deal.engineeringLoadStudyRequired = quote.engineeringLoadStudyRequired;
    if (docsComplete(deal) && (deal.stage === "Docs & Deposit" || deal.engineeringStatus === "Not Started")) {
      deal.engineeringStatus = deal.engineeringStatus === "Not Started" ? "In Review" : deal.engineeringStatus;
      if (deal.stage === "Docs & Deposit") deal.stage = "Engineering Review";
    }
    if (deal.sedaStatus === "Approved" && deal.stage === "SEDA / TNB / NEM Approval") {
      deal.stage = "Install Slot";
    }
    if (deal.confirmedInstallDate && !deal.materialPrepStatus) {
      deal.materialPrepStatus = "Pending";
      if (deal.stage === "Install Slot") deal.stage = "Material Prep";
    }
    if (deal.stage === "Handover & O&M" || deal.stage === "Review & Referral") {
      deal.referralCode ??= referralCodeFor(deal.id);
    }
    markWonIfNeeded(deal);
    if (patch.stage && patch.stage !== previousStage) {
      addActivity(
        store,
        deal.id,
        "stage",
        `Stage moved from ${previousStage} to ${deal.stage}.`,
      );
    } else {
      addActivity(store, deal.id, "note", "Deal details updated.");
    }
    if (deal.stage === "Installation" || deal.stage === "Install Slot" || deal.stage === "Material Prep" || deal.stage === "T-7 Progress Payment") {
      if (deal.entityId !== "maggen" || deal.stage === "Installation") {
        ensureJobForDeal(store, deal);
      }
    }
    const handoff = maybeCreateHandoff(store, deal);
    if (handoff && store.settings.autoCompleteHandoffs && handoff.status === "pending") {
      completeHandoffInStore(store, handoff.id);
    }
    updated = deal;
  });
  const discount = await evaluateDiscount(updated, updated.discountPct);
  if (discount.marginApprovalRequired !== Boolean(updated.marginApprovalRequired)) {
    await updateStore((store) => {
      const deal = store.deals.find((item) => item.id === updated.id);
      if (deal) deal.marginApprovalRequired = discount.marginApprovalRequired;
    });
    updated.marginApprovalRequired = discount.marginApprovalRequired;
  }
  if (patch.docsChecklist?.tnbBill || updated.docsChecklist?.tnbBill) {
    await queueConversionEvent(updated, "qualified_lead", updated.monthlyBillMyr ?? updated.valueMyr ?? 0);
  }
  if (patch.depositStatus === "Paid" || updated.depositStatus === "Paid") {
    await queueConversionEvent(updated, "purchase", updated.depositAmountMyr ?? Math.round((updated.valueMyr || 0) * 0.1));
  }
  await maybeDeliveryHandoff(updated);
  return updated;
}

export async function moveDealStage(id: string, stage: DealStage): Promise<Deal> {
  return updateDeal(id, { stage });
}

export async function deleteDeal(id: string): Promise<void> {
  await updateStore((store) => {
    store.deals = store.deals.filter((deal) => deal.id !== id);
    store.activities = store.activities.filter((activity) => activity.dealId !== id);
    store.handoffs = store.handoffs.filter(
      (handoff) => handoff.fromDealId !== id && handoff.toDealId !== id,
    );
    store.jobs = store.jobs.filter((job) => job.dealId !== id);
  });
}

export async function addDealNote(id: string, message: string, actor = "Ops desk") {
  await updateStore((store) => {
    const deal = findDeal(store, id);
    deal.updatedAt = nowIso();
    addActivity(store, id, "note", message, actor);
  });
}

function completeHandoffInStore(store: CrmStore, handoffId: string): Handoff {
  const handoff = store.handoffs.find((item) => item.id === handoffId);
  if (!handoff) throw new Error("Handoff not found");
  if (handoff.status === "completed") return handoff;
  const source = findDeal(store, handoff.fromDealId);
  const timestamp = nowIso();

  if (handoff.type === "sales_to_install") {
    const installDeal: Deal = {
      ...source,
      id: createId("deal"),
      title: `${source.title} — installation`,
      entityId: handoff.toEntityId,
      intent: "installation",
      stage: "Install Slot",
      originalSource: source.originalSource ?? source.source,
      status: "won",
      owner: handoff.toEntityId === "genesis" ? "Kumar Selvam" : "Hafiz Ismail",
      source: "Partner / EPCC",
      notes: `Created from MagGen deal ${source.id}. ${source.notes}`.trim(),
      isSample: false,
      parentDealId: source.id,
      countsTowardRevenue: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      wonAt: timestamp,
    };
    store.deals.unshift(installDeal);
    const job = ensureJobForDeal(store, installDeal);
    handoff.toDealId = installDeal.id;
    handoff.toJobId = job.id;
    addActivity(
      store,
      installDeal.id,
      "handoff",
      `Installation job opened from MagGen deal ${source.title}.`,
      "Handoff engine",
    );
  } else {
    const omDeal: Deal = {
      ...source,
      id: createId("deal"),
      title: `${source.customerName} O&M contract`,
      entityId: "drsolar",
      segment: "O&M",
      intent: "om",
      stage: "New Lead",
      status: "open",
      valueMyr: Math.max(1800, Math.round(source.systemKwp * 85)),
      owner: "Siti Zulaikha",
      source: "Partner / EPCC",
      originalSource: source.originalSource ?? source.source,
      notes: `O&M lead generated after handover of ${source.title}.`,
      isSample: false,
      parentDealId: source.id,
      countsTowardRevenue: true,
      createdAt: timestamp,
      updatedAt: timestamp,
      wonAt: null,
      nextFollowUpAt: timestamp,
    };
    store.deals.unshift(omDeal);
    store.omContracts.unshift({
      id: createId("om"),
      customerName: source.customerName,
      siteName: `${source.city} ${source.systemKwp} kWp`,
      state: source.state,
      city: source.city,
      systemKwp: source.systemKwp,
      annualValueMyr: omDeal.valueMyr,
      startDate: timestamp,
      renewalDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      nextVisitDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      status: "active",
      sourceDealId: omDeal.id,
      isSample: false,
    });
    handoff.toDealId = omDeal.id;
    addActivity(
      store,
      omDeal.id,
      "handoff",
      `O&M lead created for Dr. Solar from ${source.title}.`,
      "Handoff engine",
    );
  }

  handoff.status = "completed";
  handoff.completedAt = timestamp;
  addActivity(store, source.id, "handoff", `Handoff completed to ${handoff.toEntityId}.`, "Handoff engine");
  return handoff;
}

export async function completeHandoff(id: string): Promise<Handoff> {
  let result!: Handoff;
  await updateStore((store) => {
    result = completeHandoffInStore(store, id);
  });
  return result;
}

export async function cancelHandoff(id: string): Promise<Handoff> {
  let result!: Handoff;
  await updateStore((store) => {
    const handoff = store.handoffs.find((item) => item.id === id);
    if (!handoff) throw new Error("Handoff not found");
    handoff.status = "cancelled";
    result = handoff;
  });
  return result;
}

export async function saveRoutingRules(rules: RoutingRule[]): Promise<RoutingRule[]> {
  await updateStore((store) => {
    store.routingRules = rules;
  });
  return rules;
}

export async function updateSettings(settings: CrmStore["settings"]) {
  await updateStore((store) => {
    store.settings = settings;
  });
}

export async function updateJob(
  id: string,
  patch: Partial<InstallationJob> & { milestone?: JobMilestoneKey; milestoneDone?: boolean },
) {
  let job!: InstallationJob;
  await updateStore((store) => {
    const current = store.jobs.find((item) => item.id === id);
    if (!current) throw new Error("Job not found");
    if (patch.milestone) {
      current.milestones[patch.milestone] = Boolean(patch.milestoneDone);
    }
    if (patch.crew) current.crew = patch.crew;
    if (patch.status) current.status = patch.status;
    current.updatedAt = nowIso();
    if (current.milestones.handover) {
      current.status = "completed";
      const deal = store.deals.find((item) => item.id === current.dealId);
      if (deal && deal.stage !== "Handover & O&M") {
        deal.stage = "Handover & O&M";
        deal.status = "won";
        deal.wonAt ??= nowIso();
        deal.updatedAt = nowIso();
        maybeCreateHandoff(store, deal);
      }
    }
    job = current;
  });
  return job;
}

export async function addEnrollment(input: {
  cohortId: string;
  participantName: string;
  phone: string;
  company: string;
  paid: boolean;
}): Promise<Enrollment> {
  let enrollment!: Enrollment;
  await updateStore((store) => {
    const cohort = store.cohorts.find((item) => item.id === input.cohortId);
    if (!cohort) throw new Error("Cohort not found");
    const filled = store.enrollments.filter((item) => item.cohortId === cohort.id).length;
    if (filled >= cohort.capacity) throw new Error("Cohort is full");
    enrollment = {
      id: createId("enr"),
      cohortId: input.cohortId,
      participantName: input.participantName,
      phone: input.phone,
      company: input.company,
      paid: input.paid,
      isSample: false,
    };
    store.enrollments.unshift(enrollment);
  });
  return enrollment;
}

export async function getDealBundle(id: string) {
  const store = await readStore();
  const deal = store.deals.find((item) => item.id === id);
  if (!deal) return null;
  return {
    deal,
    activities: store.activities.filter((item) => item.dealId === id),
    handoffs: store.handoffs.filter(
      (item) => item.fromDealId === id || item.toDealId === id,
    ),
    job: store.jobs.find((item) => item.dealId === id) ?? null,
  };
}
