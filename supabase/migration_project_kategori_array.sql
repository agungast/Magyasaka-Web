-- Kategori proyek bisa lebih dari satu (array).
-- Jalankan di Supabase sebelum deploy frontend. Data lama dibungkus jadi array.
DO $$
BEGIN
  IF (
    SELECT data_type
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'projects' AND column_name = 'kategori'
  ) = 'text' THEN
    ALTER TABLE public.projects ALTER COLUMN kategori DROP DEFAULT;
    ALTER TABLE public.projects
      ALTER COLUMN kategori TYPE TEXT[]
      USING CASE
        WHEN kategori IS NULL OR kategori = '' THEN ARRAY[]::TEXT[]
        ELSE ARRAY[kategori]
      END;
  END IF;
END $$;

ALTER TABLE public.projects
  ALTER COLUMN kategori SET DEFAULT ARRAY['akademik'];
