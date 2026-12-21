-- ============================================================
-- Transparansi dana kas Magyasaka
-- Jalankan di Supabase Dashboard → SQL Editor → Paste & Run
-- ============================================================
-- Publik boleh membaca transaksi (transparansi).
-- Hanya bendahara (allowlist di bawah) yang boleh menambah/mengubah/menghapus.

CREATE OR REPLACE FUNCTION public.is_bendahara()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT lower(coalesce(auth.jwt()->>'email', '')) IN (
    'bendahara1@magyasaka.co.id',
    'bendahara2@magyasaka.co.id'
  );
$$;

CREATE TABLE IF NOT EXISTS public.kas_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tanggal DATE NOT NULL,
  tipe TEXT NOT NULL CHECK (tipe IN ('masuk', 'keluar')),
  kategori TEXT NOT NULL CHECK (char_length(btrim(kategori)) BETWEEN 1 AND 50),
  keterangan TEXT NOT NULL CHECK (char_length(btrim(keterangan)) BETWEEN 1 AND 500),
  nominal BIGINT NOT NULL CHECK (nominal > 0 AND nominal <= 1000000000000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.kas_transactions ENABLE ROW LEVEL SECURITY;

-- Transparansi publik: siapa pun (termasuk anon) boleh membaca.
DROP POLICY IF EXISTS "Public read kas" ON public.kas_transactions;
CREATE POLICY "Public read kas"
  ON public.kas_transactions FOR SELECT
  USING (true);

-- Tulis khusus bendahara; pengurus lain tetap ditolak RLS.
DROP POLICY IF EXISTS "Bendahara insert kas" ON public.kas_transactions;
CREATE POLICY "Bendahara insert kas"
  ON public.kas_transactions FOR INSERT
  WITH CHECK (public.is_bendahara());

DROP POLICY IF EXISTS "Bendahara update kas" ON public.kas_transactions;
CREATE POLICY "Bendahara update kas"
  ON public.kas_transactions FOR UPDATE
  USING (public.is_bendahara())
  WITH CHECK (public.is_bendahara());

DROP POLICY IF EXISTS "Bendahara delete kas" ON public.kas_transactions;
CREATE POLICY "Bendahara delete kas"
  ON public.kas_transactions FOR DELETE
  USING (public.is_bendahara());

NOTIFY pgrst, 'reload schema';
