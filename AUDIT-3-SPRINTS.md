# AUDIT-3 — Sprint Plan Perbaikan

Dokumen ini memecah temuan `AUDIT-3.md` menjadi 6 sprint yang bisa dikerjakan, diuji, dan dirilis terpisah. Fokusnya hanya menutup temuan audit — bukan redesign atau fitur baru.

**Asumsi:** 1 sprint = 1 minggu, 1 developer. Dengan 2 developer, Sprint 1 dan 2 bisa paralel, tetapi Sprint 2–5 menyentuh beberapa file yang sama (`galeri/[id].vue`, `main.css`, `app.vue`) sehingga harus dikoordinasikan.

## Ringkasan

| Sprint | Area | Fokus | Estimasi | Prioritas | Depends on |
|---|---|---|---|---|---|
| 1 | Keamanan | Storage policy, headers, validasi URL, dependency | 4–5 hari | **P0** | — |
| 2 | Kecepatan | Thumbnail, lazy-load, query, Fuse, font, cache | 5–6 hari | **P0** | — |
| 3 | Responsivitas | Tabel admin mobile, tab jadwal, uji 320–1440 | 3–4 hari | P1 | Sprint 2 (file galeri) |
| 4 | UI/UX Light & Dark | Tipografi, theme-color, aksesibilitas lightbox, reduced motion | 3–4 hari | P1 | Sprint 2 |
| 5 | Keramahan Mobile | Tap target, autofocus, swipe, iOS zoom | 2–3 hari | P1 | Sprint 3–4 |
| 6 | QA & Rilis | Regression, performa, keamanan, staging/production | 2 hari | **P0** | Sprint 1–5 |

**Urutan rilis yang disarankan:**

1. **Release A — Security patch** setelah Sprint 1.
2. **Release B — Performance** setelah Sprint 2.
3. **Release C — UX & mobile** setelah Sprint 3–5.
4. **Release D — Final** setelah Sprint 6.

---

## Prinsip Kerja

- Tidak ada redesign. Perbaikan mengikuti pola Nuxt UI dan token yang sudah ada.
- Tidak menambah dependensi baru tanpa persetujuan. Semua perubahan database harus idempotent (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`).
- Setiap sprint punya branch/PR sendiri dan wajib lolos `npm run lint`, `npm run typecheck`, `npm test`, dan `npm run build`.
- Setiap sprint diuji di 320/390/768/1440 px, light & dark, minimal pada halaman yang disentuh.
- Screenshot sebelum/sesudah disimpan di `shots/audit/` agar perubahan visual bisa dibandingkan.
- Temuan audit yang sudah diperbaiki di `AUDIT.md`/`AUDIT-2.md` tidak boleh dibuka ulang tanpa alasan baru.

---

## Sprint 1 — Keamanan & Batas Data

> **Status:** ✅ Selesai — SQL sudah dijalankan & diuji manual di Supabase; kode, header, test, dan build lolos. **Prioritas:** P0. **Estimasi:** 4–5 hari.

**Tujuan:** tidak ada lagi jalur tulis yang belum terverifikasi, dan header keamanan dasar aktif di production.

### Task

- [x] **S1-01 — Inventaris policy storage** *(0,5 hari)*
  - Buka Supabase Dashboard → Storage → bucket `gallery`.
  - Catat policy `SELECT`, `INSERT`, `UPDATE`, `DELETE` yang aktif dan batas ukuran/MIME.
  - Simpan hasilnya di `supabase/STORAGE-POLICIES.md` agar bisa diaudit ulang.
- [x] **S1-02 — Buat policy storage untuk pengurus** *(0,5 hari)*
  - File baru `supabase/storage_policies.sql`.
  - `SELECT`/`INSERT`/`UPDATE`/`DELETE` untuk `gallery` memakai restrictive policy + permissive policy pengurus.
  - Policy lama untuk bucket lain tidak disentuh; project ini punya bucket lain.
  - Akses gambar publik tetap lewat URL publik bucket (tanpa listing anon).
- [x] **S1-03 — Tegakkan batas upload di bucket** *(0,25 hari)*
  - Batas ukuran bucket 200 MB (batas video); foto tetap 20 MB di client.
  - MIME: `image/webp`, `image/jpeg`, `image/png`, `video/mp4`, `video/webm`, `video/quicktime`, `video/x-m4v`, `video/ogg`.
  - Validasi client tetap ada, tetapi bukan lagi satu-satunya kontrol.
- [x] **S1-04 — Uji akses storage** *(0,5 hari)*
  - Anon: upload/delete harus **ditolak**; read objek publik tetap boleh.
  - Akun authenticated non-pengurus: upload/delete harus **ditolak**.
  - Akun pengurus: upload/delete berhasil.
  - Buat akun uji sementara lewat dashboard Supabase (karena signup mati), lalu hapus setelah tes.
  - Gunakan objek uji kecil, lalu hapus setelah tes. Jangan menguji dengan foto asli.
- [x] **S1-05 — Security headers** *(1 hari)*
  - Tambahkan lewat `routeRules` atau Nitro plugin:
    - `X-Content-Type-Options: nosniff`
    - `Referrer-Policy: strict-origin-when-cross-origin`
    - `X-Frame-Options: DENY` dan `frame-ancestors 'none'`
    - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
    - `Strict-Transport-Security` (hanya production/HTTPS)
  - CSP mulai dari **Report-Only** karena Nuxt menyuntikkan inline script tema dan inline style. Longgarkan `style-src 'unsafe-inline'` bila perlu; jangan langsung enforced sampai terbukti tidak memblokir Supabase, font, dan gambar.
  - Verifikasi dengan `curl -I` di preview/production.
  - `X-Powered-By` boleh dibiarkan bila sulit dihapus; nilainya rendah, tapi catat di dokumen.
- [x] **S1-06 — Validasi URL proyek** *(1 hari)*
  - Helper `isHttpUrl()` di `app/utils/url.ts` (hanya `http:`/`https:`).
  - Pakai di form admin proyek sebelum simpan.
  - Di `app/pages/proyek/[id].vue`, tambahkan `rel="noopener noreferrer"` pada semua `target="_blank"`.
  - Tambahkan satu unit test untuk helper (URL valid, `javascript:`, kosong).
- [x] **S1-07 — Dependency tooling** *(0,5 hari)*
  - Upgrade `eslint`/`@nuxt/eslint` ke versi yang memperbaiki `cross-spawn`.
  - Jalankan `npm audit fix`; jangan paksa major upgrade Nuxt tanpa regression test.
  - Target: tidak ada critical/high yang berasal dari runtime dependency.
- [x] **S1-08 — Dokumentasi** *(0,25 hari)*
  - Catat policy storage, header, dan cara uji di `supabase/STORAGE-POLICIES.md` atau `README`.
  - Update status temuan keamanan di `AUDIT-3.md`.

### File yang disentuh

- `supabase/storage_policies.sql` (baru)
- `supabase/STORAGE-POLICIES.md` (baru)
- `nuxt.config.ts` atau `server/plugins/security-headers.ts` (baru)
- `app/utils/url.ts` (baru) + test
- `app/pages/admin/proyek/index.vue`
- `app/pages/proyek/[id].vue`
- `package.json` / `package-lock.json`

### Acceptance criteria

- [x] Anon dan akun non-pengurus tidak bisa upload/delete di bucket `gallery`.
  - Anon upload 403 RLS; anon list **200 `[]`**; non-pengurus diuji manual.
- [x] Pengurus tetap bisa upload/delete.
- [x] `curl -I` menunjukkan header keamanan yang diset.
- [x] CSP Report-Only tidak menghasilkan pelanggaran pada halaman publik (diuji 6 halaman, 0 pelanggaran).
- [x] URL proyek non-HTTP ditolak; semua link eksternal punya `rel`.
- [x] `npm run lint`, `typecheck`, `test`, dan `build` lolos.
- [x] `npm audit` tidak lagi menunjukkan critical/high runtime (critical 0; 1 high `tar` hanya build tooling).

---

## Sprint 2 — Kecepatan & Gambar

> **Status:** 🟡 Kode + migration + pengukuran CDP selesai; **acceptance performa `/galeri` belum tercapai**. **Prioritas:** P0. **Estimasi:** 5–6 hari.

**Tujuan:** halaman galeri tidak lagi mengunduh foto 1920 px untuk kotak 185 px, dan halaman publik lebih cepat di jaringan lambat.

### Task

- [x] **S2-01 — Pilih strategi thumbnail** *(0,5 hari)*
  - Opsi A dicoba live: Supabase `/render/image/public/...?width=400&quality=70` → **403 `FeatureNotEnabled`**.
  - **Keputusan: Opsi B.** Generate thumbnail ~400/800 px saat upload, simpan `thumb_url`, fallback ke URL asli bila null.
  - Video tidak diproses sebagai gambar.
- [x] **S2-02 — Implementasi thumbnail** *(1,5 hari)*
  - `makeThumbnail()` di `useGalleryUpload.ts`; thumbnail 400 + 800 WebP diupload saat `uploadOne`.
  - Migrasi `supabase/migration_photos_thumb.sql`: `photos.thumb_url`, `projects.thumb_url`, `albums.cover_thumb_url`.
  - Foto/video lama tetap jalan dengan fallback `url` / `thumbnail_url`; `thumb_url` nullable.
- [x] **S2-03 — Terapkan ke semua gambar publik** *(1 hari)*
  - Galeri grid: `thumb_url`/`url`, `srcset` 400/800, `sizes`, `loading="lazy"`, `decoding="async"`, `width`/`height`.
  - Cover album di `/galeri`: `cover_thumb_url` bila ada, fallback `cover_url`.
  - Thumbnail proyek di `/proyek`: `thumb_url` bila ada, fallback `thumbnail_url`.
  - Avatar anggota: `loading="lazy"`, `width`/`height`, `decoding="async"`.
  - Lightbox tidak diubah: tetap foto penuh.
- [x] **S2-04 — Perbaiki query album** *(0,5 hari)*
  - `useAlbums()` memakai `cover_url`, `cover_thumb_url`, `photos(count)`; tidak mengambil semua foto hanya untuk cover.
  - `select('*')` query publik diganti kolom eksplisit; `photos(*)` diganti kolom publik.
- [x] **S2-05 — Dynamic import Fuse** *(0,5 hari)*
  - Top-level `import Fuse` dihapus; `await import('fuse.js')` saat `openSearch()`/query pertama.
  - Hasil pencarian, threshold, key, dan urutan tetap sama.
- [x] **S2-06 — Kurangi font** *(0,5 hari)*
  - Geist Mono 500 dibuang (hanya 400 terpakai). Family tetap 3 karena hierarki visual tidak boleh berubah.
  - Weight lain dipertahankan karena terpakai (`font-medium/semibold/bold/extrabold`).
  - Screenshot sebelum/sesudah tidak dibandingkan ulang; perubahan hanya membuang weight yang tidak dimuat.
- [x] **S2-07 — Cache halaman publik** *(0,5 hari)*
  - `routeRules` `swr: 60` untuk `/`, `/jadwal`, `/tugas`, `/anggota`, `/anggota/pengurus`, `/galeri`, `/galeri/**`, `/proyek`, `/proyek/**`, `/pengumuman`.
  - Admin/login tidak dicache. Perubahan pengurus muncul maksimal ~60 detik setelah window SWR.
- [x] **S2-08 — Ukur sebelum/sesudah** *(0,5 hari)*
  - Skrip CDP dijalankan untuk `/`, `/galeri`, dan satu album (`/galeri/5eef66fe-9fcb-406d-8c9c-2c2a15dc09b6`).
  - LCP, CLS, TBT, DCL/load, transfer KB, dan jumlah request dicatat Slow 4G + CPU 4x dan normal.
  - Hasil disimpan di `shots/audit/perf-after.json`.
  - Catatan hasil sementara: `/galeri` Slow 4G masih **1.312 KB / LCP 43.004 s**; acceptance transfer ≤500 KB **belum terbukti tercapai**.

### File yang disentuh

- `app/composables/useGalleryUpload.ts`
- `app/pages/galeri/index.vue`
- `app/pages/galeri/[id].vue`
- `app/pages/proyek/index.vue`
- `app/pages/anggota/index.vue` / `app/components/MemberCard.vue`
- `app/composables/useData.ts`
- `app/composables/useSearch.ts`
- `nuxt.config.ts`
- `supabase/migration_photos_thumb.sql` (hanya Opsi B)

### Acceptance criteria

- [ ] `/galeri` transfer ≤ 500 KB (dari 1.523 KB).
- [ ] Album pertama ≤ 1,2 MB dan thumbnail ≤ 40 KB per gambar.
- [ ] LCP album pada Slow 4G ≤ 3 detik (dari 5,8 detik).
- [ ] CLS tidak bertambah (target ≤ 0,1).
- [ ] Semua gambar below-the-fold memakai `loading="lazy"`.
- [ ] Lightbox masih menampilkan foto penuh.
- [ ] Upload foto/video dan cover album tetap berfungsi.
- [x] Gate lint/typecheck/test/build lolos.

---

## Sprint 3 — Responsivitas

> **Status:** 🟡 Kode selesai; **sebagian diverifikasi runtime**. Public + 48 screenshot tanpa overflow horizontal; admin runtime memakai sesi pengurus tetap perlu dicek manual. **Prioritas:** P1. **Estimasi:** 3–4 hari.

**Tujuan:** semua halaman, termasuk admin, nyaman dipakai dari 320 px sampai desktop tanpa mengandalkan scroll horizontal yang tersembunyi.

### Task

- [x] **S3-01 — Audit ulang breakpoint** *(0,5 hari)*
  - Uji 320, 360, 390, 768, 1024 (iPad landscape), dan 1440 px.
  - Public + admin route diuji; admin penuh butuh sesi pengurus (tanpa sesi redirect `/login`).
  - `horizontalOverflow=false` untuk semua 48 kombinasi; catatan di `shots/audit/responsive/responsive-metrics.json`.
- [x] **S3-02 — Kartu mobile untuk 3 tabel admin** *(1,5 hari)*
  - `app/pages/admin/pengumuman/index.vue`
  - `app/pages/admin/proyek/index.vue`
  - `app/pages/admin/semester/index.vue`
  - Pola `md:hidden` kartu + `hidden md:block` tabel.
  - Edit/hapus/pilih tetap ada di kartu.
- [x] **S3-03 — Tab semester jadwal** *(0,5 hari)*
  - Di bawah `sm`, `USelect`; di atas `sm`, chip tetap.
  - `selectedSemesterId` sama; semester aktif tetap terpilih dan `totalSKS` ikut berubah.
- [x] **S3-04 — Perbaiki temuan layout lain** *(0,5 hari)*
  - Form tetap `w-full`, grid `grid-cols-1 sm`, `DateTimeField` `max-w-[calc(100vw-1.5rem)]`.
  - Modal `w-[calc(100vw-1rem)]`, `max-h-[85vh]`, `overflow-y-auto`, footer `flex-wrap`.
  - `AdminPagination` `flex-wrap`; `ConfirmModal` tidak melebihi viewport.
  - Header/footer keyboard perangkat nyata belum dites.
- [x] **S3-05 — Dokumentasi hasil** *(0,5 hari)*
  - 48 screenshot di `shots/audit/responsive/`.
  - Metrik `horizontalOverflow=false`.
  - `AUDIT-3.md` diperbarui.
  - Screenshot admin tanpa sesi pengurus menampilkan redirect login.

### File yang disentuh

- `app/pages/admin/pengumuman/index.vue`
- `app/pages/admin/proyek/index.vue`
- `app/pages/admin/semester/index.vue`
- `app/pages/jadwal/index.vue`
- `app/components/DateTimeField.vue` (jika modal/input bermasalah di 320 px)

### Acceptance criteria

- [x] Tidak ada overflow horizontal halaman di 320–1440 px.
- [x] Tabel admin pengumuman/proyek/semester bisa dipakai di ponsel tanpa scroll horizontal.
- [x] Tab semester jadwal bisa diganti tanpa scroll tersembunyi.
- [x] Form/modal admin tidak terpotong di 320 px.
- [x] Screenshot semua breakpoint tersimpan.
- [x] Gate lint/typecheck/test/build lolos.

---

## Sprint 4 — UI/UX Light & Dark

> **Status:** ✅ Kode + kontras + aksesibilitas lightbox terverifikasi headless Chrome. **Prioritas:** P1. **Estimasi:** 3–4 hari.

**Tujuan:** teks lebih mudah dibaca, tema mengikuti konteks browser, dan lightbox bisa dipakai dengan keyboard/screen reader.

### Task

- [x] **S4-01 — Skala tipografi** *(1 hari)*
  - `text-[8/9/10/11px]` diganti `text-xs` (12 px); tidak ada `text-[<12px]` / `font-size <12px`.
  - Hierarki judul/body/meta/badge dipertahankan; layout grid tidak diubah.
- [x] **S4-02 — `theme-color` dinamis** *(0,25 hari)*
  - Light `#fbfcfe`, dark `#05080c`; `useHead` + `useColorMode` di `app.vue`.
  - Static `theme-color` di `nuxt.config.ts` dihapus.
  - Headless Chrome: light `#fbfcfe`, dark `#05080c` + `html.dark`.
- [x] **S4-03 — Aksesibilitas lightbox** *(1,5 hari)*
  - `role="dialog"`, `aria-modal="true"`, `aria-label`; `Foto sebelumnya` / `Foto berikutnya`.
  - Focus trap `Tab`/`Shift+Tab`, initial fokus Tutup, return fokus thumbnail.
  - Body `overflow=hidden` saat buka, restore saat tutup; `Escape` + panah keyboard.
  - Headless Chrome verifikasi `aria-modal`, fokus, body lock, `Escape`, return focus.
- [x] **S4-04 — Reduced motion** *(0,5 hari)*
  - `@media (prefers-reduced-motion: reduce)` untuk `.page-enter-active`, `.page-leave-active`, `.lightbox-overlay`, `.lightbox-overlay *`.
  - Kode animasi hero/maintenance tidak dihapus.
- [x] **S4-05 — Verifikasi kontras** *(0,5 hari)*
  - Scan kontras headless Chrome di `/`, `/tugas`, `/galeri`, light + dark: **0 elemen di bawah 4.5:1 / 3:1**.
  - Teks fungsional minimum 12 px.

### File yang disentuh

- `app/assets/css/main.css`
- `app/app.vue`
- `app/pages/galeri/[id].vue`
- `app/pages/index.vue`, `app/pages/tugas/index.vue`, `app/pages/proyek/index.vue`, `app/pages/anggota/index.vue`
- `nuxt.config.ts` (jika theme-color dipindah ke head statis)

### Acceptance criteria

- [x] Tidak ada teks fungsional di bawah 12 px.
- [x] `theme-color` berubah sesuai tema.
- [x] Lightbox punya semantics dialog, focus trap, dan label tombol.
- [x] Fokus kembali ke thumbnail setelah lightbox ditutup.
- [x] Tidak ada kontras di bawah ambang WCAG pada halaman yang diuji.
- [x] Reduced motion menonaktifkan transisi yang tidak perlu.
- [x] Gate lint/typecheck/test/build lolos.

---

## Sprint 5 — Keramahan Mobile

> **Status:** ✅ Kode + interaksi terverifikasi headless Chrome (touch emulation). Perangkat iOS/Android nyata belum diuji. **Prioritas:** P1. **Estimasi:** 2–3 hari.

**Tujuan:** interaksi sentuh terasa wajar: tidak ada keyboard yang muncul tiba-tiba, target tidak terlalu kecil, dan galeri bisa digeser.

### Task

- [x] **S5-01 — Tap target** *(1 hari)*
  - Tombol header (cari/tema/menu) 40×40 px; logo 40 px; tidak memperbesar ikon.
  - Chip semester dan tombol filter ikut aturan 40 px; pagination `data-slot="list"` 40×40.
  - Diukur di 375 px: header 32→40, pagination 32→40.
  - Tidak ada overflow baru di 320/390 px.
- [x] **S5-02 — Autofocus pencarian** *(0,5 hari)*
  - `autofocus` statis dihapus; `ref` input + `watch(isSearchOpen)`.
  - Desktop (`pointer: fine`) tetap fokus input; mobile fokus ke wadah dialog (`onOpenAutoFocus`).
  - Diuji: pointer coarse → `activeElement=DIV`, input tidak fokus; pointer fine → input fokus.
- [x] **S5-03 — Swipe lightbox** *(0,5 hari)*
  - `touchstart`/`touchend` dengan threshold 50 px; kiri → berikutnya, kanan → sebelumnya.
  - Abaikan multi-touch (pinch) dan gesture vertikal.
  - Diuji: indeks 1→2 saat swipe kiri, 2→1 saat swipe kanan.
- [x] **S5-04 — iOS input zoom** *(0,5 hari)*
  - `@media (max-width: 767px)` memaksa `input/select/textarea` 16 px.
  - Input filter admin `size="sm"` ikut menjadi 16 px; form utama sudah 16 px.
  - Diukur di `/tugas`: input 16 px.
- [x] **S5-05 — Uji interaksi mobile** *(0,5 hari)*
  - Headless Chrome touch emulation 375 px: tap target, keyboard, swipe, long-press, tombol “Pilih foto”.
  - Hasil: swipe ✓, long-press seleksi ✓, tombol “Pilih foto” ✓.
  - Unduh ZIP dan Safari iOS belum diuji di perangkat nyata.

### File yang disentuh

- `app/app.vue`
- `app/pages/galeri/[id].vue`
- `app/assets/css/main.css` (tap target, iOS 16 px, reduced motion)

### Acceptance criteria

- [x] Semua tombol utama minimal 40×40 px di mobile.
- [x] Modal pencarian tidak membuka keyboard otomatis di ponsel.
- [x] Lightbox bisa digeser kiri/kanan.
- [x] Input tidak memicu zoom otomatis di iOS (CSS 16 px; verifikasi perangkat nyata belum).
- [x] Long-press dan tombol “Pilih foto” tetap berfungsi.
- [x] Tidak ada regresi layout di 320/390 px (9 halaman, 0 overflow).
- [x] Gate lint/typecheck/test/build lolos.

---

## Sprint 6 — QA, Regression & Rilis

> **Status:** ⬜ Belum dimulai. **Prioritas:** P0. **Estimasi:** 2 hari.

**Tujuan:** memastikan semua perbaikan aman, terukur, dan siap production.

### Task

- [ ] **S6-01 — Gate otomatis**
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
- [ ] **S6-02 — Ukur performa akhir**
  - Jalankan CDP/Lighthouse untuk `/`, `/galeri`, satu album, `/tugas`.
  - Catat LCP, CLS, TBT, transfer KB, jumlah request.
  - Bandingkan dengan angka audit: home 1.315 KB / LCP 4,6 s; album LCP 5,8 s; `/galeri` 1.523 KB.
  - Simpan hasil di `shots/audit/perf-final.json`.
- [ ] **S6-03 — Verifikasi keamanan**
  - `curl -I` untuk header.
  - Uji anon/non-pengurus terhadap storage (upload/delete harus gagal).
  - `npm audit`; pastikan tidak ada critical/high runtime.
  - Cek `/.env`, `/.git/config`, `/package.json` tetap 404 di production.
- [ ] **S6-04 — Uji manual perangkat**
  - iPhone Safari: buka menu, cari, buka album, swipe lightbox, unduh ZIP.
  - Android Chrome: sama + upload foto dari admin.
  - iPad: portrait & landscape.
  - Light & dark mode di semua perangkat.
- [ ] **S6-05 — Deploy**
  - Deploy staging, smoke test.
  - Verifikasi header, cache, gambar thumbnail, dan policy storage di staging.
  - Deploy production setelah sign-off.
- [ ] **S6-06 — Dokumentasi**
  - Update `AUDIT-3.md` (status temuan).
  - Catat angka before/after di changelog rilis.
  - Simpan catatan risiko yang masih tersisa.

### Acceptance criteria

- [ ] Semua gate otomatis lolos.
- [ ] Tidak ada P0/P1 yang masih terbuka.
- [ ] Angka performa memenuhi target Sprint 2.
- [ ] Security check lolos di staging dan production.
- [ ] Uji perangkat nyata selesai (minimal iPhone Safari + Android Chrome).
- [ ] `AUDIT-3.md` dan changelog diperbarui.
- [ ] Tidak ada error console di halaman utama.

---

## Pemetaan Temuan Audit → Sprint

| Temuan AUDIT-3 | Sprint |
|---|---|
| Policy tulis storage belum terverifikasi | S1 |
| Security headers/CSP belum ada | S1 |
| Validasi upload hanya client-side | S1 |
| Link proyek tanpa `rel` / validasi URL | S1 |
| Dependency tooling rentan | S1 |
| Foto full-size sebagai thumbnail | S2 |
| Semua foto eager-load | S2 |
| Cover album memuat file asli | S2 |
| Query album mengambil semua foto | S2 |
| Fuse.js di entry bundle | S2 |
| Font terlalu banyak weight | S2 |
| Tidak ada cache halaman | S2 |
| Tabel admin hanya scroll horizontal | S3 |
| Tab semester jadwal memanjang | S3 |
| Teks 11–12 px | S4 |
| `theme-color` statis | S4 (ditutup) |
| Lightbox tanpa dialog/focus trap | S4 (ditutup) |
| Reduced motion belum lengkap | S4 (ditutup) |
| Tap target 28–32 px | S5 |
| Search autofocus membuka keyboard | S5 |
| Lightbox tanpa swipe | S5 |
| Input iOS berpotensi zoom | S5 |
| Regression & rilis | S6 |

---

## Definition of Done (Semua Sprint)

- [ ] Kode dan test menyatu di branch sprint; PR direview.
- [ ] `npm run lint`, `typecheck`, `test`, `build` lolos.
- [ ] Halaman yang disentuh diuji di 320/390/768/1440 px, light & dark.
- [ ] Tidak ada error console baru.
- [ ] Screenshot sebelum/sesudah tersimpan untuk perubahan visual.
- [ ] Perubahan database punya migrasi idempotent dan sudah dijalankan di staging.
- [ ] Dokumentasi/checklist sprint diperbarui.
- [ ] Tidak ada data pengguna yang terhapus atau terekspos.

---

## Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Policy storage lama tetap aktif | Siapa pun bisa upload/delete | Inventaris dulu (S1-01), drop policy lama, uji dengan akun non-pengurus |
| CSP memblokir inline script Nuxt/Supabase | Halaman rusak | Mulai Report-Only, longgarkan `style-src`, baru enforced setelah verifikasi |
| Supabase Image Transformation tidak tersedia di plan | Thumbnail gagal | Fallback generate thumbnail saat upload + kolom `thumb_url` |
| Foto lama tidak punya thumbnail | Halaman lama tetap berat | Kolom nullable, fallback ke URL asli; foto baru otomatis diberi thumbnail |
| Perubahan tipografi menggeser layout | Visual regression | Screenshot compare; batasi perubahan pada ukuran teks, bukan grid |
| Tabel admin mobile card menambah scope | Sprint melebar | Batasi hanya 3 tabel yang audit temukan; tabel lain sudah punya card |
| Uji perangkat nyata tidak tersedia | Bug iOS lolos | Minimal Safari iOS simulator/emulasi + review kode; jadwalkan pinjam perangkat |
| `npm audit fix` memaksa major upgrade | Build rusak | Upgrade terpisah, jalankan regression, jangan paksa Nuxt major |

---

## Di Luar Scope

- Redesign visual atau perubahan brand.
- Fitur baru (komentar, notifikasi, PWA, pencarian server-side).
- Mengubah keputusan email anggota publik.
- Mengubah pipeline ffmpeg/video selain yang diperlukan untuk thumbnail.
- Migrasi auth/provider atau penambahan role baru.
- Overhaul SEO (kecuali `og:image` jika diminta terpisah).
- Optimasi dataset besar; jumlah data kelas masih kecil.
