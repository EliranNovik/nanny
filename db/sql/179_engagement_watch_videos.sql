-- ============================================================
-- 179_engagement_watch_videos.sql
-- Curated videos added to the public /watch (Tebnu Newsletter) page.
--
-- Run once in Supabase Dashboard → SQL Editor (after 178).
-- ============================================================

create table if not exists public.engagement_watch_videos (
  id           uuid primary key default gen_random_uuid(),
  video_url    text not null unique,
  label        text not null default 'Watch video',
  poster_url   text,
  sort_order   int not null default 0,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists engagement_watch_videos_sort_idx
  on public.engagement_watch_videos (sort_order asc, created_at desc);

comment on table public.engagement_watch_videos is
  'Videos admins add to the Tebnu Newsletter /watch page.';
