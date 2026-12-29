const base = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";

async function req(path, options) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!response.ok) {
    throw new Error(`${options?.method || "GET"} ${path} -> ${response.status} ${text}`);
  }
  return json;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

await req("/api/seed", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "reset" }),
});

const health = await req("/api/health");
assert(health.ok === true, "health check failed");
assert(health.deals > 0, "expected seeded deals");

const staffHeaders = { "x-smoke-role": "staff", "x-smoke-email": "staff@example.com" };
for (const path of ["/api/gps/workers", "/api/gps/sites", "/api/pms/overview", "/api/pms/management", "/api/pms/evidence?path=reports/rpt-1/roof-progress.jpg", "/api/access/roles"]) {
  const denied = await fetch(`${base}${path}`, { headers: staffHeaders });
  assert(denied.status === 403, `${path} should forbid staff`);
}
const managementOverview = await fetch(`${base}/api/pms/overview`, { headers: { "x-smoke-role": "management" } });
assert(managementOverview.ok, "management should read PMS overview");

const staffAction = await fetch(`${base}/api/pms/actions/director-review`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...staffHeaders },
  body: JSON.stringify({ id: "mp-pms-hg-01", directorScore: 91, managementRemarks: "no" }),
});
assert(staffAction.status === 403, "staff must not run PMS management actions");
const staffWaive = await fetch(`${base}/api/pms/actions/waive-week`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...staffHeaders },
  body: JSON.stringify({ id: "ws-1", waiverReason: "no" }),
});
assert(staffWaive.status === 403, "staff must not waive PMS weeks");
const staffVoid = await fetch(`${base}/api/pms/actions/void-safety`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...staffHeaders },
  body: JSON.stringify({ id: "sv-1", voidReason: "no" }),
});
assert(staffVoid.status === 403, "staff must not void PMS safety records");
const missingWaive = await fetch(`${base}/api/pms/actions/waive-week`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "ws-1" }),
});
assert(missingWaive.status === 400, "waive week should require a reason");
const missingVoid = await fetch(`${base}/api/pms/actions/void-safety`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "sv-1" }),
});
assert(missingVoid.status === 400, "void safety should require a reason");
const managementView = await fetch(`${base}/api/pms/management`, { headers: { "x-smoke-role": "management" } });
assert(managementView.ok, "management should read the PMS management view");
const evidence = await req("/api/pms/evidence?path=reports/rpt-1/roof-progress.jpg");
assert(evidence.mode === "preview" || evidence.url, "evidence endpoint should return a preview or signed URL");
const badEvidence = await fetch(`${base}/api/pms/evidence?path=../secret`);
assert(badEvidence.status === 400, "evidence path must reject traversal");
const waive = await req("/api/pms/actions/waive-week", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "ws-1", waiverReason: "Smoke waiver" }),
});
assert(waive.weekly.find((row) => row.id === "ws-1")?.is_waived === true, "management waive should persist in preview");
const review = await req("/api/pms/actions/director-review", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "mp-pms-hg-01", directorScore: 92, managementRemarks: "Smoke review", status: "approved" }),
});
assert(review.performance.find((row) => row.id === "mp-pms-hg-01")?.director_pending === false, "director review should clear pending");
const voided = await req("/api/pms/actions/void-safety", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "sv-1", voidReason: "Smoke void" }),
});
assert(voided.safety.find((row) => row.id === "sv-1")?.status === "voided", "void safety should persist in preview");

const staffSeed = await fetch(`${base}/api/seed`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...staffHeaders },
  body: JSON.stringify({ action: "reset" }),
});
assert(staffSeed.status === 403, "staff must not reset sample data");
const staffRules = await fetch(`${base}/api/routing-rules`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", ...staffHeaders },
  body: JSON.stringify({ rules: [] }),
});
assert(staffRules.status === 403, "staff must not edit routing rules");

const pms = await req("/api/pms/overview");
assert(pms.summary.fieldCrew > 0, "PMS overview should include field crew");
assert(Array.isArray(pms.employees) && pms.employees.length > 0, "PMS overview should include a roster");
assert(pms.partialSync === false, "preview PMS sync should not be marked partial");
assert(typeof pms.summary.suspendedStaff === "number", "PMS overview should report suspended staff");
const pmsAgain = await req("/api/pms/overview");
assert(pmsAgain.syncedAt === pms.syncedAt, "repeated PMS overview loads should reuse the cached snapshot");
assert(pmsAgain.lastAttemptedAt === pms.lastAttemptedAt, "repeated PMS overview loads should not start another sync attempt");

const leadsBefore = (await req("/api/bootstrap?entity=all")).store.deals.length;
const unauthLead = await fetch(`${base}/api/leads`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ contactName: "No Token", phone: "+6012-000 1111", state: "Selangor", segment: "residential" }),
});
assert(unauthLead.status === 401 || unauthLead.status === 503, "lead webhook must reject missing tokens");
const leadsAfter = (await req("/api/bootstrap?entity=all")).store.deals.length;
assert(leadsAfter === leadsBefore, "rejected lead webhook must not create a deal");

const unauthGps = await fetch(`${base}/api/gps/ping`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer wrong-token" },
  body: JSON.stringify({ workerId: "pms-hg-01", lat: 3.07, lng: 101.52 }),
});
assert(unauthGps.ok, "signed-in field check-in may still post GPS");

const analytics = await req("/api/analytics?period=monthly&entity=all&channel=all");
assert(typeof analytics.totalLeads === "number", "analytics should return lead counts");
assert(typeof analytics.adSpendMyr === "number", "analytics should return ad spend");

const ping = await req("/api/gps/ping", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    workerId: "pms-hg-01",
    employeeCode: "HG-1042",
    fullName: "Hafiz Ismail",
    entityId: "handyman",
    assignedSiteId: "site-shah-alam",
    lat: 3.0733,
    lng: 101.5185,
    accuracyMeters: 7,
    batteryPct: 81,
  }),
});
assert(ping.ok === true, "GPS ping should be accepted");
assert(ping.worker.status === "on_site", "a ping at the site center should be on site");
const staffPing = await fetch(`${base}/api/gps/ping`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...staffHeaders },
  body: JSON.stringify({
    workerId: "pms-hg-02",
    employeeCode: "HG-1188",
    fullName: "Jason Lim",
    entityId: "handyman",
    assignedSiteId: "site-shah-alam",
    lat: 3.0733,
    lng: 101.5185,
  }),
});
assert(staffPing.ok, "staff should be able to share their own first GPS ping");
const staffSpoof = await fetch(`${base}/api/gps/ping`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-smoke-role": "staff", "x-smoke-email": "other-staff@example.com" },
  body: JSON.stringify({
    workerId: "pms-hg-02",
    employeeCode: "HG-1188",
    lat: 3.0733,
    lng: 101.5185,
  }),
});
assert(staffSpoof.status === 403, "staff must not post GPS for another worker");

const oversized = await fetch(`${base}/api/leads`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ notes: "x".repeat(70_000) }),
});
assert(oversized.status === 413, "oversized JSON should return 413");

const workers = await req("/api/gps/workers");
assert(workers.workers.some((row) => row.workerId === "pms-hg-01"), "GPS workers should include the checked-in crew");

const boot = await req("/api/bootstrap?entity=all");
assert(boot.kpis.combinedTargetMyr === 35_000_000, "group target should be RM35M");
assert(boot.entities.length === 4, "expected four entities");
assert(boot.kpis.closedWonYtdMyr > 0, "expected closed-won revenue");
const closedWonBeforeHandoff = boot.kpis.closedWonYtdMyr;

const sales = await req("/api/routing/simulate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    customerName: "Smoke Sales",
    segment: "Residential",
    state: "Selangor",
    intent: "sales",
    notes: "home quotation",
  }),
});
assert(sales.match.entityId === "maggen", "residential sales should route to MagGen");

const south = await req("/api/routing/simulate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    customerName: "Smoke Install",
    segment: "Commercial",
    state: "Johor",
    intent: "installation",
    notes: "installation crew",
  }),
});
assert(south.match.entityId === "genesis", "southern installation should route to Genesis");

const om = await req("/api/routing/simulate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    customerName: "Smoke OM",
    segment: "O&M",
    state: "Pahang",
    intent: "om",
    notes: "preventive maintenance",
  }),
});
assert(om.match.entityId === "drsolar", "O&M should route to Dr. Solar");

const created = await req("/api/deals", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    title: "Smoke test home solar",
    customerName: "Smoke Test Customer",
    contactName: "Smoke Tester",
    phone: "+6012-000 1111",
    email: "smoke@example.my",
    autoRoute: true,
    segment: "Residential",
    intent: "sales",
    state: "Selangor",
    city: "Shah Alam",
    systemKwp: 11.2,
    valueMyr: 42000,
    owner: "Aina Rahman",
    source: "Smoke test",
    notes: "Created by smoke test",
  }),
});
assert(created.deal.entityId === "maggen", "created sales lead should land on MagGen");

const moved = await req(`/api/deals/${created.deal.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ stage: "Install Slot" }),
});
assert(moved.deal.stage === "Install Slot", "stage move failed");
assert(moved.deal.originalSource, "original source should be stored");

const assistant = await req(`/api/deals/${created.deal.id}/assistant`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ kind: "whatsapp" }),
});
assert(typeof assistant.body === "string" && assistant.body.includes("RM"), "assistant should mention RM");
assert(assistant.source === "rules", "assistant should default to the local rule engine");

const capture = await req("/api/leads/capture", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contactName: "Capture Smoke",
    company: "",
    phone: "+6012-333 4444",
    email: "capture.smoke@example.my",
    state: "Selangor",
    segment: "Residential",
    systemKwp: 9.6,
    monthlyBillMyr: 380,
    source: "Website",
    notes: "Smoke capture form",
  }),
});
assert(capture.id, "capture should return a lead id");
assert(capture.entityId === "maggen", "website residential lead should route to MagGen");
const captureAgain = await req("/api/leads/capture", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contactName: "Capture Smoke",
    phone: "+6012-333 4444",
    state: "Selangor",
    segment: "Residential",
    source: "Website",
    referenceCode: "SMOKE-REF-1",
  }),
});
const captureDup = await req("/api/leads/capture", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contactName: "Capture Smoke Again",
    phone: "+6012-333 4444",
    state: "Selangor",
    segment: "Residential",
    source: "Website",
    referenceCode: "SMOKE-REF-1",
  }),
});
assert(captureDup.id === captureAgain.id, "duplicate referenceCode should reuse the existing lead");

const office = await req("/api/virtual-office?role=rep1");
assert(office.desks.length === 10, "virtual office should expose 10 desks");
assert(office.queue.deals.every((deal) => deal.salesRepId === "rep-1-residential" || !deal.salesRepId), "rep1 queue should be residential assignments");
const capturedDeal = await req(`/api/deals/${capture.id}`);
assert(capturedDeal.deal.salesRepId === "rep-1-residential", "new residential intake should auto-assign Sales Rep 1");
assert(capturedDeal.deal.originalSource, "capture should store immutable original source");
const reassigned = await req(`/api/deals/${capture.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ salesRepId: "rep-2-commercial" }),
});
assert(reassigned.deal.salesRepId === "rep-2-commercial", "lead reassignment should persist");
assert(reassigned.deal.originalSource === capturedDeal.deal.originalSource, "handoff-style edits must not overwrite original source");
await req(`/api/deals/${capture.id}`, { method: "DELETE" });
await req(`/api/deals/${captureAgain.id}`, { method: "DELETE" });

const unauth = await fetch(`${base}/api/leads/intake`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contactName: "Webhook Smoke",
    phone: "+6012-555 6666",
    state: "Johor",
    segment: "O&M",
    source: "Facebook",
  }),
});
assert(unauth.status === 401 || unauth.status === 503, "intake without a valid secret must be rejected");

const webhookToken = process.env.SOLAR_OPS_LEAD_WEBHOOK_TOKEN || process.env.SMOKE_WEBHOOK_TOKEN;
if (webhookToken) {
  const intake = await req("/api/leads/intake", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${webhookToken}`,
    },
    body: JSON.stringify({
      contactName: "Webhook Smoke",
      phone: "+6012-555 6666",
      state: "Pahang",
      segment: "O&M",
      source: "TikTok",
      notes: "Preventive maintenance",
    }),
  });
  assert(intake.entityId === "drsolar", "O&M webhook lead should route to Dr. Solar");
  const slugLead = await req("/api/leads", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${webhookToken}`,
    },
    body: JSON.stringify({
      contactName: "Slug Smoke",
      phone: "+6012-777 8888",
      state: "Penang",
      segment: "industrial",
      monthlyBillRm: 2400,
      estimatedKwp: 40,
      source: "Website - EZSolar",
      referenceCode: "EZ-1001",
      utm_source: "google",
      utm_campaign: "ci-rooftop",
    }),
  });
  assert(slugLead.entityId === "handyman", "industrial website lead should route to Handyman Group");
  assert(slugLead.originalSource === "Website - EZSolar", "EZSolar source should be preserved");
}

const handoffs = await req("/api/handoffs");
const pending = handoffs.handoffs.find(
  (item) => item.fromDealId === created.deal.id && item.status === "pending",
);
assert(pending, "winning a MagGen deal should create a pending installation handoff");

const completed = await req(`/api/handoffs/${pending.id}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "complete" }),
});
assert(completed.handoff.status === "completed", "handoff should complete");
assert(completed.handoff.toDealId, "handoff should create a downstream deal");

const afterHandoff = await req("/api/bootstrap?entity=all");
assert(
  afterHandoff.kpis.closedWonYtdMyr === closedWonBeforeHandoff + 42000,
  "installation handoff must not double-count the original MagGen revenue",
);

await req(`/api/deals/${created.deal.id}`, { method: "DELETE" });

const unsignedWa = await fetch(`${base}/api/whatsapp/webhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ object: "whatsapp_business_account", entry: [] }),
});
assert(unsignedWa.status === 401, "WhatsApp webhook must reject a missing or invalid signature");

const phaseDeal = await req("/api/deals", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    title: "Phase One solar",
    customerName: "Phase One Customer",
    contactName: "Phase One",
    intent: "sales",
    phone: "+60128880001",
    email: "phase1@example.com",
    entityId: "maggen",
    segment: "Residential",
    state: "Selangor",
    city: "Shah Alam",
    systemKwp: 8,
    valueMyr: 30400,
    owner: "Smoke",
    source: "WhatsApp Direct",
  }),
});
const inboundPartial = await req("/api/whatsapp/sandbox/inbound", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    phone: "+60128880001",
    name: "Phase One",
    text: "TNB bill Domestic 650 kWh RM 420 Selangor",
    type: "image",
    filename: "tnb-bill.jpg",
  }),
});
assert(inboundPartial.conversation, "sandbox inbound should create a conversation");
const afterPartial = await req(`/api/deals/${phaseDeal.deal.id}`);
assert(afterPartial.deal.docsChecklist?.tnbBill === true, "TNB bill should tick the checklist");
assert(afterPartial.deal.docsReadyForQuote !== true, "incomplete docs must not hand over as ready to quote");

for (const doc of [
  { text: "IC MyKad", filename: "ic.jpg" },
  { text: "roof photo bumbung", filename: "roof.jpg" },
  { text: "ownership geran", filename: "geran.jpg" },
]) {
  await req("/api/whatsapp/sandbox/inbound", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "+60128880001", name: "Phase One", type: "image", ...doc }),
  });
}
const afterDocs = await req(`/api/deals/${phaseDeal.deal.id}`);
assert(afterDocs.deal.docsReadyForQuote === true, "complete docs should mark the lead ready to quote");
assert(afterDocs.deal.entityId === "maggen", "Phase 1 WhatsApp pilot deal should stay on MagGen");
const quoted = await req("/api/whatsapp/sandbox/inbound", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    phone: "+60128880001",
    name: "Phase One",
    text: "Please send the quote",
    entityId: "maggen",
    segment: "Residential",
  }),
});
const quoteReply = [...quoted.messages].reverse().find((message) => message.direction === "outbound")?.body ?? "";
assert(String(quoteReply).includes("Public EZSolar selling price"), "AI quote must use the public EZSolar selling price");
assert(!/discount|promo|group-buy|price match/i.test(String(quoteReply)), "AI quote must not offer a discount or promo");
const discountAsk = await req("/api/whatsapp/sandbox/inbound", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    phone: "+60128880001",
    name: "Phase One",
    text: "Can you give me a discount or better price?",
    entityId: "maggen",
    segment: "Residential",
  }),
});
const discountReply = [...discountAsk.messages].reverse().find((message) => message.direction === "outbound")?.body ?? "";
assert(String(discountReply).toLowerCase().includes("consultant will follow up"), "discount request must hand off to a consultant");
assert(discountAsk.conversation.discount_request === true, "discount request must flag the conversation");
assert(discountAsk.conversation.flag_reason === "Discount request — human approval required", "discount flag text must match the CFO rule");
assert(discountAsk.conversation.routed_to_sales_rep === true, "discount request must route to the assigned sales rep");
assert(discountAsk.conversation.routed_to_management === true, "discount request must route to management");
assert(discountAsk.conversation.sales_rep_id, "discount request must keep an assigned sales rep");

const status = await req("/api/whatsapp/status");
assert(status.whatsapp === "sandbox", "WhatsApp should stay in sandbox without secrets");
assert(status.externalCalls === 0, "sandbox must never call external APIs");

const discounted = await req(`/api/deals/${phaseDeal.deal.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ discountPct: 20 }),
});
assert(discounted.deal.marginApprovalRequired === true, "discount beyond the floor should flag margin approval");
const blockedLoa = await fetch(`${base}/api/deals/${phaseDeal.deal.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ loaStatus: "Issued" }),
});
assert(blockedLoa.status === 409, "LOA must stay blocked until margin approval");

const staffLedger = await fetch(`${base}/api/finance/ledger`, { headers: staffHeaders });
assert(staffLedger.status === 403, "staff must not read the finance ledger");
const draft = await req("/api/broadcasts", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Smoke campaign", templateName: "followup_day_1", filters: { entity: "maggen", tier: "Warm" } }),
});
assert(draft.broadcasts[0].status === "draft", "broadcasts must start as drafts");
const staffApprove = await fetch(`${base}/api/broadcasts`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", ...staffHeaders },
  body: JSON.stringify({ id: draft.broadcasts[0].id }),
});
assert(staffApprove.status === 403, "staff must not approve broadcasts");

await req(`/api/deals/${phaseDeal.deal.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ depositStatus: "Paid", depositPaidAt: new Date().toISOString() }),
});
const capi = await req("/api/capi/events");
assert(capi.mode === "queued", "CAPI should stay queued without secrets");
assert(capi.events.some((event) => event.status === "queued" && !event.sent_at), "conversion events must stay queued and unsent");

await req("/api/seed", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "reset" }),
});

console.log("Smoke tests passed");
