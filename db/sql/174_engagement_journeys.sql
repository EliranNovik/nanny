-- ============================================================
-- 174_engagement_journeys.sql
-- Journey definitions, versions, steps, enrollments.
-- Seeds New User Onboarding (paused until templates approved).
-- ============================================================

do $$ begin
  create type public.engagement_journey_status as enum (
    'draft',
    'active',
    'paused',
    'archived'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.engagement_enrollment_status as enum (
    'active',
    'completed',
    'exited',
    'cancelled'
  );
exception when duplicate_object then null;
end $$;

create table if not exists public.engagement_journeys (
  id              uuid primary key default gen_random_uuid(),
  key             text not null unique,
  name            text not null,
  description     text,
  entry_trigger   text not null default 'user.registered',
  duration_days   int not null default 14,
  entry_frequency text not null default 'once_per_user',
  status          public.engagement_journey_status not null default 'draft',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.engagement_journey_versions (
  id              uuid primary key default gen_random_uuid(),
  journey_id      uuid not null references public.engagement_journeys(id) on delete cascade,
  version         int not null,
  status          public.engagement_journey_status not null default 'draft',
  config          jsonb not null default '{}'::jsonb,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  unique (journey_id, version)
);

create table if not exists public.engagement_journey_steps (
  id              uuid primary key default gen_random_uuid(),
  version_id      uuid not null references public.engagement_journey_versions(id) on delete cascade,
  day_offset      int not null,
  key             text not null,
  name            text not null,
  conditions      jsonb not null default '{}'::jsonb,
  actions         jsonb not null default '[]'::jsonb,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now(),
  unique (version_id, key)
);

create index if not exists engagement_journey_steps_version_day_idx
  on public.engagement_journey_steps (version_id, day_offset, sort_order);

create table if not exists public.engagement_enrollments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  journey_id      uuid not null references public.engagement_journeys(id) on delete cascade,
  version_id      uuid not null references public.engagement_journey_versions(id) on delete restrict,
  status          public.engagement_enrollment_status not null default 'active',
  enrolled_at     timestamptz not null default now(),
  current_day     int not null default 0,
  last_evaluated_at timestamptz,
  completed_at    timestamptz,
  exit_reason     text,
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create unique index if not exists engagement_enrollments_once_active_uidx
  on public.engagement_enrollments (user_id, journey_id)
  where status = 'active';

create index if not exists engagement_enrollments_active_day_idx
  on public.engagement_enrollments (status, enrolled_at)
  where status = 'active';

-- ── Seed: New User Onboarding ────────────────────────────────

insert into public.engagement_journeys (key, name, description, entry_trigger, duration_days, status)
values (
  'new_user_onboarding',
  'New User Onboarding',
  'Intelligent 14-day onboarding and retention journey for newly registered users.',
  'user.registered',
  14,
  'paused'
)
on conflict (key) do update
set name = excluded.name,
    description = excluded.description,
    updated_at = now();

do $$
declare
  v_journey_id uuid;
  v_version_id uuid;
begin
  select id into v_journey_id from public.engagement_journeys where key = 'new_user_onboarding';

  if not exists (
    select 1 from public.engagement_journey_versions
    where journey_id = v_journey_id and version = 1
  ) then
    insert into public.engagement_journey_versions (journey_id, version, status, config, published_at)
    values (
      v_journey_id,
      1,
      'paused',
      jsonb_build_object(
        'max_engagement_emails', 6,
        'exclude_welcome_from_cap', true,
        'simulation_ready', true
      ),
      null
    )
    returning id into v_version_id;

    insert into public.engagement_journey_steps (version_id, day_offset, key, name, conditions, actions, sort_order)
    values
      (
        v_version_id, 0, 'day_0_welcome', 'Welcome and activation',
        '{"select_by":"intent"}'::jsonb,
        '[{"type":"select_communication","candidates":["WELCOME_HELP_SEEKER","WELCOME_HELPER","WELCOME_GENERAL"],"max":1}]'::jsonb,
        0
      ),
      (
        v_version_id, 1, 'day_1_first_activity', 'First activity check',
        '{"skip_if_activated":true}'::jsonb,
        '[{"type":"select_communication","candidates":["GETTING_STARTED_REMINDER","PROFILE_COMPLETION","ABANDONED_TASK_CREATION","FIRST_ACTION_GUIDANCE"],"max":1}]'::jsonb,
        1
      ),
      (
        v_version_id, 3, 'day_3_opportunities', 'Relevant opportunities',
        '{"skip_if_connected":true}'::jsonb,
        '[{"type":"select_communication","candidates":["RELEVANT_LOCAL_HELPERS","RELEVANT_AVAILABLE_TASKS","TASK_WITHOUT_RESPONSES","OFFER_VISIBILITY_ASSISTANCE","GENERAL_VALUE_DISCOVERY"],"max":1}]'::jsonb,
        2
      ),
      (
        v_version_id, 5, 'day_5_feature_discovery', 'Feature discovery',
        '{}'::jsonb,
        '[{"type":"select_communication","candidates":["DISCOVER_FIND_HELPERS","DISCOVER_CREATE_REQUEST","DISCOVER_HELP_OTHERS","DISCOVER_CREATE_OFFER","DISCOVER_COMMUNITY","DISCOVER_MESSAGING"],"max":1}]'::jsonb,
        3
      ),
      (
        v_version_id, 7, 'day_7_first_week', 'First-week evaluation',
        '{"skip_if_highly_engaged":"optional"}'::jsonb,
        '[{"type":"select_communication","candidates":["FIRST_WEEK_ACTIVATION","FIRST_INTERACTION_GUIDANCE","UNRESOLVED_TASK_ASSISTANCE","HELPER_OPPORTUNITY_DISCOVERY","REPEAT_USAGE_ENCOURAGEMENT","FIRST_WEEK_ACTIVITY_SUMMARY"],"max":1},{"type":"emit_internal_metric","name":"seven_day_activation_report"}]'::jsonb,
        4
      ),
      (
        v_version_id, 10, 'day_10_reengagement', 'Personalised re-engagement',
        '{"skip_if_currently_active":true}'::jsonb,
        '[{"type":"select_communication","candidates":["REDISCOVER_TEBNU","WHATS_NEW_SINCE_LAST_VISIT","RELEVANT_CATEGORY_OPPORTUNITIES","UNRESOLVED_REQUEST_FOLLOWUP","NEW_MATCHING_TASKS"],"max":1}]'::jsonb,
        5
      ),
      (
        v_version_id, 14, 'day_14_final', 'Final onboarding checkpoint',
        '{"skip_if_highly_engaged":true}'::jsonb,
        '[{"type":"select_communication","candidates":["WHAT_YOU_MISSED","PERSONALISED_FEATURE_RECAP","PERSONALISED_LOCAL_UPDATE","ALTERNATIVE_HELP_OPTIONS","HELPER_OPPORTUNITY_SUMMARY","CONTINUE_GETTING_VALUE"],"max":1},{"type":"exit_journey","reason":"journey_completed"}]'::jsonb,
        6
      );
  end if;
end $$;
