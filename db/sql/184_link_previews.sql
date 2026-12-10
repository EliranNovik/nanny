-- Rich link previews for chat. Written by the API (service role). Clients only read.

create table if not exists public.link_previews (
  url         text primary key,
  title       text,
  description text,
  image       text,
  site_name   text,
  updated_at  timestamptz not null default now()
);

comment on table public.link_previews is
  'Cached rich Open Graph / oEmbed previews for chat URLs. Service role writes; signed-in users can read.';

alter table public.link_previews enable row level security;

drop policy if exists link_previews_select_authenticated on public.link_previews;
create policy link_previews_select_authenticated
  on public.link_previews
  for select
  to authenticated
  using (true);
