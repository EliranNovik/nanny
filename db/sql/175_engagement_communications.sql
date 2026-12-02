-- ============================================================
-- 175_engagement_communications.sql
-- Communication types, templates, jobs outbox, decisions, logs,
-- settings, and claim RPC for the engagement worker.
-- ============================================================

do $$ begin
  create type public.communication_consent_class as enum (
    'service',
    'transactional',
    'marketing'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.communication_channel as enum (
    'email',
    'push',
    'in_app'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.communication_job_status as enum (
    'pending',
    'claimed',
    'sent',
    'failed',
    'skipped',
    'cancelled',
    'blocked',
    'postponed'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.engagement_decision_outcome as enum (
    'SEND',
    'SKIP',
    'POSTPONE',
    'CANCEL',
    'BLOCK'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.email_template_status as enum (
    'draft',
    'approved',
    'archived'
  );
exception when duplicate_object then null;
end $$;

-- ── Communication type registry ──────────────────────────────

create table if not exists public.communication_types (
  id                text primary key,
  name              text not null,
  description       text,
  purpose           text not null default 'engagement',
  priority          int not null default 40,
  consent_class     public.communication_consent_class not null default 'service',
  channel           public.communication_channel not null default 'email',
  required_variables jsonb not null default '[]'::jsonb,
  eligibility       jsonb not null default '{}'::jsonb,
  frequency_rules   jsonb not null default '{}'::jsonb,
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ── Email templates (no final copy yet) ──────────────────────

create table if not exists public.email_templates (
  id                    uuid primary key default gen_random_uuid(),
  communication_type_id text not null references public.communication_types(id) on delete cascade,
  locale                text not null default 'en',
  subject               text,
  html_body             text,
  text_body             text,
  status                public.email_template_status not null default 'draft',
  version               int not null default 1,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (communication_type_id, locale, version)
);

-- ── Jobs outbox ──────────────────────────────────────────────

create table if not exists public.communication_jobs (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  communication_type_id text not null references public.communication_types(id),
  channel               public.communication_channel not null default 'email',
  priority              int not null default 40,
  status                public.communication_job_status not null default 'pending',
  dedupe_key            text,
  payload               jsonb not null default '{}'::jsonb,
  enrollment_id         uuid references public.engagement_enrollments(id) on delete set null,
  step_id               uuid references public.engagement_journey_steps(id) on delete set null,
  origin                text not null default 'journey',
  scheduled_for         timestamptz not null default now(),
  claimed_at            timestamptz,
  attempts              int not null default 0,
  last_error            text,
  provider_message_id   text,
  sent_at               timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create unique index if not exists communication_jobs_dedupe_uidx
  on public.communication_jobs (dedupe_key)
  where dedupe_key is not null;

create index if not exists communication_jobs_pending_idx
  on public.communication_jobs (scheduled_for asc)
  where status in ('pending', 'postponed');

create index if not exists communication_jobs_user_created_idx
  on public.communication_jobs (user_id, created_at desc);

-- ── Decisions (explainability) ───────────────────────────────

create table if not exists public.engagement_decisions (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  communication_type_id text references public.communication_types(id),
  job_id                uuid references public.communication_jobs(id) on delete set null,
  enrollment_id         uuid references public.engagement_enrollments(id) on delete set null,
  step_id               uuid references public.engagement_journey_steps(id) on delete set null,
  origin                text not null default 'journey',
  outcome               public.engagement_decision_outcome not null,
  reason_code           text not null,
  context               jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now()
);

create index if not exists engagement_decisions_user_time_idx
  on public.engagement_decisions (user_id, created_at desc);

create index if not exists engagement_decisions_outcome_idx
  on public.engagement_decisions (outcome, created_at desc);

-- ── Delivery logs + provider webhooks ────────────────────────

create table if not exists public.communication_logs (
  id                    uuid primary key default gen_random_uuid(),
  job_id                uuid references public.communication_jobs(id) on delete set null,
  user_id               uuid references public.profiles(id) on delete set null,
  communication_type_id text references public.communication_types(id),
  channel               public.communication_channel not null default 'email',
  provider              text not null default 'resend',
  provider_message_id   text,
  to_email              text,
  subject               text,
  status                text not null default 'queued',
  error                 text,
  metadata              jsonb not null default '{}'::jsonb,
  scheduled_at          timestamptz,
  sent_at               timestamptz,
  created_at            timestamptz not null default now()
);

create index if not exists communication_logs_user_time_idx
  on public.communication_logs (user_id, created_at desc);

create index if not exists communication_logs_provider_msg_idx
  on public.communication_logs (provider_message_id)
  where provider_message_id is not null;

create table if not exists public.communication_events (
  id                    uuid primary key default gen_random_uuid(),
  log_id                uuid references public.communication_logs(id) on delete set null,
  provider              text not null default 'resend',
  provider_event_id     text,
  event_type            text not null,
  payload               jsonb not null default '{}'::jsonb,
  occurred_at           timestamptz not null default now(),
  created_at            timestamptz not null default now()
);

create unique index if not exists communication_events_provider_event_uidx
  on public.communication_events (provider, provider_event_id)
  where provider_event_id is not null;

-- ── Global settings (single row) ─────────────────────────────

create table if not exists public.communication_settings (
  id                            int primary key default 1 check (id = 1),
  emergency_pause               boolean not null default true,
  quiet_hours_start             time not null default time '21:00',
  quiet_hours_end               time not null default time '09:00',
  max_engagement_per_48h        int not null default 1,
  max_engagement_per_7d         int not null default 3,
  max_onboarding_engagement     int not null default 6,
  daily_send_limit              int,
  monthly_send_limit            int,
  default_from_email            text not null default 'Tebnu <info@tebnu.com>',
  default_reply_to              text,
  provider                      text not null default 'resend',
  test_recipients               jsonb not null default '[]'::jsonb,
  updated_at                    timestamptz not null default now()
);

insert into public.communication_settings (id, emergency_pause)
values (1, true)
on conflict (id) do nothing;

-- ── Seed communication types ─────────────────────────────────

insert into public.communication_types (id, name, description, purpose, priority, consent_class)
values
  ('WELCOME_GENERAL', 'Welcome to Tebnu', 'General welcome for unknown intent', 'onboarding', 40, 'service'),
  ('WELCOME_HELP_SEEKER', 'Getting started as a help seeker', 'Welcome for help-seeking intent', 'onboarding', 40, 'service'),
  ('WELCOME_HELPER', 'Getting started as a helper', 'Welcome for helper intent', 'onboarding', 40, 'service'),
  ('GETTING_STARTED_REMINDER', 'Getting started reminder', 'Never opened app after registration', 'onboarding', 40, 'service'),
  ('PROFILE_COMPLETION', 'Complete your profile', 'Profile incomplete after delay', 'onboarding', 60, 'service'),
  ('ABANDONED_TASK_CREATION', 'Finish creating your task', 'Draft task abandoned', 'onboarding', 60, 'service'),
  ('FIRST_ACTION_GUIDANCE', 'Discover how Tebnu works', 'Opened app without interacting', 'onboarding', 40, 'service'),
  ('RELEVANT_LOCAL_HELPERS', 'Relevant local helpers', 'Helpers matching browsed categories', 'opportunities', 30, 'marketing'),
  ('RELEVANT_AVAILABLE_TASKS', 'Tasks you might be interested in', 'Open tasks matching interests', 'opportunities', 30, 'marketing'),
  ('TASK_WITHOUT_RESPONSES', 'Improve your task listing', 'Published task with no responses', 'assistance', 60, 'service'),
  ('OFFER_VISIBILITY_ASSISTANCE', 'Improve your service offer', 'Offer without interest', 'assistance', 60, 'service'),
  ('GENERAL_VALUE_DISCOVERY', 'Discover what you can do with Tebnu', 'No activity since registration', 'onboarding', 40, 'service'),
  ('DISCOVER_FIND_HELPERS', 'Discover helpers near you', 'Feature discovery', 'feature', 40, 'service'),
  ('DISCOVER_CREATE_REQUEST', 'Get help with everyday tasks', 'Feature discovery', 'feature', 40, 'service'),
  ('DISCOVER_HELP_OTHERS', 'Find ways to help your neighbours', 'Feature discovery', 'feature', 40, 'service'),
  ('DISCOVER_CREATE_OFFER', 'Let others discover your services', 'Feature discovery', 'feature', 40, 'service'),
  ('DISCOVER_COMMUNITY', 'Discover your local community', 'Feature discovery', 'feature', 40, 'service'),
  ('DISCOVER_MESSAGING', 'Connect directly with other users', 'Feature discovery', 'feature', 40, 'service'),
  ('FIRST_WEEK_ACTIVATION', 'See what Tebnu can offer you', 'Never became active in week 1', 'onboarding', 40, 'service'),
  ('FIRST_INTERACTION_GUIDANCE', 'Your next step on Tebnu', 'Browsed but did not interact', 'onboarding', 40, 'service'),
  ('UNRESOLVED_TASK_ASSISTANCE', 'Let us help you find assistance', 'Request without success', 'assistance', 60, 'service'),
  ('HELPER_OPPORTUNITY_DISCOVERY', 'Discover relevant new tasks', 'Active helper without success', 'opportunities', 30, 'marketing'),
  ('REPEAT_USAGE_ENCOURAGEMENT', 'Ready for your next task?', 'Successfully matched', 'engagement', 20, 'service'),
  ('FIRST_WEEK_ACTIVITY_SUMMARY', 'Your first week on Tebnu', 'Optional summary for engaged users', 'engagement', 20, 'service'),
  ('REDISCOVER_TEBNU', 'Rediscover Tebnu', 'Inactive since registration', 'reengagement', 20, 'service'),
  ('WHATS_NEW_SINCE_LAST_VISIT', 'What''s new since your last visit', 'Previously active, now inactive', 'reengagement', 20, 'service'),
  ('RELEVANT_CATEGORY_OPPORTUNITIES', 'Relevant available services', 'Looked for a particular service', 'opportunities', 30, 'marketing'),
  ('UNRESOLVED_REQUEST_FOLLOWUP', 'Assistance with your existing request', 'Unresolved request still exists', 'assistance', 60, 'service'),
  ('NEW_MATCHING_TASKS', 'New matching opportunities', 'Previously responded to tasks', 'opportunities', 30, 'marketing'),
  ('WHAT_YOU_MISSED', 'What you''ve missed on Tebnu', 'Never activated by day 14', 'reengagement', 20, 'service'),
  ('PERSONALISED_FEATURE_RECAP', 'Discover more ways to use Tebnu', 'Passive explorer recap', 'onboarding', 40, 'service'),
  ('PERSONALISED_LOCAL_UPDATE', 'Your personalised Tebnu update', 'Previously active but inactive', 'reengagement', 20, 'service'),
  ('ALTERNATIVE_HELP_OPTIONS', 'Explore alternative ways to find help', 'Unsuccessful help seeker', 'assistance', 60, 'service'),
  ('HELPER_OPPORTUNITY_SUMMARY', 'Discover new opportunities', 'Unsuccessful helper', 'opportunities', 30, 'marketing'),
  ('CONTINUE_GETTING_VALUE', 'Continue getting value from Tebnu', 'Successfully activated', 'engagement', 20, 'service'),
  ('TASK_CONFIRMATION', 'Task confirmation', 'Task published', 'transactional', 90, 'transactional'),
  ('OFFER_CONFIRMATION', 'Offer confirmation', 'Help offer published', 'transactional', 90, 'transactional'),
  ('SOMEONE_WANTS_TO_HELP', 'Someone wants to help', 'Task received a response', 'transactional', 80, 'transactional'),
  ('CONNECTION_CONFIRMATION', 'Connection confirmation', 'Match created', 'transactional', 80, 'transactional'),
  ('EXPERIENCE_AND_FEEDBACK', 'Experience and feedback', 'Task completed', 'transactional', 90, 'transactional'),
  ('MESSAGE_REMINDER', 'Message reminder', 'Important unread messages', 'transactional', 80, 'transactional')
on conflict (id) do update
set name = excluded.name,
    description = excluded.description,
    purpose = excluded.purpose,
    priority = excluded.priority,
    consent_class = excluded.consent_class,
    updated_at = now();

-- Draft template stubs (no copy) so registry is wired
insert into public.email_templates (communication_type_id, locale, subject, status, version)
select t.id, 'en', null, 'draft', 1
from public.communication_types t
on conflict (communication_type_id, locale, version) do nothing;

-- ── Claim due jobs (atomic) ──────────────────────────────────

create or replace function public.claim_communication_jobs(
  p_limit int default 50
)
returns setof public.communication_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with due as (
    select j.id
    from public.communication_jobs j
    where j.status in ('pending', 'postponed')
      and j.scheduled_for <= now()
    order by j.priority desc, j.scheduled_for asc
    limit greatest(1, least(coalesce(p_limit, 50), 200))
    for update skip locked
  ),
  updated as (
    update public.communication_jobs j
    set status = 'claimed',
        claimed_at = now(),
        attempts = j.attempts + 1,
        updated_at = now()
    from due
    where j.id = due.id
    returning j.*
  )
  select * from updated;
end;
$$;

revoke all on function public.claim_communication_jobs(int) from public;
grant execute on function public.claim_communication_jobs(int) to service_role;
