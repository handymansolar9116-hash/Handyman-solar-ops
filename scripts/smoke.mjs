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

const pms = await req("/api/pms/overview");
assert(pms.summary.fieldCrew > 0, "PMS overview should include field crew");
assert(Array.isArray(pms.employees) && pms.employees.length > 0, "PMS overview should include a roster");
assert(pms.partialSync === false, "preview PMS sync should not be marked partial");
assert(typeof pms.summary.suspendedStaff === "number", "PMS overview should report suspended staff");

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
  body: JSON.stringify({ stage: "Won / Scheduled" }),
});
assert(moved.deal.stage === "Won / Scheduled", "stage move failed");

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

const office = await req("/api/virtual-office?role=rep1");
assert(office.desks.length === 10, "virtual office should expose 10 desks");
assert(office.queue.deals.every((deal) => deal.salesRepId === "rep1" || !deal.salesRepId), "rep1 queue should be residential assignments");
const capturedDeal = await req(`/api/deals/${capture.id}`);
assert(capturedDeal.deal.salesRepId === "rep1", "new residential intake should auto-assign Sales Rep 1");
const reassigned = await req(`/api/deals/${capture.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ salesRepId: "rep2" }),
});
assert(reassigned.deal.salesRepId === "rep2", "lead reassignment should persist");
await req(`/api/deals/${capture.id}`, { method: "DELETE" });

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
await req("/api/seed", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "reset" }),
});

console.log("Smoke tests passed");
