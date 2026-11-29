-- Allow mobile "Leave open" (when_timeframe = not_sure) and volunteer rate type.
-- API CreateJobSchema already accepts these; without this, Postgres rejects the insert.

alter table public.job_requests
  drop constraint if exists job_requests_when_timeframe_check;

alter table public.job_requests
  add constraint job_requests_when_timeframe_check
  check (
    when_timeframe is null
    or when_timeframe in ('now', 'today', 'tomorrow', 'this_week', 'not_sure', 'custom')
  );

alter table public.job_requests
  drop constraint if exists job_requests_budget_rate_type_check;

alter table public.job_requests
  add constraint job_requests_budget_rate_type_check
  check (
    budget_rate_type is null
    or budget_rate_type in ('per_hour', 'fixed', 'volunteer')
  );

comment on column public.job_requests.when_timeframe is
  'Client create flow: now | today | tomorrow | this_week | not_sure | custom';

comment on column public.job_requests.budget_rate_type is
  'Optional budget unit from create flow: per_hour | fixed | volunteer';
