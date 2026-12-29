-- S2-1 / S2-3: pengajuan publik hanya lewat server route (service role)
-- yang memvalidasi input dan membatasi laju per IP.
-- Setelah file ini dijalankan, insert langsung anon/authenticated ditolak.
DROP POLICY IF EXISTS "Public insert pengajuan" ON public.project_submissions;
DROP POLICY IF EXISTS "Public insert pengajuan galeri" ON public.galeri_submissions;

REVOKE INSERT ON public.project_submissions FROM anon, authenticated;
REVOKE INSERT ON public.galeri_submissions FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
