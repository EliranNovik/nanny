-- 176_engagement_email_assets_bucket.sql
-- Public storage for images embedded in engagement email templates.
-- Run in Supabase → SQL Editor after 175.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'engagement-email-assets',
  'engagement-email-assets',
  true,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Service role / admin API uploads; public read for email clients.
drop policy if exists "engagement_email_assets_public_read" on storage.objects;
create policy "engagement_email_assets_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'engagement-email-assets');
