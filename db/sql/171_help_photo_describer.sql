-- AI worker: turn a help-request photo + category into a short description.
-- Admins set the per-person lifetime cap from Admin → AI Bot → Photo describe.
-- 0 means no limit. Default is 5 uses per user.

create table if not exists public.help_photo_describer_settings (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default true,
  max_uses_per_user integer not null default 5
    check (max_uses_per_user >= 0 and max_uses_per_user <= 500),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.help_photo_describer_settings (id, enabled, max_uses_per_user)
values (1, true, 5)
on conflict (id) do nothing;

alter table public.help_photo_describer_settings enable row level security;

drop policy if exists help_photo_describer_settings_admin_select
  on public.help_photo_describer_settings;
create policy help_photo_describer_settings_admin_select
  on public.help_photo_describer_settings for select
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin = true));

drop policy if exists help_photo_describer_settings_admin_insert
  on public.help_photo_describer_settings;
create policy help_photo_describer_settings_admin_insert
  on public.help_photo_describer_settings for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and is_admin = true));

drop policy if exists help_photo_describer_settings_admin_update
  on public.help_photo_describer_settings;
create policy help_photo_describer_settings_admin_update
  on public.help_photo_describer_settings for update
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin = true))
  with check (exists (select 1 from public.profiles where id = auth.uid() and is_admin = true));

grant select, insert, update on public.help_photo_describer_settings to authenticated;

-- One row per successful description. Counted for the lifetime cap.
create table if not exists public.help_photo_describer_uses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists help_photo_describer_uses_user_id_idx
  on public.help_photo_describer_uses (user_id);

alter table public.help_photo_describer_uses enable row level security;

-- API uses the service role. No client policies on use rows.
revoke all on public.help_photo_describer_uses from authenticated;
grant all on public.help_photo_describer_uses to service_role;
