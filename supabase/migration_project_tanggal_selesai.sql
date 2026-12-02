-- Sprint 5: tanggal selesai proyek untuk filter rentang tanggal.
-- Jalankan di Supabase sebelum deploy frontend. Proyek lama boleh NULL karena
-- created_at bukan tanggal selesai.
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS tanggal_selesai DATE;
