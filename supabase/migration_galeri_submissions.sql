-- ============================================================
-- Antrean pengajuan galeri dari publik
-- Jalankan di Supabase Dashboard → SQL Editor → Paste & Run
-- ============================================================
-- Prasyarat: public.is_pengurus() dari supabase/fix_write_policies.sql.

CREATE OR REPLACE FUNCTION public.google_drive_url_array_ok(urls TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM unnest(urls) AS u(url)
    WHERE url IS NULL OR url !~* '^https://(www\.)?drive\.google\.com(/|$)'
  )
$$;

CREATE TABLE IF NOT EXISTS public.galeri_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nama TEXT NOT NULL CHECK (char_length(nama) BETWEEN 3 AND 120),
  deskripsi TEXT CHECK (deskripsi IS NULL OR char_length(deskripsi) <= 600),
  tanggal_kegiatan DATE,
  media_method TEXT NOT NULL DEFAULT 'drive',
  media_urls TEXT[] NOT NULL,
  pengaju_nama TEXT NOT NULL CHECK (char_length(pengaju_nama) BETWEEN 2 AND 120),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'diterima', 'ditolak')),
  album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL,
  -- Diisi pengaju saat memilih "Tambahkan ke Album yang Ada".
  existing_album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL,
  catatan_admin TEXT CHECK (catatan_admin IS NULL OR char_length(catatan_admin) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

-- Cara kirim media: link Google Drive (wajib 1-10) atau via WhatsApp ke Agung.
-- Blok ini aman dijalankan ulang, termasuk untuk tabel versi lama.
ALTER TABLE public.galeri_submissions
  ADD COLUMN IF NOT EXISTS media_method TEXT NOT NULL DEFAULT 'drive';
ALTER TABLE public.galeri_submissions
  ADD COLUMN IF NOT EXISTS existing_album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL;
ALTER TABLE public.galeri_submissions ALTER COLUMN media_urls DROP DEFAULT;
ALTER TABLE public.galeri_submissions
  DROP CONSTRAINT IF EXISTS galeri_submissions_media_urls_check,
  DROP CONSTRAINT IF EXISTS galeri_submissions_media_urls_check1,
  DROP CONSTRAINT IF EXISTS galeri_submissions_media_count,
  DROP CONSTRAINT IF EXISTS galeri_submissions_media_drive,
  DROP CONSTRAINT IF EXISTS galeri_submissions_media_method_check,
  DROP CONSTRAINT IF EXISTS galeri_submissions_media_payload_check;
ALTER TABLE public.galeri_submissions
  ADD CONSTRAINT galeri_submissions_media_method_check
    CHECK (media_method IN ('drive', 'whatsapp')) NOT VALID,
  ADD CONSTRAINT galeri_submissions_media_payload_check
    CHECK (
      (media_method = 'whatsapp' AND cardinality(media_urls) = 0)
      OR (
        media_method = 'drive'
        AND cardinality(media_urls) BETWEEN 1 AND 10
        AND public.google_drive_url_array_ok(media_urls)
      )
    ) NOT VALID;

-- Data baru selalu dicek; baris lama yang tidak valid tidak menghalangi migrasi.
DO $$
BEGIN
  ALTER TABLE public.galeri_submissions VALIDATE CONSTRAINT galeri_submissions_media_method_check;
  ALTER TABLE public.galeri_submissions VALIDATE CONSTRAINT galeri_submissions_media_payload_check;
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'Constraint media tetap NOT VALID: ada pengajuan lama dengan media kosong/bukan Google Drive.';
END $$;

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
