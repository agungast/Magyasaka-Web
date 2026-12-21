# Security Sprint Pre-Deploy

Tanggal: 2026-12-21  
Target: `development` -> `main`/production (`D:\File Kuliah\Semester 7\Magyasaka_Web`)  
Sumber audit: `D:\security-audit\Magyasaka_Web\run-1\FINAL-REPORT.md` (unit review 17/19, dependency advisory scan).  
Status audit: **parsial** (lead dari pembacaan kode, bukan exploit yang dijalankan).

## Gap audit (harus diketahui)
- [ ] Unit `u019` belum tereview: `supabase/migration_project_tanggal_selesai.sql`, `supabase/migration_semester.sql`, `supabase/storage_policies.sql` (**review manual wajib**, terutama storage policies).
- [ ] Unit `u006` belum tereview: `.github/skills/impeccable/scripts/live-browser.js` (tooling, risiko rendah).
- [ ] Belum selesai: second check temuan, cross-unit pass, dependency reachability, history/variant/chain.
- [ ] Scan dependency: 32 advisories OSV ditemukan (`deps/deps.json`), belum triage reachability.

## Sprint 0 — Blocker deploy (kerjakan dulu)
- [ ] **S0-1 [High] F-722b3bb012 — Stored XSS via URL submission proyek**
  - Lokasi: `app/pages/admin/proyek/index.vue` (~`:813`, `:816`, `:819`; bandingkan guard aman di `:826`).
  - Masalah: `repo_url/website_url/demo_url` dari `project_submissions` (insert anon via Supabase API, bisa bypass cek client) dibind langsung ke `<a :href>`.
  - Aksi kode: tampilkan/link-kan hanya jika `isHttpUrl(...)` untuk ketiga field.
  - Aksi DB: tambah `ALTER TABLE project_submissions ... ADD CONSTRAINT ... CHECK` untuk URL HTTP/HTTPS pada tabel existing (jangan andalkan `CREATE TABLE IF NOT EXISTS` saja).
  - Verifikasi: row dengan `javascript:alert(1)` tidak menghasilkan link aktif; URL `https://...` normal tetap tampil.

- [ ] **S0-2 [Medium] F-8a9f8f97da — `removeFromStorage` bisa hapus objek arbitrary**
  - Lokasi: `app/pages/admin/proyek/index.vue` (`removeFromStorage`).
  - Masalah: `publicUrl` tidak divalidasi origin/prefix; key diambil dengan `indexOf('/gallery/')`.
  - Aksi: parse `new URL(publicUrl)`; izinkan hanya origin Supabase project config dan pathname prefix `/storage/v1/object/public/gallery/`; selain itu return tanpa `remove()`.
  - Verifikasi: URL host lain / path di luar prefix ditolak; URL gallery valid tetap bisa dihapus.

## Sprint 1 — Data exposure & policy (sebelum merge ke main)
- [ ] **S1-1 [Medium] F-17bea67887 — `no_telepon` terbaca role authenticated**
  - Lokasi: `supabase/fix_public_members_columns.sql` (+ migration baru jika perlu).
  - Aksi: cabut SELECT sensitif dari `authenticated` / batasi kolom non-sensitif; akses penuh hanya pengurus (RLS/fungsi).
  - Verifikasi: user authenticated non-pengurus tidak bisa baca `members.no_telepon`.

- [ ] **S1-2 [Low] F-0540e3405e — `is_pengurus()` case-sensitive**
  - Lokasi: fungsi SQL `public.is_pengurus()` (file migration/fix terkait).
  - Aksi: gunakan `lower(coalesce(auth.jwt()->>'email',''))` dan bandingkan dengan email lowercase; samakan dengan `is_bendahara()`.
  - Verifikasi: email JWT mixed-case milik pengurus tetap lolos.

- [ ] **S1-3 [Gap] Review manual storage policies**
  - Lokasi: `supabase/storage_policies.sql` (dan policy bucket terkait).
  - Fokus: siapa boleh upload/read/delete pada bucket `gallery`/bucket lain; path prefix; anon vs authenticated vs pengurus.
  - Verifikasi: uji policy per role (anon, authenticated non-pengurus, pengurus).

## Sprint 2 — Hardening abuse/performance
- [ ] **S2-1 [Low] F-7f2fb1a15d — rate limit insert `project_submissions`**
  - Aksi: pindah insert ke server route/edge function dengan limit per IP/session + validasi honeypot server-side; atau limit di edge/proxy Supabase.
  - Verifikasi: burst insert ditolak setelah ambang.

- [ ] **S2-2 [Low] F-3938c54cdb — batas panjang `pengaju_kontak`**
  - Aksi: migration `ALTER TABLE project_submissions` tambah `CHECK (char_length(pengaju_kontak) <= 500)`.
  - Verifikasi: input > 500 ditolak.

- [ ] **S2-3 [Low] F-3170fb0573 — limit queue moderasi galeri**
  - Lokasi: `app/pages/admin/galeri/index.vue` + policy insert `galeri_submissions`.
  - Aksi: query pending pakai `.range()/limit` + select kolom eksplisit; tambah cap/rate limit insert anon.
  - Verifikasi: data pending besar tidak memuat semua row.

- [ ] **S2-4 [Low] F-63bdbe5f8f — pagination/bound endpoint publik**
  - Lokasi: `server/api/public/*`.
  - Aksi: filter/pagination di Supabase (`.range()`, count) + cache/rate limit route.
  - Verifikasi: request tidak memicu full-table scan; response tetap benar.

## Sprint 3 — Dependency & tutup gap audit
- [ ] **S3-1** Triage 32 advisories OSV (`D:\security-audit\Magyasaka_Web\run-1\deps\deps.json`); prioritaskan paket di jalur auth/crypto (`jose`, `iron-webcrypto`) dan paket dengan path reachable.
- [ ] **S3-2** Jalankan ulang audit untuk menutup gap: review `u019`, second check, cross-unit, dependency reachability (ideal di container/VM, model stabil/berbayar).

## Definition of Done
- [ ] Patch kecil per item (tanpa refactor besar).
- [ ] Ada verifikasi kasus negatif (input jahat/role tidak berhak/rate burst).
- [ ] Gap `storage_policies.sql` direview.
- [ ] Audit gap ditutup atau risiko diterima tertulis sebelum deploy production.
