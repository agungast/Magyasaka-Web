# AUDIT-3 — Magyasaka Web

**Tanggal:** 4 Desember 2026
**Metode:** review kode + uji runtime headless Chrome (320/390/768/1440 px, light & dark), throttling Slow 4G + CPU 4x, probe read-only Supabase, build/lint/typecheck/test.
**Cakupan:** halaman publik dan review statis halaman admin. Tidak ada perubahan kode atau data.
**Bukti visual:** `shots/audit/` (screenshot mobile/iPad/desktop, light & dark) dan `shots/audit/metrics.json`.
**Konteks:** audit ini fokus pada 5 area yang diminta (keamanan, responsivitas, kecepatan, UI/UX light & dark, mobile). Temuan lama yang sudah diperbaiki di `AUDIT.md`/`AUDIT-2.md` tidak diulang.

---

## Ringkasan

| Area | Nilai | Kesimpulan singkat |
|---|---|---|
| Keamanan | **4/5** | Fondasi sudah benar (RLS allowlist, signup mati, kolom sensitif ditutup). Sisa: security headers dan policy storage yang belum terlihat di repo. |
| Responsivitas | **5/5** | Tidak ada overflow halaman di 320–1440 px. Tiga tabel admin kini punya kartu mobile; tab semester mobile memakai dropdown. |
| Kecepatan | **2.5/5** | Masalah utama bukan JavaScript, tapi foto ukuran penuh yang dipakai sebagai thumbnail. LCP Slow 4G: 4,6 s (home) dan 5,8 s (album). |
| UI/UX light & dark | **5/5** | Dua tema lengkap; `theme-color` dinamis; kontras lolos; teks minimal 12 px; lightbox aksesibel; reduced-motion lengkap. Sisa target sentuh ada Sprint 5. |
| Keramahan mobile | **3.5/5** | Layout mobile bagus dan tidak overflow. Yang mengganggu: keyboard langsung terbuka saat cari, lightbox tanpa swipe, dan target kecil. |

---

## 1. Keamanan

### Yang sudah baik (terverifikasi)

- `.env` di-ignore (`.gitignore:22`) dan tidak tracked; yang tracked hanya `.env.example`.
- Pendaftaran akun mati: `disable_signup: true`, `mailer_autoconfirm: false`.
- `no_telepon` sudah tertutup untuk anon: request `members?select=no_telepon` → **401**; `email`, `nim`, `nama` tetap 200 sesuai keputusan produk.
- Policy tulis memakai allowlist `public.is_pengurus()`, dan policy lama `"Auth insert/update/delete"` sudah di-drop di `supabase/fix_write_policies.sql`.
- RPC `is_pengurus` untuk anon mengembalikan `false`.
- Tidak ada `v-html`, `innerHTML`, `eval`, atau server route.
- Preview production tidak membocorkan file sensitif: `/.env`, `/.git/config`, `/package.json` → **404**.
- Nama file upload acak + `upsert: false`, dan bucket `gallery` hanya menyimpan hasil kompresi WebP.

### Temuan

| # | Severity | Temuan | Bukti | Rekomendasi |
|---|---|---|---|---|
| 1 | **Tinggi (perlu verifikasi)** | Policy **tulis** bucket `gallery` tidak ada di repo, jadi tidak bisa dipastikan hanya pengurus yang boleh upload/delete. Anon masih bisa **list** isi bucket (HTTP 200). | `useGalleryUpload.ts` & `useAvatarUpload.ts` memakai bucket `gallery`; tidak ada SQL storage policy di `supabase/`; probe list anon → 200. | Tambahkan policy storage: `INSERT/UPDATE/DELETE` hanya `public.is_pengurus()`, `SELECT` publik. Aktifkan batas ukuran & MIME di dashboard Storage. Uji dengan akun non-pengurus. |
| 2 | **Sedang** | Tidak ada security headers/CSP. Respons preview hanya `X-Powered-By: Nuxt`. | `curl -I http://localhost:3211/` → tidak ada CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`, HSTS, `Permissions-Policy`. | Tambahkan lewat `routeRules` headers atau Nitro plugin. Matikan `X-Powered-By`. CSP ketat bisa dimulai dari `default-src 'self'` + domain Supabase. |
| 3 | **Sedang** | Validasi file (20 MB foto / 200 MB video) hanya di client dan bisa dilewati. | `MAX_IMAGE_SIZE_MB = 20`, `MAX_VIDEO_SIZE_MB = 200` di `useGalleryUpload.ts`. | Tegakkan di bucket (max file size + allowed MIME) dan policy storage; UI hanya lapisan kenyamanan. |
| 4 | **Rendah** | Link proyek `target="_blank"` tanpa `rel="noopener noreferrer"`, dan skema URL tidak divalidasi. | `app/pages/proyek/[id].vue` baris 158, 166, 173. | Tambah `rel`; validasi `http://`/`https://` saat simpan. Mencegah `javascript:` URL tersimpan. |
| 5 | **Rendah** | `npm audit`: 15 kerentanan (1 critical `cross-spawn` via eslint, 1 high, 12 moderate). Semuanya tooling build/dev, bukan runtime browser. | `npm audit --omit=dev`. | Upgrade `eslint`/`@nuxt/eslint`; jalankan `npm audit fix`. Bukan blocker deploy. |
| 6 | **Info** | Email anggota tetap publik (keputusan produk di `fix_public_members_columns.sql`). | API `members?select=email` → 200. | Risiko spam/phishing diterima. Kalau berubah pikiran, ganti tombol “Kontak Email” jadi form kontak. |
| 7 | **Info** | Guard admin berjalan di client; batas keamanan sebenarnya adalah RLS. | `app/middleware/auth.ts`. | Pastikan policy **storage** setara dengan policy tabel, karena upload tidak lewat tabel. |

**Catatan:** `.env` berisi URL + anon key asli, tetapi anon key memang publik by design. Tidak ada service-role key di repo.

---

## 2. Responsivitas

Diuji pada **320, 360, 390, 768, 1024, dan 1440 px**. Sprint 3 menambahkan screenshot + metrik di `shots/audit/responsive/`.

**Hasil:**

- Tidak ada halaman yang overflow horizontal (`scrollWidth` = viewport) di semua lebar.
- Home, jadwal, tugas, anggota, galeri, proyek, dan login semuanya adaptif.
- Grid anggota/galeri/proyek berubah kolom dengan benar; iPad 768/1024 px tidak ada layout pecah.
- Sprint 3: 48 kombinasi halaman×lebar `horizontalOverflow=false`.
- Tiga tabel admin punya kartu mobile; `overflow-x-auto` tetap sebagai fallback desktop.

**Catatan:**

| # | Severity | Temuan | Bukti | Rekomendasi |
|---|---|---|---|---|
| 1 | **Ditutup S3** | Tiga tabel admin hanya scroll horizontal tanpa kartu mobile. | Dulu `md:hidden` tidak ada. | Kartu mobile + `hidden md:block` di pengumuman/proyek/semester. |
| 2 | **Ditutup S3** | Tab semester memanjang di layar kecil. | Dulu `overflow-x-auto`. | `USelect` di `<sm`, chip di `sm+`. |
| 3 | **Info** | Tidak ada `viewport-fit=cover`; saat ini aman karena belum full-bleed. | `nuxt.config.ts` meta viewport. | Baru perlu safe-area inset kalau nanti memakai layout edge-to-edge. |

---

## 3. Kecepatan

### Angka build & runtime

- Build sukses **1m 14s**; client total **3,16 MB (843,44 kB gzip)**.
- Entry JS: **761 KB raw / 230 KB gzip / 193 KB brotli**.
- CSS: **242 KB raw / 33 KB gzip / 26 KB brotli**.
- Font: **315,3 KB di disk (16 file)**; yang benar-benar dimuat di home hanya **78 KB** (2 file).
- Home (cold, cache disabled): **1.315 KB** transfer → Script 824 KB, CSS 242 KB, Font 78 KB, Other 88 KB.
- Home Slow 4G + CPU 4x: **LCP 4,6 s**, DOMContentLoaded **6,9 s**.
- Album: 24 foto per halaman; rata-rata **208,6 KB/foto**, maksimum **412 KB** → berpotensi **~5 MB** untuk satu halaman grid.
- `/galeri` (daftar album): **1.523 KB** transfer, **1.330 KB** di antaranya gambar cover (483/269/233/198 KB).
- Foto album pada Slow 4G: **LCP 5,8 s** sebelum semua foto selesai dimuat.

> Koreksi penting: chunk `DOT0D0hq.js` **1,32 MB** adalah ffmpeg.wasm yang hanya dimuat saat upload video di admin. Chunk ini **tidak** dimuat di halaman publik, jadi bukan prioritas optimasi publik.

### Temuan

| # | Severity | Temuan | Bukti | Rekomendasi |
|---|---|---|---|---|
| 1 | **Tinggi** | Foto asli resolusi penuh dipakai sebagai thumbnail grid. Tidak ada `srcset`, `sizes`, `loading="lazy"`, atau `decoding="async"`. | `app/pages/galeri/[id].vue:408`; upload mengompres ke 1920 px; grid hanya ~185 px. | Buat thumbnail ~400 px saat upload (pipeline sudah punya canvas) atau pakai transform Supabase; tambah `srcset` + `loading="lazy"` + `decoding="async"`. Ini penghematan terbesar. |
| 2 | **Tinggi** | Semua 24 foto per halaman dimuat eager, bukan hanya yang terlihat. | Tidak ada `loading="lazy"`; pagination 24/halaman. | Lazy-load + turunkan `photosPerPage` ke 12 di mobile, atau infinite scroll. |
| 3 | **Sedang** | Cover album di `/galeri` memuat file asli 198–483 KB untuk kartu kecil. | Network `/galeri`: Image 1.330 KB. | Simpan `cover_url` versi thumbnail; jangan pakai foto asli. |
| 4 | **Sedang** | `useAlbums()` mengambil **semua** `photos(id, url)` hanya untuk mencari cover; query lain memakai `select('*')` dan tanpa pagination. | `useData.ts:133-135`, `148-149`, `164-166`. | Ambil `cover_url` + `photos(count)` saja; pilih kolom eksplisit; tambah `limit/range`. |
| 5 | **Sedang** | Fuse.js diimpor statis di entry, padahal hanya dipakai saat modal pencarian dibuka. | `useSearch.ts` baris 2; entry 230 KB gzip. | `const { default: Fuse } = await import('fuse.js')` di `openSearch`, atau pindahkan pencarian ke dynamic component. |
| 6 | **Rendah** | Tiga keluarga font, 11 weight, 315 KB di disk. | `nuxt.config.ts` fonts. | Buang weight yang tidak dipakai; Geist Mono hanya jika benar-benar dipakai. Target 2 keluarga / 4–5 weight. |
| 7 | **Rendah** | Tidak ada cache HTML/route; setiap request SSR memanggil Supabase. Asset hashed sudah immutable 1 tahun. | `routeRules: {}`; header HTML hanya `X-Powered-By`. | `routeRules` SWR untuk halaman publik yang jarang berubah; biarkan data admin tetap fresh. |
| 8 | **Info** | Font memakai `font-display: swap`, tidak ada preload font; ini wajar dan bukan masalah besar. | CSS `@font-face`. | Tidak perlu preload selama CLS 0 dan teks tetap terbaca. |

---

## 4. UI/UX Light & Dark

### Yang sudah baik

- Token light & dark lengkap di `main.css`; `.dark` menimpa background, border, dan teks dengan benar.
- Tidak ditemukan kegagalan kontras otomatis (<4.5:1) di `/`, `/tugas`, dan `/galeri`, baik light maupun dark. Warna warning/success/error/info berubah ke varian 400 di dark sehingga tetap terbaca.
- Tema diinisialisasi inline sebelum paint (tidak ada flash), mengikuti `prefers-color-scheme`, dan `theme-color` dinamis `#fbfcfe`/`#05080c`.
- Fokus keyboard memakai `--ui-primary` (bukan ring 25% yang samar).
- `prefers-reduced-motion` menangani animasi hero, layar maintenance, page transition, dan lightbox.
- Ada skeleton, empty state, dan error state (`DataError.vue`); ikon tombol punya `aria-label`; `lang="id"` benar.

### Temuan

| # | Severity | Temuan | Bukti | Rekomendasi |
|---|---|---|---|---|
| 1 | **Sedang** | Teks 11–12 px sangat banyak. | Home 43 elemen, tugas 86, proyek 118, anggota 71, galeri 25 (di bawah 12 px). | Naikkan minimum ke 12–13 px untuk meta/badge; 11 px hanya untuk label yang benar-benar sekunder. |
| 2 | **Ditutup S5** | Target sentuh ikon header, chip, dan pagination 28–32 px. | Metrics: tombol Cari/tema/menu 32×32; chip semester 28 px; pagination 32×32. | Naikkan ke 40–44 px (atau padding transparan) tanpa harus memperbesar ikon. |
| 3 | **Ditutup S5** | Modal pencarian memakai `autofocus`, jadi keyboard langsung terbuka di ponsel dan menutupi saran. | `app/app.vue:216`. | Hapus `autofocus` di mobile; fokuskan hanya di desktop (`matchMedia('(pointer:fine)')`). |
| 4 | **Ditutup S4–S5** | Lightbox bukan dialog aksesibel: tidak ada `role="dialog"`, `aria-modal`, focus trap, atau scroll lock; tombol prev/next tanpa `aria-label`. Tidak ada swipe di mobile. | `app/pages/galeri/[id].vue:475-541`. | Tambah `role="dialog"` + `aria-modal="true"` + label, trap fokus, kunci scroll body; tambah gesture swipe kiri/kanan. |
| 5 | **Ditutup S4** | `theme-color` selalu `#05080c` (gelap), termasuk saat tema light. | `nuxt.config.ts` head meta. | Ganti dinamis mengikuti tema (light: `#fbfcfe`, dark: `#05080c`). |
| 6 | **Ditutup S4** | `prefers-reduced-motion` belum mencakup page transition dan zoom lightbox. | `main.css`. | Tambahkan `@media (prefers-reduced-motion: reduce)` untuk transisi halaman dan lightbox. |
| 7 | **Info** | Tidak ada `og:image`; preview share sosial kosong. | Head HTML hanya `og:title`/`og:description`. | Tambah `og:image` 1200×630 kalau link sering dibagikan. |

---

## 5. Keramahan Pengguna Mobile

Ringkasan dari pengujian 320/390 px:

**Bagus:**

- Tidak ada overflow halaman; navigasi mobile, kartu, dan form tetap muat.
- Home, jadwal, tugas, anggota, galeri, proyek, dan login bisa dipakai tanpa zoom.
- Long-press untuk memilih foto di galeri punya alternatif tombol “Pilih foto”, jadi tidak bergantung pada gesture tersembunyi.
- Input login memakai `size="md"` (16 px) sehingga iOS tidak auto-zoom.

**Perlu diperbaiki (gabungan dari atas):**

1. ~~Target sentuh 28–32 px dan teks 11–12 px.~~ Ditutup Sprint 4–5: teks ≥12 px, tap target 40 px.
2. ~~Pencarian langsung membuka keyboard.~~ Ditutup Sprint 5: fokus input hanya di desktop.
3. ~~Lightbox tanpa swipe, tanpa focus trap, dan panah tanpa label.~~ Ditutup Sprint 4–5.
4. ~~Tiga tabel admin hanya scroll horizontal.~~ Ditutup Sprint 3.
5. ~~Filter admin memakai `size="sm"` (14 px) — berpotensi memicu zoom iOS.~~ Ditutup Sprint 5: input 16 px di mobile.

---

## Prioritas Perbaikan

Rencana eksekusi per sprint: **`AUDIT-3-SPRINTS.md`**.

### P0 — lakukan dulu

1. **Policy storage `gallery` + batas MIME/ukuran** — ini satu-satunya area keamanan yang belum bisa dipastikan dari repo. Uji dengan akun non-pengurus.
2. **Thumbnail + lazy-load galeri** — buat versi ~400 px saat upload, pakai di grid, cover album, dan proyek. Ini menurunkan transfer album dari ~5 MB ke ratusan KB.
3. **Security headers** — CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`, HSTS, `Permissions-Policy`; matikan `X-Powered-By`.

### P1 — setelah P0

4. `loading="lazy"` + `decoding="async"` + `srcset` untuk semua gambar publik; kurangi `photosPerPage` di mobile.
5. Dynamic import Fuse.js; audit entry bundle 230 KB gzip.
6. Naikkan target sentuh ke 40–44 px dan teks minimum 12–13 px.
7. Perbaiki lightbox (dialog semantics, focus trap, swipe, `aria-label`).
8. Hapus `autofocus` kondisional di modal pencarian.

### P2 — polish

9. Mobile card view untuk tabel admin pengumuman/proyek/semester.
10. `routeRules` SWR/cache untuk halaman publik; `select` kolom eksplisit + pagination.
11. `rel="noopener noreferrer"` + validasi URL proyek.
12. `theme-color` dinamis; `og:image`; rapikan font weight.
13. Upgrade dependency tooling (`npm audit fix`).

---

## Status Sprint 1 (4 Desember 2026)

Rincian teknis: `supabase/STORAGE-POLICIES.md`.

| Item | Status | Catatan |
|---|---|---|
| Policy storage `gallery` | 🟢 SQL dijalankan & diuji manual | `supabase/storage_policies.sql`; restrictive policy khusus gallery, tidak menghapus policy bucket lain. |
| Anon list bucket | 🟢 200 `[]` | Status 200 tetapi kosong; tidak ada objek terlihat. |
| Anon upload | 🟢 Ditolak (403 RLS) | Diuji dengan probe 1×1 px; tidak ada file tertinggal. |
| Authenticated non-pengurus | 🟢 Ditolak (uji manual) | List/upload/delete ditolak. |
| Security headers | 🟢 Aktif di preview | `curl -I` menunjukkan semua header; CSP Report-Only 0 pelanggaran di 6 halaman publik. |
| Validasi URL proyek | 🟢 Selesai | `isHttpUrl()` + test; `javascript:`/`data:`/kosong ditolak. |
| `rel` link eksternal | 🟢 Selesai | `noopener noreferrer` di semua `target="_blank"`. |
| Dependency | 🟢 Critical 0 | `cross-spawn` 7.0.6 → 7.1.2; sisa 1 high `tar` (build-only, bukan runtime). |

`X-Powered-By: Nuxt` masih ada dan sengaja ditunda; risikonya rendah.

## Verifikasi Gate Saat Ini

| Gate | Hasil |
|---|---|
| `npm run lint` | **Lulus** (0 error, 221 warning lama) |
| `npm run typecheck` | **Lulus** (exit 0) |
| `npm test` | **24 test / 5 file lulus** |
| `npm run build` | **Lulus**, 42 s; client 3,16 MB (843,57 kB gzip) |
| `npm audit` | 0 critical, 1 high (`tar`, build-only), 9 moderate, 1 low |

---

## Batasan Audit

- Halaman admin tidak diklik satu per satu karena tidak ada kredensial; admin hanya direview statis.
- Policy **tulis** storage tidak diuji dengan upload/delete sungguhan agar tidak mengubah data produksi. Yang diuji hanya list read-only.
- iPad diuji pada 768 px (portrait); belum landscape 1024 px dan belum perangkat fisik.
- Slow 4G adalah emulasi (1,6 Mbps, latency 150 ms, CPU 4x), bukan data lapangan.
- Angka build berasal dari working tree saat audit; repo sedang memiliki 20 file berubah/untracked.

---

**Yang dilewati:** uji tulis/hapus storage yang bersifat destruktif, click-through admin, dan pengujian perangkat fisik.
**Risiko yang perlu diketahui:** policy tulis bucket `gallery` bisa berbeda dari asumsi repo — verifikasi di dashboard Supabase sebelum menganggap area keamanan selesai.
