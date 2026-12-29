-- Fix S1-2: samakan perilaku is_pengurus() dengan is_bendahara() (case-insensitive).
CREATE OR REPLACE FUNCTION public.is_pengurus()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT lower(coalesce(auth.jwt()->>'email', '')) IN (
    'admin1@magyasaka.co.id',
    'ketua@magyasaka.co.id',
    'sekretaris1@magyasaka.co.id',
    'sekretaris2@magyasaka.co.id',
    'bendahara1@magyasaka.co.id',
    'bendahara2@magyasaka.co.id'
  );
$$;

NOTIFY pgrst, 'reload schema';
