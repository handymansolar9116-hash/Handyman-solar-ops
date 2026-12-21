create table if not exists pms_management_audit_log (
  id bigserial primary key,
  actor_email text not null,
  action_type text not null,
  target_id text not null,
  payload_json jsonb not null default '{}'::jsonb,
  mode text not null,
  created_at timestamptz not null default now()
);

create table if not exists pms_management_preview (
  id text primary key,
  payload_json jsonb not null,
  updated_at timestamptz not null default now()
);
