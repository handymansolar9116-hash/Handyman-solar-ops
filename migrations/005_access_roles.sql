create table if not exists access_roles (
  email text primary key,
  role text not null check (role in ('super_admin', 'management', 'staff')),
  assigned_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table worker_locations add column if not exists bound_email text;
