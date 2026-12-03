-- ============================================================
-- 180_engagement_watch_stories.sql
-- Story metadata for Tebnu Stories (/stories/:slug) landings.
--
-- Run once in Supabase Dashboard → SQL Editor (after 179).
-- ============================================================

alter table public.engagement_watch_videos
  add column if not exists slug text,
  add column if not exists description text,
  add column if not exists eyebrow text,
  add column if not exists cta_label text,
  add column if not exists cta_href text,
  add column if not exists category text;

-- Backfill slugs from labels where missing
update public.engagement_watch_videos
set slug = trim(both '-' from lower(
  regexp_replace(
    regexp_replace(coalesce(nullif(trim(label), ''), 'story'), '[^a-zA-Z0-9]+', '-', 'g'),
    '-+',
    '-',
    'g'
  )
))
where slug is null or trim(slug) = '';

-- Uniquify collisions by appending a short id suffix
with ranked as (
  select
    id,
    slug,
    row_number() over (partition by slug order by created_at asc, id asc) as rn
  from public.engagement_watch_videos
  where slug is not null
)
update public.engagement_watch_videos v
set slug = v.slug || '-' || substr(replace(v.id::text, '-', ''), 1, 6)
from ranked r
where v.id = r.id
  and r.rn > 1;

create unique index if not exists engagement_watch_videos_slug_uidx
  on public.engagement_watch_videos (slug)
  where slug is not null and trim(slug) <> '';

comment on column public.engagement_watch_videos.slug is
  'Public path segment for /stories/:slug';
comment on column public.engagement_watch_videos.description is
  'Supporting copy on the story landing page';
comment on column public.engagement_watch_videos.eyebrow is
  'Small eyebrow above the story title (e.g. EVERYDAY LIFE · FEATURED STORY)';
comment on column public.engagement_watch_videos.cta_label is
  'Primary CTA button label';
comment on column public.engagement_watch_videos.cta_href is
  'Primary CTA href (path or absolute URL)';
comment on column public.engagement_watch_videos.category is
  'Optional freeform category tag for future filters';
