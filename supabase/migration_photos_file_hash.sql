-- Tambah kolom file_hash ke tabel photos untuk deteksi duplikat.
-- Hash adalah SHA-256 dari konten file (hex string, 64 karakter).
-- Jalankan di Supabase Dashboard → SQL Editor.

ALTER TABLE public.photos
  ADD COLUMN IF NOT EXISTS file_hash text;

-- Index untuk mempercepat pengecekan duplikat per album
CREATE INDEX IF NOT EXISTS photos_album_id_file_hash_idx
  ON public.photos (album_id, file_hash)
  WHERE file_hash IS NOT NULL;
