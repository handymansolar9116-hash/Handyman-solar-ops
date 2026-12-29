alter table pms_sync_cache add column if not exists is_preview boolean not null default true;
alter table pms_sync_cache add column if not exists last_attempted_at timestamptz;
alter table pms_sync_cache add column if not exists last_synced_at timestamptz;
alter table pms_sync_cache add column if not exists last_error text;
