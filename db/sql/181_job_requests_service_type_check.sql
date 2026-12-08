-- Align job_requests.service_type with the live create flow.
-- Postgres was rejecting home_maintenance (and any type added after the old check).
-- Existing rows include cleaning, cooking, nanny, pickup_delivery, other_help, and blanks.

alter table public.job_requests
  drop constraint if exists job_requests_service_type_check;

alter table public.job_requests
  add constraint job_requests_service_type_check
  check (
    service_type is null
    or btrim(service_type) = ''
    or service_type in (
      'cleaning',
      'cooking',
      'pickup_delivery',
      'nanny',
      'home_maintenance',
      'other_help',
      'technical_help'
    )
  );

comment on column public.job_requests.service_type is
  'Create-flow category: cleaning | cooking | pickup_delivery | nanny | home_maintenance | other_help';
