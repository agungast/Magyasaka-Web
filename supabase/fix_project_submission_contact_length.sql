-- S2-2: batasi panjang pengaju_kontak yang diisi publik.
-- NOT VALID dulu agar data lama tidak menggagalkan migrasi; data baru selalu dicek.
ALTER TABLE public.project_submissions
  DROP CONSTRAINT IF EXISTS project_submissions_pengaju_kontak_length;

ALTER TABLE public.project_submissions
  ADD CONSTRAINT project_submissions_pengaju_kontak_length
  CHECK (pengaju_kontak IS NULL OR char_length(pengaju_kontak) <= 500) NOT VALID;

DO $$
BEGIN
  ALTER TABLE public.project_submissions
    VALIDATE CONSTRAINT project_submissions_pengaju_kontak_length;
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'Constraint panjang pengaju_kontak tetap NOT VALID: ada data lama > 500 karakter.';
END $$;

NOTIFY pgrst, 'reload schema';
