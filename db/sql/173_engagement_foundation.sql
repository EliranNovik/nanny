-- ============================================================
-- 173_engagement_foundation.sql
-- Engagement Center: last_active, preferences, suppressions,
-- events, and derived user state.
--
-- Run once in Supabase Dashboard → SQL Editor (after 172).
-- ============================================================

-- ── Profile enrichment ───────────────────────────────────────

alter table public.profiles
  add column if not exists last_active_at timestamptz;

comment on column public.profiles.last_active_at is
  'Last meaningful app activity heartbeat for engagement decisions.';

create index if not exists profiles_last_active_at_idx
  on public.profiles (last_active_at desc nulls last);

-- ── Communication preferences ────────────────────────────────

create table if not exists public.communication_preferences (
  user_id                 uuid primary key references public.profiles(id) on delete cascade,
  product_email_opt_in    boolean not null default true,
  marketing_email_opt_in  boolean not null default false,
  locale                  text,
  timezone                text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

comment on table public.communication_preferences is
  'Email/product consent. Marketing requires explicit opt-in; product/service defaults on.';

-- ── Suppressions (bounce / complaint / unsubscribe) ──────────

do $$ begin
  create type public.communication_suppression_reason as enum (
    'hard_bounce',
    'complaint',
    'unsubscribe',
    'manual',
    'account_deleted'
  );
exception when duplicate_object then null;
end $$;

create table if not exists public.communication_suppressions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null,
  email       text not null,
  reason      public.communication_suppression_reason not null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create unique index if not exists communication_suppressions_email_uidx
  on public.communication_suppressions (lower(email));

create index if not exists communication_suppressions_user_id_idx
  on public.communication_suppressions (user_id)
  where user_id is not null;

-- ── Raw engagement events ────────────────────────────────────

create table if not exists public.engagement_events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  name         text not null,
  props        jsonb not null default '{}'::jsonb,
  source       text not null default 'api'
               check (source in ('api', 'web', 'mobile', 'system', 'worker')),
  occurred_at  timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create index if not exists engagement_events_user_time_idx
  on public.engagement_events (user_id, occurred_at desc);

create index if not exists engagement_events_name_time_idx
  on public.engagement_events (name, occurred_at desc);

comment on table public.engagement_events is
  'Append-only product/lifecycle events for behaviour and journeys.';

-- ── Derived user state ───────────────────────────────────────

create table if not exists public.engagement_user_state (
  user_id                        uuid primary key references public.profiles(id) on delete cascade,
  behaviour_tags                 jsonb not null default '[]'::jsonb,
  inferred_intents               jsonb not null default '[]'::jsonb,
  preferred_categories           jsonb not null default '[]'::jsonb,
  discovered_features            jsonb not null default '[]'::jsonb,
  registered_at                  timestamptz,
  last_active_at                 timestamptz,
  last_meaningful_activity_at    timestamptz,
  total_sessions                 int not null default 0,
  profile_completion_status      text not null default 'unknown',
  tasks_viewed                   int not null default 0,
  tasks_created                  int not null default 0,
  tasks_with_responses           int not null default 0,
  tasks_without_responses        int not null default 0,
  tasks_completed                int not null default 0,
  offers_viewed                  int not null default 0,
  offers_created                 int not null default 0,
  task_responses_sent            int not null default 0,
  matches_created                int not null default 0,
  messages_sent                  int not null default 0,
  unread_messages                int not null default 0,
  community_posts_viewed         int not null default 0,
  community_interactions         int not null default 0,
  activation_status              text not null default 'unactivated'
                                 check (activation_status in (
                                   'unactivated',
                                   'exploring',
                                   'activated',
                                   'highly_engaged'
                                 )),
  current_journey_id             uuid,
  journey_day                    int,
  last_email_sent_at             timestamptz,
  last_email_clicked_at          timestamptz,
  engagement_emails_sent_7d      int not null default 0,
  engagement_emails_sent_onboarding int not null default 0,
  recomputed_at                  timestamptz not null default now(),
  created_at                     timestamptz not null default now(),
  updated_at                     timestamptz not null default now()
);

create index if not exists engagement_user_state_activation_idx
  on public.engagement_user_state (activation_status);

create index if not exists engagement_user_state_journey_day_idx
  on public.engagement_user_state (journey_day)
  where journey_day is not null;

comment on table public.engagement_user_state is
  'Aggregated behaviour metrics and overlapping tags; refreshed by API worker.';

-- Ensure prefs row for every profile (best-effort for existing users)
insert into public.communication_preferences (user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;
