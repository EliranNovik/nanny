-- Pilot: Hybrid post-creation matching (embeddings queue, vector columns, recommendation impression/action logs).
-- Note: Intentionally omits HNSW indexes at launch; start with exact queries over the local candidate pool
-- and add HNSW indexes only if query latency measurements justify them.

create extension if not exists vector;

-- 1. Vector embedding columns + source hash (prevents stale background jobs from overwriting newer edits)
alter table public.job_requests
  add column if not exists embedding vector(1536),
  add column if not exists embedding_source_hash text,
  add column if not exists embedding_updated_at timestamptz;

alter table public.profile_posts
  add column if not exists embedding vector(1536),
  add column if not exists embedding_source_hash text,
  add column if not exists embedding_updated_at timestamptz;

alter table public.profiles
  add column if not exists embedding vector(1536),
  add column if not exists embedding_source_hash text,
  add column if not exists embedding_updated_at timestamptz;

-- 2. Retryable background embedding job queue
create table if not exists public.embedding_jobs (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('job_request', 'profile_post', 'profile')),
  entity_id uuid not null,
  source_hash text not null,
  source_text text not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'failed')),
  attempts integer not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_type, entity_id)
);

create index if not exists idx_embedding_jobs_pending
  on public.embedding_jobs (status, next_attempt_at);

alter table public.embedding_jobs enable row level security;

-- 3. Recommendation impression and action log (for pilot evaluation and future LTR)
create table if not exists public.recommendation_logs (
  id uuid primary key default gen_random_uuid(),
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  source_type text not null check (source_type in ('job_request', 'profile_post')),
  source_id uuid not null,
  candidate_type text not null check (candidate_type in ('offer_post', 'helper_profile', 'job_request')),
  candidate_id uuid not null,
  helper_id uuid,
  rank_position integer not null,
  match_source text not null check (match_source in ('explicit_service', 'semantic_only', 'hybrid')),
  score double precision,
  category_matched boolean not null default false,
  semantic_similarity double precision,
  action text,
  action_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_recommendation_logs_source
  on public.recommendation_logs (source_type, source_id, created_at desc);

create index if not exists idx_recommendation_logs_viewer
  on public.recommendation_logs (viewer_id, created_at desc);

alter table public.recommendation_logs enable row level security;

drop policy if exists "Users read own recommendation logs" on public.recommendation_logs;
create policy "Users read own recommendation logs"
  on public.recommendation_logs
  for select
  to authenticated
  using (viewer_id = auth.uid());
