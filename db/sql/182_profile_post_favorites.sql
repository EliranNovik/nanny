-- Bookmark profile posts (offers, events, community) separately from likes.

create table if not exists public.profile_post_favorites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  post_id    uuid not null references public.profile_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, post_id)
);

create index if not exists idx_profile_post_favorites_user_id
  on public.profile_post_favorites (user_id);

create index if not exists idx_profile_post_favorites_post_id
  on public.profile_post_favorites (post_id);

comment on table public.profile_post_favorites is
  'A user bookmarks a profile post (Save). Distinct from profile_post_likes (Like).';

alter table public.profile_post_favorites enable row level security;

drop policy if exists profile_post_favorites_select_own on public.profile_post_favorites;
create policy profile_post_favorites_select_own
  on public.profile_post_favorites
  for select
  using (user_id = auth.uid());

drop policy if exists profile_post_favorites_insert_own on public.profile_post_favorites;
create policy profile_post_favorites_insert_own
  on public.profile_post_favorites
  for insert
  with check (user_id = auth.uid());

drop policy if exists profile_post_favorites_delete_own on public.profile_post_favorites;
create policy profile_post_favorites_delete_own
  on public.profile_post_favorites
  for delete
  using (user_id = auth.uid());

-- Keep previously "saved" posts (likes were used as bookmarks).
insert into public.profile_post_favorites (user_id, post_id, created_at)
select user_id, post_id, created_at
from public.profile_post_likes
on conflict (user_id, post_id) do nothing;
