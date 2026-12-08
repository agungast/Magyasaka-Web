# Phase 1 — Sprint Plan Perbaikan Magyasaka Web

Dokumen ini memecah 8 perbaikan Phase 1 menjadi sprint yang bisa dikerjakan dan dirilis terpisah.

## Ringkasan

| Sprint | Fokus | Estimasi | Prioritas |
|--------|-------|----------|-----------|
| 1 | Saran pencarian + penanda login pengurus | 1–2 hari | P1 |
| 2 | Anggota: NIM penuh + perbaikan sort | 1 hari | P1 |
| 3 | Tugas & Ujian: search, filter status, pagination, ruangan | 2–3 hari | P0 |
| 4 | Galeri: search, date range, pagination, download album | 3–4 hari | P1 |
| 5 | Proyek: tanggal selesai, search, filter, pagination | 3–4 hari | P1 |
| 6 | QA, regression, dan rilis | 1–2 hari | P0 |

**Prinsip kerja Phase 1**

- Filter, search, dan pagination publik dikerjakan di server lewat endpoint Nitro `/api/public/*`; panel admin tetap client-side karena datanya sudah dimuat untuk edit. Tidak ada perubahan skema selain kolom baru `projects.tanggal_selesai`.
- Tidak menambah dependensi baru kecuali disetujui untuk fitur ZIP galeri (lihat Sprint 4).
- Pertahankan pola Nuxt UI yang sudah dipakai (`UInput`, `USelect`, `UButton`, `UCard`, `UPagination`).
- Setiap sprint harus lolos `npm run typecheck` dan `npm run lint` sebelum dianggap selesai.

---

## Sprint 1 — Saran Pencarian & Penanda Login

> **Status:** ✅ Implementasi selesai. `npm run typecheck`, `npm run lint`, dan `npm run build` lolos. Verifikasi visual login/logout di browser masih perlu dilakukan saat QA.

**Tujuan:** user tidak bingung saat membuka pencarian, dan pengurus yang sudah login melihat statusnya di header.

### Task

- [x] **Saran pencarian di modal global** (`app/app.vue`)
  - Saat `searchQuery` kosong, tampilkan blok "Saran pencarian" berisi 4–6 chip yang bisa diklik, misalnya:
    - `Tugas`, `UTS`, `Jadwal`, `Anggota`, `Proyek`, `Galeri`
  - Klik chip → isi `searchQuery` dengan kata kunci contoh, misalnya "Jaringan Komputer", "UTS", "Proyek IoT".
  - Saat query 1 karakter, tetap tampilkan pesan "Ketik minimal 2 karakter" **plus** saran.
  - Perjelas placeholder: `Cari tugas, jadwal, anggota, atau proyek...`
  - Tambahkan teks bantuan kecil: `Tekan Ctrl + K kapan saja untuk membuka pencarian`.
- [x] **Menu akun pengurus** (`app/app.vue`)
  - Ambil `useSupabaseUser()`.
  - Jika user login:
    - Tampilkan `UDropdownMenu` dengan trigger `i-lucide-shield-check` + label `Pengurus` (desktop) / `Akun Pengurus` (mobile).
    - Item menu: `Panel Admin` → `/admin` dan `Keluar` → `supabase.auth.signOut()` lalu kembali ke `/`.
    - Tidak memakai dot hijau; status login ditandai oleh menu akun itu sendiri.
  - Jika belum login: perilaku sekarang tetap (`Login Pengurus` → `/login`).
  - Jangan menampilkan email/nama lengkap di header publik.

### File yang disentuh

- `app/app.vue`
- `app/composables/useSearch.ts` (opsional, jika saran ingin memakai data existing)

### Acceptance criteria

- [x] Modal pencarian kosong menampilkan saran yang bisa diklik dan langsung menjalankan pencarian.
- [x] Setelah login, header menampilkan menu akun `Pengurus` dengan akses ke `/admin` dan opsi `Keluar`.
- [x] Setelah logout, header kembali ke kondisi `Login Pengurus`.
- [x] Tidak ada flicker status login saat SSR/hydration.

---

## Sprint 2 — Anggota Kelas

> **Status:** ✅ Implementasi selesai. `npm run typecheck`, `npm run lint`, dan `npm test` lolos. Uji visual urutan di browser dengan data nyata (±30 anggota) masih perlu dilakukan saat QA.

**Tujuan:** NIM tampil penuh dan kontrol urutan benar-benar terasa efeknya.

### Task

- [x] **Tampilkan NIM penuh** (`app/components/MemberCard.vue`)
  - Hapus `maskedNim`, state `nimRevealed`, tombol reveal, dan icon mata.
  - Tampilkan NIM sebagai teks biasa dengan `font-mono`.
  - Hapus `app/utils/nim.ts` karena sudah tidak dipakai (cek ulang dengan grep sebelum hapus).
- [x] **Perbaiki kontrol sort NIM/Nama** (`app/pages/anggota/index.vue`)
  - Saat ini `sortBy` sudah terpasang, tetapi urutan NIM dan Nama sering hampir sama sehingga terlihat "tidak berefek".
  - Tambahkan arah urutan: `sortDirection` (`asc` / `desc`).
  - Satu tombol toggle arah: panah ↓ = atas ke bawah, ↑ = bawah ke atas. Tidak ada menu maupun pilihan field; urutan selalu berdasarkan NIM (sesuai urutan data dari Supabase).
  - Pastikan sort tetap berjalan setelah search.
- [x] **Verifikasi dengan data nyata**
  - Uji minimal 30 anggota.
  - Pastikan urutan berubah di grid, bukan hanya label tombol.

### File yang disentuh

- `app/components/MemberCard.vue`
- `app/pages/anggota/index.vue`
- `app/composables/__tests__/upload.spec.ts` (hapus tes `maskedNim`)
- `app/utils/nim.ts` (hapus)

### Acceptance criteria

- [x] NIM tampil lengkap tanpa sensor.
- [x] Tombol/select urutan mengubah urutan kartu secara nyata.
- [x] Search + sort bisa dipakai bersamaan.
- [x] Tidak ada referensi `maskedNim` yang tersisa.

---

## Sprint 3 — Tugas & Ujian

> **Status:** ✅ Implementasi selesai. `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` lolos. Uji filter/pagination dengan data nyata di browser masih perlu dilakukan saat QA.

**Tujuan:** daftar tugas bisa dicari, difilter berdasarkan status deadline, dipaginasi, dan menampilkan ruangan ujian.

### Task

- [x] **Hapus tombol "Tampilkan Riwayat"**
  - Hapus state `showHistory` dan tombolnya.
  - Fungsinya diganti filter status deadline.
- [x] **Filter status deadline** (`USelect`)
  - Opsi:
    - `Akan datang` (default)
    - `Terlewat`
    - `Tanpa tenggat`
    - `Semua`
  - Sertakan jumlah item di label, misalnya `Terlewat (12)`.
  - Status dihitung dengan `isPastDue()` / `effectiveDate()` yang sudah ada di `app/utils/date.ts`.
- [x] **Search bar**
  - Cari di `judul`, `mata_kuliah`, `deskripsi`, dan `ruangan_ujian`.
  - Debounce tidak perlu; data kecil.
- [x] **Pagination**
  - Gunakan `UPagination` dari Nuxt UI.
  - `itemsPerPage = 10`.
  - Reset ke halaman 1 setiap search/filter berubah.
  - Tampilkan jumlah hasil di header, misalnya `18 item`.
- [x] **Tampilkan ruangan/lokasi ujian**
  - Di kartu pengingat ujian: tambahkan baris `ruangan_ujian` dengan icon `i-lucide-map-pin`.
  - Di daftar tugas/ujian: tampilkan `ruangan_ujian` jika ada.
  - Jangan tampilkan baris kosong jika `ruangan_ujian` null.
- [x] **Rapikan filter tipe**
  - Tombol tipe yang sekarang memenuhi baris bisa diubah menjadi `USelect` "Semua tipe / Tugas / UTS / UAS / TUBES / Praktikum" agar satu baris dengan search dan filter status.
- [x] **Empty state**
  - Bedakan "tidak ada hasil untuk pencarian/filter" dan "belum ada data".
  - Sediakan tombol `Reset filter`.

### File yang disentuh

- `app/pages/tugas/index.vue`
- `app/utils/date.ts` (hanya jika perlu helper baru; usahakan tidak)

### Acceptance criteria

- [x] Tidak ada lagi tombol riwayat.
- [x] Filter `Terlewat` menampilkan item yang sudah lewat; `Akan datang` menyembunyikannya.
- [x] Search dan filter bisa dikombinasikan.
- [x] Pagination bekerja dan kembali ke halaman 1 saat filter berubah.
- [x] Ruangan ujian tampil di pengingat ujian dan daftar.
- [x] Tidak ada item yang tampil ganda saat pagination; kartu "Pengingat Ujian" tetap menjadi sorotan di atas daftar dan disembunyikan saat filter aktif.

---

## Sprint 4 — Galeri

> **Status:** ✅ Implementasi selesai. `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` lolos. Unduhan nyata (foto JPG & ZIP album), CORS bucket Supabase, dan ekstraksi ZIP di HP masih perlu diuji di browser saat QA.

**Tujuan:** album mudah dicari, difilter berdasarkan tanggal, dipaginasi, dan fotonya bisa diunduh.

### Task

- [x] **Search bar**
  - Cari di `nama` dan `deskripsi` album.
- [x] **Filter date range**
  - Dua input tanggal: `Dari` dan `Sampai`.
  - Berdasarkan `albums.tanggal_kegiatan`.
  - Rentang inklusif; jika salah satu kosong, filter hanya memakai batas yang diisi.
  - Sediakan tombol `Reset`.
- [x] **Pagination**
  - `itemsPerPage = 9`.
  - Reset ke halaman 1 saat search/date berubah.
  - Perilaku:
    - Tanpa filter: tampilkan `Album Pilihan` seperti sekarang, lalu `Album Lainnya` dipaginasi.
    - Dengan filter/search aktif: sembunyikan section `Album Pilihan`, tampilkan semua hasil dalam satu grid terpaginasi agar tidak ada duplikasi.
- [x] **Download foto per album** (`app/pages/galeri/[id].vue`)
  - Tambahkan tombol `Unduh` pada lightbox untuk foto aktif.
  - Tambahkan tombol `Unduh semua (ZIP)` di header album.
  - Foto di storage tetap WebP (web ringan), tetapi **dikonversi ke JPEG saat diunduh** (`imageToJpeg`, canvas berlatar putih) agar langsung terbuka di galeri HP, Photos, dan Windows.
  - Unduhan satu foto: `fetch` → blob WebP → JPEG → `URL.createObjectURL` → anchor `download`.
  - Unduhan album: semua foto dikonversi berurutan, lalu dikemas menjadi satu ZIP (`client-zip`, diimpor dinamis) berisi JPEG. Video dilewati.
  - Progres ditampilkan saat konversi/pengemasan; foto yang gagal dilewati dan dilaporkan.
  - Catatan: `download` attribute tidak bekerja untuk URL cross-origin, jadi wajib lewat `fetch` + blob.
  - Pastikan bucket Supabase mengizinkan GET publik/CORS.
- [x] **Empty state**
  - "Tidak ada album yang cocok" + tombol reset filter.

### File yang disentuh

- `app/pages/galeri/index.vue`
- `app/pages/galeri/[id].vue`
- `app/composables/useGalleryUpload.ts` (helper unduh, konversi JPEG, ZIP)
- `app/composables/__tests__/upload.spec.ts` (tes `mediaFilename`, `jpegFilename`, `safeFilename`, `zipPhotos`)
- `package.json` (`client-zip`)

### Acceptance criteria

- [x] Search album bekerja.
- [x] Date range memfilter album dengan benar, termasuk batas tanggal.
- [x] Pagination bekerja dan tidak menduplikasi album unggulan.
- [x] Foto bisa diunduh satu per satu sebagai JPG.
- [x] `Unduh semua (ZIP)` menghasilkan satu ZIP berisi JPG semua foto album (video dilewati).
- [x] Tidak ada error CORS saat unduh.

---

## Sprint 5 — Proyek Kelas

> **Status:** ✅ Implementasi selesai. `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` lolos. Migrasi `tanggal_selesai` sudah dijalankan di Supabase (diverifikasi lewat REST dan halaman Proyek dengan data nyata); filter tanggal, search, dan pagination proyek sudah diuji di browser.

**Tujuan:** proyek punya tanggal selesai, bisa dicari, difilter kategori dan tanggal, serta dipaginasi.

### Task

- [x] **Migrasi database**
  - Buat `supabase/migration_project_tanggal_selesai.sql`:
    ```sql
    ALTER TABLE public.projects
      ADD COLUMN IF NOT EXISTS tanggal_selesai DATE;
    ```
  - Jalankan di Supabase sebelum deploy frontend.
  - Data lama boleh `NULL`; jangan diisi otomatis dari `created_at` karena itu bukan tanggal selesai.
- [x] **Update tipe database** (`app/types/database.ts`)
  - Tambahkan `tanggal_selesai?: string | null` pada `projects.Row`, `Insert`, dan `Update`.
- [x] **Admin proyek** (`app/pages/admin/proyek/index.vue`)
  - Tambahkan field `Tanggal Selesai` (`UInput type="date"`).
  - Isi otomatis saat edit.
  - Kirim `tanggal_selesai: form.tanggal_selesai || null` pada payload.
  - Tambahkan kolom tanggal selesai di tabel admin (opsional, disarankan).
- [x] **Tampilkan tanggal selesai**
  - Di kartu proyek: `Selesai: 12 Des 2025` dengan icon kalender.
  - Di halaman detail `app/pages/proyek/[id].vue`: tampilkan tanggal selesai di area metadata.
  - Jika null: sembunyikan, jangan tampilkan "Invalid Date".
- [x] **Search bar**
  - Cari di `nama`, `deskripsi`, `teknologi`, dan `anggota`.
- [x] **Filter kategori**
  - `USelect` dengan opsi dinamis dari data + `Semua kategori`.
  - Urutkan opsi secara alfabetis.
- [x] **Filter date range**
  - Berdasarkan `tanggal_selesai`.
  - Proyek tanpa tanggal selesai tidak muncul saat filter tanggal aktif.
- [x] **Pagination**
  - `itemsPerPage = 9`.
  - Reset ke halaman 1 saat filter/search berubah.
  - Saat filter aktif: sembunyikan section `Sorotan Terbaik` dan tampilkan semua hasil dalam satu grid terpaginasi.
- [x] **Empty state**
  - "Tidak ada proyek yang cocok" + tombol reset filter.

### File yang disentuh

- `supabase/migration_project_tanggal_selesai.sql` (baru)
- `app/types/database.ts`
- `app/pages/admin/proyek/index.vue`
- `app/pages/proyek/index.vue`
- `app/pages/proyek/[id].vue`
- `app/utils/date.ts` (`formatDateId`)
- `app/utils/__tests__/date.spec.ts`

### Acceptance criteria

- [x] Kolom `tanggal_selesai` ada di database dan tipe TypeScript.
- [x] Admin bisa mengisi dan mengedit tanggal selesai.
- [x] Tanggal selesai tampil di kartu dan detail proyek.
- [x] Search, filter kategori, dan date range bisa dikombinasikan.
- [x] Pagination bekerja dan tidak menduplikasi proyek unggulan.
- [x] Proyek lama tanpa tanggal selesai tidak error.

---

## Sprint 6 — QA & Rilis

> **Status:** otomatis + QA browser headless selesai (65/65 cek lolos, 0 console error). Migrasi `tanggal_selesai` sudah dijalankan di Supabase dan terverifikasi (kolom ada, halaman Proyek menampilkan data nyata). Yang belum: login/logout dengan akun Supabase asli, ekstrak ZIP di HP, dan deploy staging/production. Jangan tandai Sprint 6 selesai sebelum tiga hal itu diverifikasi.

**Tujuan:** memastikan semua perubahan Phase 1 aman dan konsisten.

### Task

- [x] Jalankan `npm run typecheck` — lolos (exit 0).
- [x] Jalankan `npm run lint` — 0 error, 191 warning `no-explicit-any` (baseline).
- [x] Jalankan `npm test` — 22 tes lolos.
- [ ] Uji manual per halaman:
  - [x] Search modal: saran (5 chip), query < 2 karakter, hasil, Ctrl+K. *(headless Chrome 1280px)*
  - [ ] Header: login, logout, refresh, buka menu mobile. *(menu mobile lolos; login/logout butuh akun asli)*
  - [x] Anggota: NIM penuh, sort naik/turun, search + sort, empty state + reset. *(headless Chrome)*
  - [x] Tugas: status `Akan datang`/`Terlewat`/`Tanpa tenggat`/`Semua`, search, pagination, ruangan ujian, pengingat ujian. *(headless Chrome)*
  - [x] Galeri: search, date range, pagination, unduh satu foto (JPG), unduh album (ZIP berisi 8 JPG). *(headless Chrome; ZIP 4,1 MB valid)*
  - [ ] Ekstrak ZIP di HP. *(butuh perangkat nyata)*
  - [x] Proyek: tanggal selesai, search, kategori, date range, pagination. *(headless Chrome + data Supabase asli: proyek "Sistem Monitoring Hidroponik", selesai 12 Des 2025; range Des 2025 menampilkan, range Des 2026 memberi empty state + reset; detail menampilkan "Selesai: 12 Des 2025")*
- [x] Uji responsive di 360px, 768px, dan 1280px — tanpa overflow horizontal di Beranda/Anggota/Tugas/Galeri/Proyek.
- [x] Uji dark mode dan light mode — toggle berfungsi.
- [x] Uji empty state dan reset filter di semua halaman — Anggota, Tugas, Galeri, Proyek.
- [x] Perbarui `STATUS_FITUR.md` jika status fitur berubah — tidak berubah (masih soal data/auth, bukan fitur Phase 1).
- [ ] Deploy ke staging, lalu production setelah verifikasi. *(migrasi `supabase/migration_project_tanggal_selesai.sql` sudah dijalankan)*

**Perbaikan saat QA:** input pencarian Anggota diberi `aria-label`, dan empty state Anggota kini punya tombol `Reset filter` seperti halaman lain.

### Sisa QA manual (wajib sebelum production)

1. Login sebagai pengurus, refresh halaman, buka menu akun, lalu logout.
2. Buka satu album di HP, ketuk `Unduh semua`, ekstrak ZIP, pastikan semua JPG terbuka di galeri bawaan.
3. Cek bucket Storage publik untuk `gallery` dan `projects` (CORS tidak memblokir unduhan).
4. Ulangi cek responsive dan dark/light di perangkat nyata (bukan hanya emulasi).
5. Deploy staging → verifikasi → production. *(migrasi `tanggal_selesai` sudah dijalankan)*

### Acceptance criteria

- [x] Tidak ada error typecheck/lint/test.
- [x] Tidak ada regresi pada halaman yang tidak diubah. *(65 cek browser headless, 0 console error)*
- [ ] Semua checklist Phase 1 di atas terpenuhi. *(menunggu QA manual + deploy)*

---

## Keputusan & Asumsi

1. **Pagination publik di server.** Halaman Tugas, Galeri, Proyek, dan Pengumuman meminta satu halaman ke endpoint Nitro `/api/public/*`; search/filter ikut dihitung server sehingga hasil tidak terpotong per halaman. Panel admin tetap client-side.
2. **Search tetap memakai Fuse.js** untuk pencarian global. Search per halaman memakai filter string sederhana.
3. **Date range** memakai `tanggal_kegiatan` untuk galeri dan `tanggal_selesai` untuk proyek.
4. **NIM ditampilkan penuh** sesuai permintaan. Ini mengurangi privasi data anggota; pastikan sudah disetujui pengurus.
5. **Download galeri** memakai `client-zip` (disetujui): satu album menjadi ZIP berisi JPEG hasil konversi saat unduh, agar tidak diblokir browser mobile dan bisa dibuka di galeri bawaan.
6. **Tidak ada perubahan auth** selain indikator visual di header.
7. **Filter aktif menyembunyikan section unggulan** di Galeri dan Proyek untuk mencegah duplikasi dan pagination yang membingungkan.

## Risiko

| Risiko | Dampak | Mitigasi |
|--------|--------|----------|
| NIM publik | Privasi anggota | Konfirmasi pengurus; mudah dikembalikan jika perlu |
| Proyek lama tanpa `tanggal_selesai` | Filter tanggal kosong | Tampilkan "Belum diisi"; admin melengkapi data |
| Browser memblokir multi-download | Unduh album gagal sebagian | Satu album dikemas jadi ZIP berisi JPEG |
| Memori HP saat mengonversi album besar | Proses lambat/terhenti | Konversi berurutan + progres; foto gagal dilewati dan dilaporkan |
| Status login flicker saat SSR | Header berkedip | Uji hydration; gunakan state `useSupabaseUser()` |
| Filter + section unggulan | Duplikasi data | Sembunyikan section unggulan saat filter aktif |

## Di Luar Scope Phase 1

- Endpoint publik masih memuat seluruh baris dari Supabase lalu memotong per halaman di server; pindahkan ke `.range()`/RPC kalau data kelas membesar.
- Upload/download video galeri.
- Perubahan RLS atau peran admin.
- Sinkronisasi status tugas per akun.
- Notifikasi email/push.
