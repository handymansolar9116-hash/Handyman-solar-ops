create table if not exists rate_limit_hits (
  id bigserial primary key,
  bucket text not null,
  hit_at timestamptz not null default now()
);

create index if not exists rate_limit_hits_bucket_hit_at_idx
  on rate_limit_hits (bucket, hit_at);
