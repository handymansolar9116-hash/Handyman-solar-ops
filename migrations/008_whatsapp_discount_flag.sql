alter table wa_conversations add column if not exists discount_request boolean not null default false;
alter table wa_conversations add column if not exists flag_reason text;
alter table wa_conversations add column if not exists routed_to_sales_rep boolean not null default false;
alter table wa_conversations add column if not exists routed_to_management boolean not null default false;
