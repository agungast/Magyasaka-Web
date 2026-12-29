-- Pastikan CHECK URL berlaku juga pada tabel project_submissions yang sudah ada
-- (CREATE TABLE IF NOT EXISTS tidak menambah constraint ke tabel lama).
ALTER TABLE public.project_submissions
  DROP CONSTRAINT IF EXISTS project_submissions_repo_url_check;

ALTER TABLE public.project_submissions
  ADD CONSTRAINT project_submissions_repo_url_check
  CHECK (repo_url IS NULL OR repo_url ~* '^https?://');

ALTER TABLE public.project_submissions
  DROP CONSTRAINT IF EXISTS project_submissions_website_url_check;

ALTER TABLE public.project_submissions
  ADD CONSTRAINT project_submissions_website_url_check
  CHECK (website_url IS NULL OR website_url ~* '^https?://');

ALTER TABLE public.project_submissions
  DROP CONSTRAINT IF EXISTS project_submissions_demo_url_check;

ALTER TABLE public.project_submissions
  ADD CONSTRAINT project_submissions_demo_url_check
  CHECK (demo_url IS NULL OR demo_url ~* '^https?://');
