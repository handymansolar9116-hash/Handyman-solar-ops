create table if not exists site_geofences (
  id text primary key,
  site_name text not null,
  entity_id text not null,
  state text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  radius_meters integer not null default 250,
  active boolean not null default true
);

create table if not exists worker_locations (
  worker_id text primary key,
  pms_profile_id text,
  full_name text not null,
  employee_code text,
  company_id text,
  entity_id text not null,
  department text,
  team text,
  position text,
  phone text,
  lat double precision,
  lng double precision,
  accuracy_meters double precision,
  speed_mps double precision,
  heading double precision,
  battery_pct double precision,
  status text not null default 'offline',
  assigned_site_id text,
  distance_to_site_m double precision,
  source text not null default 'web_gps',
  updated_at timestamptz not null default now()
);

create table if not exists worker_location_history (
  id bigserial primary key,
  worker_id text not null,
  lat double precision not null,
  lng double precision not null,
  accuracy_meters double precision,
  status text,
  site_id text,
  recorded_at timestamptz not null default now()
);

create index if not exists worker_location_history_worker_recorded_idx
  on worker_location_history (worker_id, recorded_at desc);

create table if not exists pms_sync_cache (
  id text primary key,
  synced_at timestamptz not null default now(),
  source text not null,
  summary_json jsonb not null default '{}'::jsonb,
  employees_json jsonb not null default '[]'::jsonb,
  performance_json jsonb not null default '[]'::jsonb,
  safety_json jsonb not null default '[]'::jsonb,
  error_message text
);
