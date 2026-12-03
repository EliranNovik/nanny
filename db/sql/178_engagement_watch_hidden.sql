-- ============================================================
-- 178_engagement_watch_hidden.sql
-- Hide videos from the public /watch page without deleting files.
--
-- Run once in Supabase Dashboard → SQL Editor (after 177).
-- ============================================================

create table if not exists public.engagement_watch_hidden (
  video_url   text primary key,
  hidden_by   uuid references public.profiles(id) on delete set null,
  hidden_at   timestamptz not null default now(),
  note        text
);

create index if not exists engagement_watch_hidden_at_idx
  on public.engagement_watch_hidden (hidden_at desc);

comment on table public.engagement_watch_hidden is
  'Videos excluded from the public Tebnu Watch page (files stay in storage).';
