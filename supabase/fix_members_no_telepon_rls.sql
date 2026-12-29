-- Fix S1-1: no_telepon tidak boleh bisa dibaca semua authenticated user.
-- anon sudah dibatasi ke kolom aman oleh fix_public_members_columns.sql.
-- authenticated juga dibatasi ke kolom aman; pengurus ambil data admin lewat RPC.

REVOKE SELECT ON public.members FROM authenticated;

GRANT SELECT (id, nim, nama, email, jurusan, angkatan, status, foto_url)
  ON public.members TO authenticated;

-- RPC khusus pengurus untuk halaman admin (butuh no_telepon).
CREATE OR REPLACE FUNCTION public.get_members_admin()
RETURNS SETOF public.members
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM public.members
  WHERE public.is_pengurus()
  ORDER BY nim;
$$;

REVOKE ALL ON FUNCTION public.get_members_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_members_admin() TO authenticated;

NOTIFY pgrst, 'reload schema';
