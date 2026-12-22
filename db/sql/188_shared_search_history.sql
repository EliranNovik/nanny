-- Share recent successful searches across all users (signed-in and guests),
-- while filtering out short/cut-off prefix fragments.

alter table public.user_search_history
  alter column user_id drop not null;

create unique index if not exists user_search_history_guest_lang_norm_unique
  on public.user_search_history (lang, normalized_query)
  where user_id is null;

create index if not exists idx_user_search_history_lang_recent
  on public.user_search_history (lang, last_searched_at desc);

create or replace function public.record_community_search(
  p_lang text,
  p_query text,
  p_offers_count integer,
  p_profiles_count integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_lang text := coalesce(nullif(split_part(lower(trim(coalesce(p_lang, 'en'))), '-', 1), ''), 'en');
  v_query text := trim(coalesce(p_query, ''));
  v_norm text;
begin
  if char_length(v_query) < 3 then
    return;
  end if;
  if coalesce(p_offers_count, 0) <= 0 and coalesce(p_profiles_count, 0) <= 0 then
    return;
  end if;

  v_norm := regexp_replace(lower(v_query), '\s+', ' ', 'g');

  if v_uid is not null then
    delete from public.user_search_history
    where user_id = v_uid
      and lang = v_lang
      and normalized_query <> v_norm
      and v_norm like normalized_query || '%'
      and last_searched_at > now() - interval '10 minutes';

    insert into public.user_search_history (
      user_id,
      lang,
      query,
      normalized_query,
      offers_count,
      profiles_count,
      last_searched_at
    )
    values (
      v_uid,
      v_lang,
      v_query,
      v_norm,
      coalesce(p_offers_count, 0),
      coalesce(p_profiles_count, 0),
      now()
    )
    on conflict (user_id, lang, normalized_query)
    do update set
      query = excluded.query,
      offers_count = excluded.offers_count,
      profiles_count = excluded.profiles_count,
      last_searched_at = excluded.last_searched_at;
  else
    delete from public.user_search_history
    where user_id is null
      and lang = v_lang
      and normalized_query <> v_norm
      and v_norm like normalized_query || '%'
      and last_searched_at > now() - interval '10 minutes';

    insert into public.user_search_history (
      user_id,
      lang,
      query,
      normalized_query,
      offers_count,
      profiles_count,
      last_searched_at
    )
    values (
      null,
      v_lang,
      v_query,
      v_norm,
      coalesce(p_offers_count, 0),
      coalesce(p_profiles_count, 0),
      now()
    )
    on conflict (lang, normalized_query) where user_id is null
    do update set
      query = excluded.query,
      offers_count = excluded.offers_count,
      profiles_count = excluded.profiles_count,
      last_searched_at = excluded.last_searched_at;
  end if;
end;
$$;

grant execute on function public.record_community_search(text, text, integer, integer)
  to anon, authenticated;

create or replace function public.get_recent_community_searches(
  p_lang text default 'en',
  p_limit integer default 10
)
returns table (
  id uuid,
  query text,
  lang text,
  offers_count integer,
  profiles_count integer,
  last_searched_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  with params as (
    select
      coalesce(nullif(split_part(lower(trim(coalesce(p_lang, 'en'))), '-', 1), ''), 'en') as v_lang,
      least(greatest(coalesce(p_limit, 10), 1), 20) as v_limit
  ),
  dedup as (
    select distinct on (h.normalized_query)
      h.id,
      h.query,
      h.normalized_query,
      h.lang,
      h.offers_count,
      h.profiles_count,
      h.last_searched_at
    from public.user_search_history h
    cross join params p
    where h.lang = p.v_lang
      and char_length(trim(h.query)) >= 3
      and (h.offers_count > 0 or h.profiles_count > 0)
    order by h.normalized_query, h.last_searched_at desc
  ),
  recent_pool as (
    select *
    from dedup
    order by last_searched_at desc
    limit 40
  )
  select
    r.id,
    r.query,
    r.lang,
    r.offers_count,
    r.profiles_count,
    r.last_searched_at
  from recent_pool r
  cross join params p
  where not exists (
    select 1
    from recent_pool longer
    where longer.normalized_query <> r.normalized_query
      and char_length(longer.normalized_query) > char_length(r.normalized_query)
      and longer.normalized_query like r.normalized_query || '%'
  )
  order by r.last_searched_at desc
  limit (select v_limit from params);
$$;

grant execute on function public.get_recent_community_searches(text, integer)
  to anon, authenticated;
