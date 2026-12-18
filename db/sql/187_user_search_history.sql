-- Stores per-user search queries that yielded offers or helper profiles,
-- powering the default "Recent searches" (last 10) list in the main searchbar,
-- scoped by the UI language (`lang`).

create table if not exists public.user_search_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lang text not null default 'en',
  query text not null,
  normalized_query text not null,
  offers_count integer not null default 0,
  profiles_count integer not null default 0,
  last_searched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint user_search_history_user_lang_norm_unique unique (user_id, lang, normalized_query)
);

alter table public.user_search_history
  add column if not exists lang text not null default 'en';

alter table public.user_search_history
  drop constraint if exists user_search_history_user_norm_unique;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_search_history_user_lang_norm_unique'
  ) then
    alter table public.user_search_history
      add constraint user_search_history_user_lang_norm_unique unique (user_id, lang, normalized_query);
  end if;
end $$;

drop index if exists public.idx_user_search_history_user_recent;
create index if not exists idx_user_search_history_user_recent
  on public.user_search_history (user_id, lang, last_searched_at desc);

alter table public.user_search_history enable row level security;

drop policy if exists "user_search_history_select_own" on public.user_search_history;
create policy "user_search_history_select_own"
  on public.user_search_history for select
  using (auth.uid() = user_id);

drop policy if exists "user_search_history_insert_own" on public.user_search_history;
create policy "user_search_history_insert_own"
  on public.user_search_history for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_search_history_update_own" on public.user_search_history;
create policy "user_search_history_update_own"
  on public.user_search_history for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_search_history_delete_own" on public.user_search_history;
create policy "user_search_history_delete_own"
  on public.user_search_history for delete
  using (auth.uid() = user_id);
