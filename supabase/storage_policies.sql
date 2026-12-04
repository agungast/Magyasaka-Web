-- ============================================================
-- Storage policy bucket `gallery`
-- Jalankan di Supabase Dashboard -> SQL Editor.
-- Baca `supabase/STORAGE-POLICIES.md` sebelum menjalankan.
-- ============================================================
-- Proyek Supabase ini punya bucket lain selain `gallery`, jadi script
-- TIDAK menghapus policy yang sudah ada. Policy lama untuk bucket lain
-- tetap utuh.
--
-- Caranya: tambah RESTRICTIVE policy khusus baris `bucket_id = 'gallery'`.
-- Di PostgreSQL, restrictive policy digabung dengan AND terhadap policy
-- permissive yang sudah ada. Artinya, walau ada policy lama yang terlalu
-- longgar, akses ke gallery tetap wajib lolos `public.is_pengurus()`.
--
-- Prasyarat: fungsi public.is_pengurus() sudah ada
-- (jalankan `supabase/fix_write_policies.sql` lebih dulu).

-- Inventaris (opsional, jalankan manual kalau ingin melihat kondisi awal):
-- select id, public, file_size_limit, allowed_mime_types
-- from storage.buckets order by id;
--
-- select policyname, cmd, roles, qual, with_check
-- from pg_policies
-- where schemaname = 'storage' and tablename = 'objects'
-- order by policyname;

-- ============================================================
-- 1. RESTRICTIVE: kunci baris gallery untuk non-pengurus
-- ============================================================
-- Hanya policy buatan script ini yang di-drop, supaya aman dijalankan ulang.
drop policy if exists "Batasi gallery select" on storage.objects;
drop policy if exists "Batasi gallery insert" on storage.objects;
drop policy if exists "Batasi gallery update" on storage.objects;
drop policy if exists "Batasi gallery delete" on storage.objects;

create policy "Batasi gallery select"
on storage.objects as restrictive for select to public
using (bucket_id <> 'gallery' or public.is_pengurus());

create policy "Batasi gallery insert"
on storage.objects as restrictive for insert to public
with check (bucket_id <> 'gallery' or public.is_pengurus());

create policy "Batasi gallery update"
on storage.objects as restrictive for update to public
using (bucket_id <> 'gallery' or public.is_pengurus())
with check (bucket_id <> 'gallery' or public.is_pengurus());

create policy "Batasi gallery delete"
on storage.objects as restrictive for delete to public
using (bucket_id <> 'gallery' or public.is_pengurus());

-- ============================================================
-- 2. PERMISSIVE: pastikan pengurus tetap punya akses
-- ============================================================
-- Restrictive policy tidak memberi akses; ia hanya membatasi. Policy
-- permissive ini yang memberi izin eksplisit untuk pengurus.
drop policy if exists "Pengurus read gallery" on storage.objects;
drop policy if exists "Pengurus insert gallery" on storage.objects;
drop policy if exists "Pengurus update gallery" on storage.objects;
drop policy if exists "Pengurus delete gallery" on storage.objects;

create policy "Pengurus read gallery"
on storage.objects for select to authenticated
using (bucket_id = 'gallery' and public.is_pengurus());

create policy "Pengurus insert gallery"
on storage.objects for insert to authenticated
with check (bucket_id = 'gallery' and public.is_pengurus());

create policy "Pengurus update gallery"
on storage.objects for update to authenticated
using (bucket_id = 'gallery' and public.is_pengurus())
with check (bucket_id = 'gallery' and public.is_pengurus());

create policy "Pengurus delete gallery"
on storage.objects for delete to authenticated
using (bucket_id = 'gallery' and public.is_pengurus());

-- ============================================================
-- 3. Batas file dan MIME di level bucket
-- ============================================================
-- 200 MB = batas video; foto tetap dibatasi 20 MB di client.
update storage.buckets
set file_size_limit = 209715200,
    allowed_mime_types = array[
      'image/webp', 'image/jpeg', 'image/png',
      'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'video/ogg'
    ]::text[]
where id = 'gallery';

-- ============================================================
-- VERIFIKASI
-- 1. Anon: list bucket dan upload harus ditolak.
-- 2. Akun authenticated non-pengurus: upload/delete harus ditolak.
-- 3. Pengurus: upload/delete berhasil; halaman publik tetap menampilkan gambar.
-- Detail langkah ada di `supabase/STORAGE-POLICIES.md`.
-- ============================================================
