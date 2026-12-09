-- Include budget_rate_type on the public match summary so incoming-request
-- toasts can show ₪ /hr vs fixed when a request has a budget.

drop function if exists public.get_job_request_public_summary_for_match(uuid);
create or replace function public.get_job_request_public_summary_for_match(p_job_id uuid)
returns table (
  id uuid,
  client_id uuid,
  service_type text,
  location_city text,
  location_lat double precision,
  location_lng double precision,
  start_at timestamptz,
  created_at timestamptz,
  shift_hours text,
  time_duration text,
  care_frequency text,
  service_details jsonb,
  notes text,
  budget_min int,
  budget_max int,
  budget_rate_type text
)
language sql
security definer
set search_path = public
stable
as $$
  select
    jr.id,
    jr.client_id,
    coalesce(nullif(trim(jr.service_type::text), ''), 'other_help') as service_type,
    jr.location_city,
    coalesce(jr.location_lat::double precision, p.location_lat::double precision) as location_lat,
    coalesce(jr.location_lng::double precision, p.location_lng::double precision) as location_lng,
    jr.start_at,
    jr.created_at,
    jr.shift_hours,
    jr.time_duration,
    jr.care_frequency,
    coalesce(jr.service_details::jsonb, '{}'::jsonb) as service_details,
    jr.notes,
    jr.budget_min,
    jr.budget_max,
    jr.budget_rate_type::text as budget_rate_type
  from public.job_requests jr
  inner join public.profiles p on p.id = jr.client_id
  where jr.id = p_job_id
    and jr.status::text in ('ready', 'notifying', 'confirmations_closed')
    and not public.profile_is_banned(jr.client_id);
$$;

comment on function public.get_job_request_public_summary_for_match(uuid) is
  'Public match summary for a job request, including budget and rate type.';

grant execute on function public.get_job_request_public_summary_for_match(uuid) to anon, authenticated;
