-- Sprint 2: thumbnail generated client-side on upload.
-- Opsi B dipilih karena Supabase Image Transformation FeatureNotEnabled.
alter table public.photos add column if not exists thumb_url text;
alter table public.projects add column if not exists thumb_url text;
alter table public.albums add column if not exists cover_thumb_url text;

-- Existing rows remain valid: nullable thumbnail columns; UI falls back to url / thumbnail_url.
