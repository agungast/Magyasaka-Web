-- S2-4: view baca publik untuk pencarian/filter di database (PostgREST)
-- agar endpoint publik tidak menarik seluruh tabel ke memori server.
CREATE OR REPLACE VIEW public.projects_public
WITH (security_invoker = true)
AS
SELECT
  p.id, p.nama, p.deskripsi, p.detail, p.thumbnail_url, p.thumb_url,
  p.screenshots, p.repo_url, p.website_url, p.demo_url, p.teknologi,
  p.anggota, p.is_highlighted, p.kategori, p.tanggal_selesai,
  p.created_at, p.updated_at,
  lower(concat_ws(
    ' ',
    p.nama,
    p.deskripsi,
    array_to_string(p.teknologi, ' '),
    array_to_string(p.anggota, ' ')
  )) AS search_text
FROM public.projects p;

GRANT SELECT ON public.projects_public TO anon, authenticated;

CREATE OR REPLACE VIEW public.assignments_public
WITH (security_invoker = true)
AS
SELECT
  a.id, a.judul, a.deskripsi, a.mata_kuliah, a.tipe, a.deadline,
  a.tanggal_ujian, a.ruangan_ujian, a.is_completed, a.created_at,
  CASE
    WHEN a.tipe IN ('uts', 'uas') THEN COALESCE(a.tanggal_ujian, a.deadline)
    ELSE COALESCE(a.deadline, a.tanggal_ujian)
  END AS effective_date
FROM public.assignments a;

GRANT SELECT ON public.assignments_public TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
