-- ============================================================
-- Antrean pengajuan proyek dari publik
-- Jalankan di Supabase Dashboard → SQL Editor → Paste & Run
-- ============================================================
-- Pengajuan TIDAK masuk ke tabel projects. Admin menyalinnya menjadi
-- proyek lewat panel admin, lalu baris di sini ditandai diterima/ditolak.
-- Prasyarat: public.is_pengurus() dari supabase/fix_write_policies.sql.

CREATE OR REPLACE FUNCTION public.http_url_array_ok(urls TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM unnest(urls) AS u(url)
    WHERE url IS NULL OR url !~* '^https?://'
  )
$$;

CREATE TABLE IF NOT EXISTS public.project_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nama TEXT NOT NULL CHECK (char_length(nama) BETWEEN 3 AND 120),
  kategori TEXT[] NOT NULL DEFAULT ARRAY['akademik']::TEXT[]
    CHECK (array_length(kategori, 1) <= 10),
  deskripsi TEXT NOT NULL CHECK (char_length(deskripsi) BETWEEN 10 AND 600),
  detail TEXT CHECK (detail IS NULL OR char_length(detail) <= 5000),
  teknologi TEXT[] NOT NULL DEFAULT '{}'::TEXT[]
    CHECK (array_length(teknologi, 1) <= 30),
  anggota TEXT[] NOT NULL DEFAULT '{}'::TEXT[]
    CHECK (array_length(anggota, 1) <= 30),
  repo_url TEXT CHECK (repo_url IS NULL OR repo_url ~* '^https?://'),
  website_url TEXT CHECK (website_url IS NULL OR website_url ~* '^https?://'),
  demo_url TEXT CHECK (demo_url IS NULL OR demo_url ~* '^https?://'),
  media_urls TEXT[] NOT NULL DEFAULT '{}'::TEXT[]
    CHECK (array_length(media_urls, 1) <= 10),
  tanggal_selesai DATE,
  pengaju_nama TEXT NOT NULL CHECK (char_length(pengaju_nama) BETWEEN 2 AND 120),
  -- Kontak tidak diwajibkan dari form; admin memakai kontak WA/email yang sudah ada.
  pengaju_kontak TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'diterima', 'ditolak')),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  catatan_admin TEXT CHECK (catatan_admin IS NULL OR char_length(catatan_admin) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

-- Amankan bila tabel versi awal sudah terlanjur dibuat tanpa kolom media.
ALTER TABLE public.project_submissions
  ADD COLUMN IF NOT EXISTS media_urls TEXT[] NOT NULL DEFAULT '{}'::TEXT[]
    CHECK (array_length(media_urls, 1) <= 10);

-- Amankan bila kolom media sudah ada; cegah link berbahaya dari insert langsung.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.project_submissions'::regclass
      AND conname = 'project_submissions_media_urls_http'
  ) THEN
    ALTER TABLE public.project_submissions
      ADD CONSTRAINT project_submissions_media_urls_http
      CHECK (public.http_url_array_ok(media_urls));
  END IF;
END $$;

-- Kontak pengaju opsional; form hanya meminta nama.
ALTER TABLE public.project_submissions ALTER COLUMN pengaju_kontak DROP NOT NULL;
ALTER TABLE public.project_submissions
  DROP CONSTRAINT IF EXISTS project_submissions_pengaju_kontak_check;

ALTER TABLE public.project_submissions ENABLE ROW LEVEL SECURITY;

-- Publik hanya boleh mengirim pengajuan baru berstatus pending.
DROP POLICY IF EXISTS "Public insert pengajuan" ON public.project_submissions;
CREATE POLICY "Public insert pengajuan"
  ON public.project_submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND project_id IS NULL
    AND reviewed_at IS NULL
    AND catatan_admin IS NULL
  );

-- Daftar dan isi pengajuan hanya untuk pengurus.
DROP POLICY IF EXISTS "Pengurus read pengajuan" ON public.project_submissions;
CREATE POLICY "Pengurus read pengajuan"
  ON public.project_submissions FOR SELECT
  TO authenticated
  USING (public.is_pengurus());

DROP POLICY IF EXISTS "Pengurus update pengajuan" ON public.project_submissions;
CREATE POLICY "Pengurus update pengajuan"
  ON public.project_submissions FOR UPDATE
  TO authenticated
  USING (public.is_pengurus())
  WITH CHECK (public.is_pengurus());

DROP POLICY IF EXISTS "Pengurus delete pengajuan" ON public.project_submissions;
CREATE POLICY "Pengurus delete pengajuan"
  ON public.project_submissions FOR DELETE
  TO authenticated
  USING (public.is_pengurus());
