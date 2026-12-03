-- ============================================================
-- 177_engagement_newsletters.sql
-- Admin newsletter drafts + NEWSLETTER communication type for logs.
--
-- Run once in Supabase Dashboard → SQL Editor (after 176).
-- ============================================================

do $$ begin
  create type public.engagement_newsletter_status as enum (
    'draft',
    'sent'
  );
exception when duplicate_object then null;
end $$;

create table if not exists public.engagement_newsletters (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  subject          text not null default '',
  text_body        text not null default '',
  html_body        text,
  status           public.engagement_newsletter_status not null default 'draft',
  last_sent_at     timestamptz,
  last_sent_count  int not null default 0,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists engagement_newsletters_updated_idx
  on public.engagement_newsletters (updated_at desc);

create index if not exists engagement_newsletters_status_idx
  on public.engagement_newsletters (status, updated_at desc);

comment on table public.engagement_newsletters is
  'Admin-composed newsletter drafts and send history metadata.';

insert into public.communication_types (id, name, description, purpose, priority, consent_class)
values (
  'NEWSLETTER',
  'Newsletter',
  'Admin-composed broadcast newsletter',
  'newsletter',
  20,
  'marketing'
)
on conflict (id) do update
set name = excluded.name,
    description = excluded.description,
    purpose = excluded.purpose,
    priority = excluded.priority,
    consent_class = excluded.consent_class,
    updated_at = now();
