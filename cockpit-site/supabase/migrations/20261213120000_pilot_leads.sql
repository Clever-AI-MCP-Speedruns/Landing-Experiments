-- Pilot requests from the landing page.
-- Run once in Supabase: Dashboard → SQL Editor → paste → Run (or `supabase db push`).
--
-- Who can do what:
--   anon (the public /api/pilots route, publishable key): INSERT only, only the
--     columns a visitor fills in, only with status 'new'. It cannot read, update
--     or delete anything, so a leaked publishable key exposes no leads.
--   authenticated users whose JWT has app_metadata.role = 'admin': read leads and
--     change status / notes (for a future Supabase-auth admin UI).
--   service role (secret key, server only: export and the admin page): bypasses RLS.

create table if not exists public.pilot_leads (
  id               uuid primary key default gen_random_uuid(),
  email            text not null,
  email_normalized text generated always as (lower(btrim(email))) stored,
  name             text,
  company          text not null,
  company_size     text,
  role             text,
  crm              text,
  claude_plan      text,
  use_case         text,
  message          text,
  lang             text not null default 'en',
  utm_source       text,
  utm_medium       text,
  utm_campaign     text,
  utm_term         text,
  utm_content      text,
  referrer         text,
  landing_path     text,
  status           text not null default 'new',
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint pilot_leads_email_format  check (char_length(email) <= 254 and email ~* '^[^@[:space:]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$'),
  constraint pilot_leads_company_len   check (char_length(btrim(company)) between 1 and 160),
  constraint pilot_leads_name_len      check (name is null or char_length(name) <= 120),
  constraint pilot_leads_size_values   check (company_size is null or company_size in ('s', 'm', 'l', 'xl')),
  constraint pilot_leads_plan_values   check (claude_plan is null or claude_plan in ('team', 'enterprise', 'none', 'unsure')),
  constraint pilot_leads_short_fields  check (
    coalesce(char_length(role), 0) <= 80 and coalesce(char_length(crm), 0) <= 80
    and coalesce(char_length(use_case), 0) <= 120 and coalesce(char_length(lang), 0) <= 8
  ),
  constraint pilot_leads_message_len   check (message is null or char_length(message) <= 1000),
  constraint pilot_leads_utm_len       check (
    coalesce(char_length(utm_source), 0) <= 120 and coalesce(char_length(utm_medium), 0) <= 120
    and coalesce(char_length(utm_campaign), 0) <= 160 and coalesce(char_length(utm_term), 0) <= 160
    and coalesce(char_length(utm_content), 0) <= 160 and coalesce(char_length(referrer), 0) <= 500
    and coalesce(char_length(landing_path), 0) <= 300
  ),
  constraint pilot_leads_status_values check (status in ('new', 'contacted', 'qualified', 'pilot', 'won', 'lost', 'spam')),
  constraint pilot_leads_notes_len     check (notes is null or char_length(notes) <= 2000)
);

comment on table public.pilot_leads is 'Pilot access requests from the Clever AI MCP site. One row per work email.';

-- If the table came from an earlier draft of this file, add the newer column too (idempotent).
alter table public.pilot_leads add column if not exists claude_plan text;
alter table public.pilot_leads drop constraint if exists pilot_leads_plan_values;
alter table public.pilot_leads add constraint pilot_leads_plan_values
  check (claude_plan is null or claude_plan in ('team', 'enterprise', 'none', 'unsure'));

-- One request per work email. The API answers a repeat exactly like a new request (so it can't be
-- used to check who applied) and only flags the repeat in the Sheets row.
create unique index if not exists pilot_leads_email_key on public.pilot_leads (email_normalized);
create index if not exists pilot_leads_created_at_idx on public.pilot_leads (created_at desc);
create index if not exists pilot_leads_status_idx on public.pilot_leads (status);

create or replace function public.pilot_leads_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists pilot_leads_touch on public.pilot_leads;
create trigger pilot_leads_touch
  before update on public.pilot_leads
  for each row execute function public.pilot_leads_touch();

-- Privileges: start from nothing, then grant the minimum.
revoke all on public.pilot_leads from anon, authenticated;
grant insert (email, name, company, company_size, role, crm, claude_plan, use_case, message, lang,
              utm_source, utm_medium, utm_campaign, utm_term, utm_content, referrer, landing_path)
  on public.pilot_leads to anon;
grant select on public.pilot_leads to authenticated;
grant update (status, notes) on public.pilot_leads to authenticated;

alter table public.pilot_leads enable row level security;

drop policy if exists "Visitors can submit a pilot request" on public.pilot_leads;
create policy "Visitors can submit a pilot request"
  on public.pilot_leads for insert
  to anon
  with check (status = 'new' and notes is null);

drop policy if exists "Admins can read pilot requests" on public.pilot_leads;
create policy "Admins can read pilot requests"
  on public.pilot_leads for select
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can update pilot requests" on public.pilot_leads;
create policy "Admins can update pilot requests"
  on public.pilot_leads for update
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
