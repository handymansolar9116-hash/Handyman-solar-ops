alter table access_roles add column if not exists sales_rep_id text;

create table if not exists wa_conversations (
  id text primary key,
  deal_id text,
  phone text not null,
  entity_id text not null,
  sales_rep_id text,
  status text not null default 'open',
  last_inbound_at timestamptz,
  last_outbound_at timestamptz,
  opted_in boolean not null default true,
  opted_out boolean not null default false,
  customer_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists wa_messages (
  id text primary key,
  conversation_id text not null references wa_conversations(id) on delete cascade,
  direction text not null,
  message_type text not null,
  body text,
  media_path text,
  template_name text,
  created_at timestamptz not null default now()
);

create table if not exists wa_templates (
  id text primary key,
  name text not null,
  language text not null,
  category text not null,
  body text not null,
  approved boolean not null default true
);

create table if not exists doc_review_queue (
  id text primary key,
  deal_id text,
  conversation_id text,
  media_path text,
  caption text,
  doc_type text,
  status text not null default 'pending',
  account_type text,
  monthly_kwh numeric,
  bill_amount_myr numeric,
  state text,
  extracted_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists sla_cadence (
  id text primary key,
  entity_id text not null,
  lead_tier text not null,
  steps_json jsonb not null,
  nurture_after_days integer not null default 14
);

create table if not exists wa_broadcasts (
  id text primary key,
  name text not null,
  filters_json jsonb not null default '{}'::jsonb,
  template_name text not null,
  status text not null default 'draft',
  created_by text not null,
  approved_by text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);

create table if not exists ad_conversion_events (
  id text primary key,
  deal_id text not null,
  event_name text not null,
  fbclid text,
  ttclid text,
  gclid text,
  phone_hash text,
  email_hash text,
  value_myr numeric not null default 0,
  status text not null default 'queued',
  destination text not null default 'meta_tiktok',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text
);

create table if not exists finance_settings (
  id text primary key,
  discount_floor_pct numeric not null default 5,
  retention_pct numeric not null default 5,
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists finance_approvals (
  id text primary key,
  deal_id text not null,
  approved_by text not null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists pms_project_outbox (
  id text primary key,
  deal_id text not null,
  payload_json jsonb not null default '{}'::jsonb,
  status text not null default 'queued',
  created_at timestamptz not null default now()
);

create table if not exists delivery_notifications (
  id text primary key,
  deal_id text not null,
  milestone text not null,
  template_name text not null,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create table if not exists phase1_runtime (
  id text primary key,
  external_calls integer not null default 0,
  updated_at timestamptz not null default now()
);
