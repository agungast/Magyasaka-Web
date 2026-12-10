-- ============================================================
-- Antrean pengajuan galeri dari publik
-- Jalankan di Supabase Dashboard → SQL Editor → Paste & Run
-- ============================================================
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

CREATE TABLE IF NOT EXISTS public.galeri_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nama TEXT NOT NULL CHECK (char_length(nama) BETWEEN 3 AND 120),
  deskripsi TEXT CHECK (deskripsi IS NULL OR char_length(deskripsi) <= 600),
  tanggal_kegiatan DATE,
  media_urls TEXT[] NOT NULL DEFAULT '{}'::TEXT[]
    CHECK (array_length(media_urls, 1) <= 10)
    CHECK (public.http_url_array_ok(media_urls)),
  pengaju_nama TEXT NOT NULL CHECK (char_length(pengaju_nama) BETWEEN 2 AND 120),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'diterima', 'ditolak')),
  album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL,
  catatan_admin TEXT CHECK (catatan_admin IS NULL OR char_length(catatan_admin) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

ALTER TABLE public.galeri_submissions ENABLE ROW LEVEL SECURITY;

-- Publik hanya boleh mengirim pengajuan baru berstatus pending.
DROP POLICY IF EXISTS "Public insert pengajuan galeri" ON public.galeri_submissions;
CREATE POLICY "Public insert pengajuan galeri"
  ON public.galeri_submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND album_id IS NULL
    AND reviewed_at IS NULL
    AND catatan_admin IS NULL
  );

-- Daftar dan isi pengajuan hanya untuk pengurus.
DROP POLICY IF EXISTS "Pengurus read pengajuan galeri" ON public.galeri_submissions;
CREATE POLICY "Pengurus read pengajuan galeri"
  ON public.galeri_submissions FOR SELECT
  TO authenticated
  USING (public.is_pengurus());

DROP POLICY IF EXISTS "Pengurus update pengajuan galeri" ON public.galeri_submissions;
CREATE POLICY "Pengurus update pengajuan galeri"
  ON public.galeri_submissions FOR UPDATE
  TO authenticated
  USING (public.is_pengurus())
  WITH CHECK (public.is_pengurus());

DROP POLICY IF EXISTS "Pengurus delete pengajuan galeri" ON public.galeri_submissions;
CREATE POLICY "Pengurus delete pengajuan galeri"
  ON public.galeri_submissions FOR DELETE
  TO authenticated
  USING (public.is_pengurus());

NOTIFY pgrst, 'reload schema';
