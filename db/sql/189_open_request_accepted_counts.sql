-- Public read-only count of accepted helpers per open job_request (for /browse-requests).
create or replace function public.get_open_request_accepted_counts(p_job_ids uuid[])
returns table (job_id uuid, accepted_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    jc.job_id,
    count(distinct jc.freelancer_id)::bigint as accepted_count
  from public.job_confirmations jc
  where jc.job_id = any(p_job_ids)
    and jc.status = 'available'
  group by jc.job_id;
$$;

grant execute on function public.get_open_request_accepted_counts(uuid[]) to anon, authenticated;
