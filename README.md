# Handyman Group Solar Ops CRM

Production-ready AI automation CRM and operations dashboard for **Handyman Group Sdn Bhd** and its operating companies.

| Entity | Mandate | Annual target |
| --- | --- | --- |
| Handyman Group Sdn Bhd | Residential, commercial, solar farm, and EPCC installations | RM18,000,000 |
| MagGen Energy Sdn Bhd | B2B and B2C solar sales | RM12,000,000 |
| Genesis Solar Energy Sdn Bhd | Southern Malaysia installation (Johor, Melaka, Negeri Sembilan) | RM3,000,000 |
| Dr. Solar | Peninsular Malaysia O&M and training academy | RM2,000,000 |
| **Group** | Combined | **RM35,000,000** |

## What v1 includes

- Executive group revenue dashboard with entity cards, RM KPIs, and charts
- Multi-entity CRM with global entity filter, Kanban, searchable table, and full deal CRUD
- Malaysia solar stages: New Lead → Site Survey → Quotation / RFQ → SEDA / TNB / NEM Approval → Won / Scheduled → Installation → Handover & O&M
- Auto-routing rules with an editable UI and lead-routing simulator
- Cross-entity handoffs: MagGen win → Handyman or Genesis installation job; installation handover → Dr. Solar O&M lead. Installation handoff deals stay operational and do not double-count the original sales revenue.
- Follow-up assistant for WhatsApp, email, RFQ checklists, and O&M reminders (rule-based by default, optional LLM with explicit opt-in and redacted context)
- Website lead capture at `/capture` and authenticated `POST /api/leads/intake` for Facebook, TikTok, Zapier, Make, and n8n
- Virtual Office at `/virtual-office` with live C-suite and sales-rep desks wired to CRM data
- PMS & workforce at `/pms`, with preview scores until Handyman-PMS Supabase secrets are added
- Live field map at `/field-map` and phone GPS check-in at `/field-gps`
- Installation jobs, O&M contracts / renewal alerts, and Dr. Solar academy cohorts
- Sample Malaysian solar data, clearly badged, with reset and clear actions
- Mobile layout for iPhone review

## Stack

- Next.js App Router, TypeScript, Tailwind CSS
- API routes under `src/app/api`
- Postgres repository in `src/lib/store.ts`, with local PGlite when `DATABASE_URL` is unset
- Published hosting uses the app Postgres database declared in `cursor-app.json`

## Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Production:

```bash
npm run build
npm start
```

Smoke tests (app must already be running):

```bash
npm run smoke
```

The first request seeds the CRM document if the database is empty. Local development stores that data in `.pglite/`, which is gitignored. Published hosting keeps the same records in the app Postgres database.

## Lead capture and webhooks

Open `/capture` for the public enquiry form. Website submissions post to `/api/leads/capture`, auto-route, and save in Postgres.

Ad platforms and automation tools should `POST /api/leads/intake` with `Authorization: Bearer <token>`. The token is the `SOLAR_OPS_LEAD_WEBHOOK_TOKEN` app secret. Copy it from the Secrets card; it is never stored in the repository.

## Handyman-PMS and field GPS

`/pms` is limited to Super Admin and assigned management. It reads Handyman-PMS through `PMS_SUPABASE_URL` and `PMS_SUPABASE_SERVICE_ROLE_KEY`. Those values stay on the server. Until they are set, the page runs in PMS Preview Mode. Management can review director scores, waive missing weeks, void safety violations, and open signed evidence URLs. Every write is stored in `pms_management_audit_log`.

Field crews check in at `/field-gps`. Background trackers can `POST /api/gps/ping` with `Authorization: Bearer <FIELD_GPS_WEBHOOK_TOKEN>`. OwnTracks should use the employee code as the tracker id. GPS pings are stored in relational tables, not in the CRM JSON document.

## Phase 1 sales-to-delivery sandbox

`/whatsapp` is the WhatsApp AI intake inbox for management and assigned sales reps. The pilot default is MagGen residential. The AI may quote only the public EZSolar selling price and never offers a discount, promo, group-buy, or price match. A customer discount request is flagged for human approval and routed to the assigned sales rep plus management. Until `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, and `WHATSAPP_VERIFY_TOKEN` are set, the inbox stays in Sandbox / Preview mode and never sends to Meta. Document review, follow-up drafts, discount guardrails, collections, conversion events, and the Handyman-PMS project outbox also stay local. PMS remains read-only.

## Optional LLM assistant

The assistant works with no API key. To upgrade generation, set:

```bash
LLM_API_KEY=...
# or OPENAI_API_KEY=...
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

If the LLM call fails, the app falls back to the rule-based Malaysian solar templates.

## Routing defaults

1. O&M / servicing / training → Dr. Solar
2. EPCC / solar farm → Handyman Group
3. Installation in Johor, Melaka, Negeri Sembilan → Genesis Solar
4. Installation elsewhere in Peninsular Malaysia → Handyman Group
5. B2B / B2C sales → MagGen Energy

Rules are stored with the CRM data and can be edited in **Automation**.

## Persistence and Supabase migration

v1 stores the CRM document in Postgres behind `CrmRepository`:

```ts
read(): Promise<CrmStore>
write(store: CrmStore): Promise<void>
update(mutator: (store: CrmStore) => void): Promise<CrmStore>
```

To move to Supabase / Postgres later:

1. Create tables that match `src/lib/types.ts`: `deals`, `activities`, `routing_rules`, `handoffs`, `jobs`, `om_contracts`, `cohorts`, `enrollments`, `settings`.
2. Implement `PostgresRepository` with the same `CrmRepository` interface, using parameterised queries.
3. Point `getRepository()` at the new class when `DATABASE_URL` or `SUPABASE_URL` is set.
4. Keep API routes and UI unchanged; they already talk to the repository / operations layer rather than the file path.
5. Seed once from `createSeedStore()` or import live records, then turn off the sample-data banner by clearing sample rows.

Suggested Supabase notes:

- Enable Row Level Security and restrict writes to authenticated group operators.
- Store RM values as `numeric` and kWp as `numeric`.
- Keep `entity_id`, `stage`, and `state` as check-constrained text columns matching the TypeScript unions.
- Use a server-side service role only in API routes; never expose it to the browser.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local development |
| `npm run build` | Production compile |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run smoke` | API smoke tests against `SMOKE_BASE_URL` (default `http://127.0.0.1:3000`) |
