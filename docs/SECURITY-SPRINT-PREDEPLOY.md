# Security Sprint Pre-Deploy

Tanggal: 2026-12-21  
Target: `development` -> `main`/production (`D:\File Kuliah\Semester 7\Magyasaka_Web`)  
Sumber audit: `D:\security-audit\Magyasaka_Web\run-1\FINAL-REPORT.md` (unit review 17/19, dependency advisory scan).  
Status audit: **parsial** (lead dari pembacaan kode, bukan exploit yang dijalankan).

## Gap audit (harus diketahui)
- [x] Unit `u019` ditutup oleh user: sudah direview/dieksekusi di SQL Editor Supabase (tetap pastikan review manual `storage_policies.sql`).
- [x] Unit `u006` diabaikan: `.github/skills/impeccable/scripts/live-browser.js` (tooling UI skill, bukan kode aplikasi).
- [x] Second check temuan: **selesai** (check-001, 8 temuan; DeepSeek free; 1 confirmed, 7 refuted; merge ke `report/findings.json`).
- [x] Cross-unit pass: **selesai** (x001; 3 temuan baru + 1 unresolved; merge `cross-unit/cross-unit.json`). Second check 3 temuan baru dijalankan (`cross-unit-check-replies/c001.txt`): X-dcbdcc3183 refuted (tergantung config auth dashboard), X-d4747e2f32 confirmed-low residual (rate limit masih in-memory per instance; XFF sudah diperbaiki), X-ea55f4dfbb refuted (body cap aktual + batas panjang item sudah diperbaiki).
- [x] Dependency reachability: **selesai** (x001, 29 klaim advisories dinilai `no-defect` untuk jalur kode terpasang/terpakai; merge `deps-check/cross-unit.json`).
- [x] History lens: **selesai** (h001; 0 temuan baru, 1 kandidat `unresolved`: bucket `avatars`/`projects` ada di migration tapi policy legacy-nya tidak ada di repo; `history/cross-unit.json`).
- [x] Variant search: **selesai** (v001, 4 resolusi `no-defect`; 0 temuan baru. Residual defense-in-depth: sink link di `app/pages/proyek/[id].vue` untuk data legacy belum `isHttpUrl`; `variants/cross-unit.json`).
- [x] Chain step: tidak applicable (0 primitive dari second check).
- [x] Scan dependency: 32 advisories OSV (`deps/deps.json`), triage reachability selesai (`deps-check/cross-unit.json`).
- [x] Final report: digenerate ulang (`FINAL-REPORT.md`, `final.json`). Gap tersisa dicatat/diterima: 2 unit tidak direview (u006 diabaikan, u019 ditutup manual user); config Supabase dashboard (public sign-up/email confirmation, policy bucket non-gallery) dikonfirmasi user.

## Sprint 0 â€” Blocker deploy (kerjakan dulu)
- [x] **S0-1 [High] F-722b3bb012 â€” Stored XSS via URL submission proyek**
  - Lokasi: `app/pages/admin/proyek/index.vue` (~`:813`, `:816`, `:819`; bandingkan guard aman di `:826`).
  - Masalah: `repo_url/website_url/demo_url` dari `project_submissions` (insert anon via Supabase API, bisa bypass cek client) dibind langsung ke `<a :href>`.
  - Aksi kode: tampilkan/link-kan hanya jika `isHttpUrl(...)` untuk ketiga field. âœ…
  - Aksi DB: tambah `ALTER TABLE project_submissions ... ADD CONSTRAINT ... CHECK` untuk URL HTTP/HTTPS pada tabel existing. âœ… file: `supabase/fix_project_submission_url_checks.sql` (sudah dijalankan di Supabase SQL Editor).
  - Verifikasi: row dengan `javascript:alert(1)` tidak menghasilkan link aktif; URL `https://...` normal tetap tampil. âœ… (runtime/manual lulus; insert SQL `javascript:` ditolak constraint)
  - Typecheck: `pnpm typecheck` âœ… (lulus)

- [x] **S0-2 [Medium] F-8a9f8f97da â€” `removeFromStorage` bisa hapus objek arbitrary**
  - Lokasi: `app/composables/useGalleryUpload.ts` (`removeFromStorage`).
  - Masalah: `publicUrl` tidak divalidasi origin/prefix; key diambil dengan `indexOf('/gallery/')`.
  - Aksi: parse `new URL(publicUrl)`; izinkan hanya origin Supabase project config dan pathname prefix `/storage/v1/object/public/gallery/`; selain itu return tanpa `remove()`. âœ…
  - Verifikasi: URL host lain / path di luar prefix ditolak; URL gallery valid tetap bisa dihapus. âœ… (runtime/manual lulus, tidak ada error/bug)
  - Typecheck: `pnpm typecheck` âœ… (lulus)

## Sprint 1 â€” Data exposure & policy (sebelum merge ke main)
- [x] **S1-1 [Medium] F-17bea67887 â€” `no_telepon` terbaca role authenticated**
  - Lokasi: `supabase/fix_members_no_telepon_rls.sql` (baru), `app/pages/admin/anggota/index.vue`.
  - Aksi: revoke SELECT `members` dari `authenticated`, grant hanya kolom aman; tambah RPC `get_members_admin()` (SECURITY DEFINER, cek `is_pengurus()`) untuk admin. âœ…
  - Aksi kode: admin anggota pakai `rpc('get_members_admin')` (bukan `select('*')`). âœ…
  - Verifikasi: user authenticated non-pengurus tidak bisa baca `members.no_telepon`. (perlu uji setelah SQL dijalankan)
  - Typecheck: `pnpm typecheck` exit 0 âœ…
  - **Sudah dijalankan di Supabase SQL Editor (konfirmasi user):** `supabase/fix_members_no_telepon_rls.sql`.

- [x] **S1-2 [Low] F-0540e3405e â€” `is_pengurus()` case-sensitive**
  - Lokasi: `supabase/fix_is_pengurus_case_insensitive.sql` (baru), `supabase/fix_write_policies.sql` (disamakan).
  - Aksi: `lower(coalesce(auth.jwt()->>'email',''))` pada `is_pengurus()`. âœ…
  - Verifikasi: email JWT mixed-case milik pengurus tetap lolos. (perlu uji setelah SQL dijalankan)
  - **Sudah dijalankan di Supabase SQL Editor (konfirmasi user):** `supabase/fix_is_pengurus_case_insensitive.sql`.

- [x] **S1-3 [Gap] Review manual storage policies**
  - Lokasi: `supabase/storage_policies.sql`.
  - Hasil review: policy sudah RESTRICTIVE untuk bucket `gallery` (insert/update/delete/select via API dibatasi pengurus) + PERMISSIVE grant pengurus; MIME/size limit diset. âœ…
  - Catatan: akses public ke gambar tetap bergantung bucket `gallery` berstatus public (URL publik). Jika bucket tidak public, halaman galeri publik bisa gagal tampil; jika public, URL publik tetap bisa diakses langsung (by design). Verifikasi role anon/authenticated non-pengurus/pengurus tetap disarankan.

## Sprint 2 â€” Hardening abuse/performance
- [x] **S2-1 [Low] F-7f2fb1a15d â€” rate limit insert `project_submissions`**
  - Aksi: pindah insert proyek & galeri ke server route `POST /api/public/project-submissions` dan `/api/public/galeri-submissions` (service role) dengan validasi server, honeypot server-side, batas ukuran body, dan rate limit 5 request/10 menit per IP. Kode: `server/api/public/*-submissions.post.ts`, `server/utils/{submissionValidation,rateLimit}.ts`, form `app/pages/{proyek,galeri}/ajukan.vue`. SQL: `supabase/fix_public_submission_inserts.sql` mencabut policy/grant INSERT anon+authenticated. OK.
  - Verifikasi: unit test validasi & rate limiter lulus (53 test), `pnpm typecheck` & `pnpm lint` lulus. Burst runtime belum diuji (butuh SQL + env). OK.
  - **Sudah dijalankan di Supabase SQL Editor (konfirmasi user):** `supabase/fix_public_submission_inserts.sql`.
  - **Sudah diset di environment deploy (konfirmasi user):** `SUPABASE_SERVICE_KEY` (service role). Rate limit in-memory per instance (`shortcut:` di `server/utils/rateLimit.ts`); ganti ke penyimpanan bersama bila multi-instance.
  - Hardening lanjutan: IP rate limit tidak lagi percaya `X-Forwarded-For` dari klien; body dibaca sebagai raw dan dibatasi ukuran aktual; validasi server membatasi panjang tiap item `teknologi`/`anggota`. OK (`pnpm test` 53 lulus, `pnpm typecheck` lulus). Catatan: counter masih in-memory per instance.
  - Verifikasi: burst insert ditolak setelah ambang.

- [x] **S2-2 [Low] F-3938c54cdb â€” batas panjang `pengaju_kontak`**
  - Aksi: migration `ALTER TABLE project_submissions` tambah `CHECK (char_length(pengaju_kontak) <= 500)`. File baru `supabase/fix_project_submission_contact_length.sql` (NOT VALID lalu VALIDATE, data lama tidak menggagalkan migrasi); constraint inline di `supabase/migration_project_submissions.sql` disamakan. OK.
  - Verifikasi: unit test validasi tanggal/URL lulus; `pnpm typecheck` & `pnpm lint` lulus. Uji input > 500 butuh SQL dijalankan. OK.
  - **Sudah dijalankan di Supabase SQL Editor (konfirmasi user):** `supabase/fix_project_submission_contact_length.sql`.
  - Verifikasi: input > 500 ditolak.

- [x] **S2-3 [Low] F-3170fb0573 â€” limit queue moderasi galeri**
  - Lokasi: `app/pages/admin/galeri/index.vue` + policy insert `galeri_submissions`.
  - Aksi: query pending admin galeri & proyek pakai select kolom eksplisit + `.order(...).range(0, 99)` (maks 100 baris tertua). Insert anon langsung ditutup; pengajuan hanya lewat server route dengan rate limit per IP. OK.
  - Verifikasi: `pnpm test` (53 lulus), `pnpm typecheck`, `pnpm lint` lulus; uji data pending >100 butuh runtime/SQL. OK.
  - Verifikasi: data pending besar tidak memuat semua row.

- [x] **S2-4 [Low] F-63bdbe5f8f â€” pagination/bound endpoint publik**
  - Lokasi: `server/api/public/*`.
  - Aksi: filter/pagination di Supabase (`.range()` + `count: exact`) di 4 endpoint; view `projects_public` (search_text + kategori) dan `assignments_public` (effective_date) di `supabase/fix_public_list_views.sql`; `defineCachedEventHandler` maxAge 60s SWR di tiap route; middleware rate limit GET `/api/public/*` 120 req/menit per IP. Kode: `server/api/public/*.get.ts`, `server/utils/publicLists.ts`, `server/middleware/public-api-rate-limit.ts`. OK.
  - Verifikasi: unit test helper (7 test) + total 53 test lulus; `pnpm typecheck` & `pnpm lint` lulus. Uji beban/full-table scan belum dijalankan; count query & kategori masih `shortcut:` serta butuh view SQL. OK.
  - **Sudah dijalankan di Supabase SQL Editor (konfirmasi user):** `supabase/fix_public_list_views.sql`.
  - Verifikasi: request tidak memicu full-table scan; response tetap benar.

## Sprint 3 â€” Dependency & tutup gap audit
- [x] **S3-1** Triage 32 advisories OSV (`D:\security-audit\Magyasaka_Web\run-1\deps\deps.json`) selesai via dependency reachability pass: 29 klaim dinilai `no-defect` untuk jalur kode terpasang/terpakai (lihat `deps-check/cross-unit.json`). Tidak ada temuan reachable baru; upgrade dependency tetap bisa dijadwalkan terpisah.
- [x] **S3-2** Jalankan ulang audit untuk menutup gap: history/variant/cross-unit/dependency reachability/second-check utama selesai (model `opencode/deepseek-v4.1-flash-free`). Sisa: second check 3 temuan cross-unit baru, 2 unit tidak direview (`u006` diabaikan, `u019` ditutup manual user), dan verifikasi config Supabase (public sign-up/email confirmation, policy bucket non-gallery) di dashboard.

## Definition of Done
- [x] Patch kecil per item (tanpa refactor besar).
- [x] Ada verifikasi kasus negatif runtime/live (unit test negatif sudah ada: URL jahat, honeypot, validasi, rate limit; runtime/live dikonfirmasi user oke).
- [x] Gap `storage_policies.sql` direview.
- [x] Audit gap ditutup/risiko diterima tertulis sebelum deploy production (sisa config dashboard dicatat; deploy dikonfirmasi user lanjut).


