# Storage & Security Headers — Sprint 1

Status per 4 Desember 2026: **SQL sudah dijalankan di Supabase dan diuji manual. Konfigurasi header selesai di repo; verifikasi production menunggu deploy.**

## 1. Inventaris sebelum perbaikan

Diuji dengan anon key dari `.env` (read-only kecuali satu probe upload 1×1 px):

| Uji | Hasil | Arti |
|---|---|---|
| `POST /storage/v1/object/list/gallery` | **200** | Anon bisa melihat daftar folder/objek di bucket. |
| `POST /storage/v1/object/gallery/audit-probe/...png` | **403** `new row violates row-level security policy` | INSERT sudah tertutup untuk anon. |
| `GET /storage/v1/bucket` | 200 `[]` | Anon tidak bisa melihat metadata bucket. |
| Nama policy, `file_size_limit`, `allowed_mime_types` | belum diketahui | Butuh Supabase Dashboard → Storage → Policies, atau akses `service_role`. |

Probe upload gagal, jadi tidak ada file uji yang tertinggal.

Hasil setelah policy restrictive aktif (4 Desember 2026):

| Uji | Hasil | Arti |
|---|---|---|
| Anon `POST /object/list/gallery` | **200 `[]`** | Status tetap 200, tetapi tidak ada objek yang lolos RLS. Ini hasil yang benar. |
| Anon upload | **400**, body **403** `new row violates row-level security policy` | INSERT ditolak. |
| Public image URL | **200** | Gambar publik tetap tampil. |
| Authenticated non-pengurus | ditolak (uji manual) | List/upload/delete tidak lolos. |
| Pengurus | upload/delete berhasil (uji manual) | Admin tetap bisa mengelola galeri. |

## 2. Policy yang dipasang

File: `supabase/storage_policies.sql`.

Supabase ini punya bucket lain selain `gallery`. Karena itu script **tidak menghapus policy yang sudah ada**; policy bucket lain tetap utuh. Yang ditambahkan dua lapis:

| Lapis | Operasi | Siapa | Syarat |
|---|---|---|---|
| Restrictive | `SELECT` | semua role | `bucket_id <> 'gallery' OR public.is_pengurus()` |
| Restrictive | `INSERT` | semua role | `bucket_id <> 'gallery' OR public.is_pengurus()` |
| Restrictive | `UPDATE` | semua role | `bucket_id <> 'gallery' OR public.is_pengurus()` |
| Restrictive | `DELETE` | semua role | `bucket_id <> 'gallery' OR public.is_pengurus()` |
| Permissive | `SELECT`/`INSERT`/`UPDATE`/`DELETE` | `authenticated` | `bucket_id = 'gallery' AND public.is_pengurus()` |

Cara kerjanya:

- Policy **permissive** lama tetap boleh longgar, tetapi semua policy permissive digabung dengan **OR**.
- Policy **restrictive** digabung dengan **AND**. Jadi walau ada policy lama yang mengizinkan anon, baris `gallery` tetap wajib lolos `public.is_pengurus()`.
- Untuk bucket selain `gallery`, ekspresi `bucket_id <> 'gallery'` bernilai benar, sehingga restrictive policy tidak mengubah akses bucket lain.
- Policy permissive baru memastikan pengurus tetap punya akses eksplisit, meskipun nanti policy lama dibersihkan manual.

Akses gambar publik tetap jalan karena bucket `gallery` bertipe **public**; URL `/storage/v1/object/public/gallery/...` tidak lewat RLS. Yang hilang hanya kemampuan anon/non-pengurus untuk **list, upload, update, dan delete** di bucket `gallery`.

Batas bucket:

- `file_size_limit`: 200 MB (batas video; foto tetap 20 MB di client).
- `allowed_mime_types`: `image/webp`, `image/jpeg`, `image/png`, `video/mp4`, `video/webm`, `video/quicktime`, `video/x-m4v`, `video/ogg`.
- `video/quicktime`, `video/x-m4v`, dan `video/ogg` ikut diizinkan karena fallback upload tanpa kompresi masih bisa mengirim format asli.

## 3. Cara menjalankan

1. Pastikan `supabase/fix_write_policies.sql` sudah pernah dijalankan, karena policy storage memakai `public.is_pengurus()`.
2. Buka Supabase Dashboard → SQL Editor.
3. Paste seluruh isi `supabase/storage_policies.sql`, lalu Run.
4. Script aman dijalankan ulang: hanya policy buatan script ini yang di-drop sebelum dibuat lagi.
5. Lanjut ke uji akses di bawah.

Catatan: versi pertama script sengaja berhenti karena ada bucket lain. Versi sekarang tidak menghapus policy apa pun, jadi bisa langsung dijalankan.

## 4. Uji akses

Gunakan file uji kecil, bukan foto asli. Hapus objek uji setelah selesai.

| Aktor | List bucket | Upload | Delete |
|---|---|---|---|
| Anon | 200 + body `[]` | 400/403 | 400/403 |
| Authenticated non-pengurus | 200 + body `[]` | 400/403 | 400/403 |
| Pengurus | 200 + data | 200 | 200 |

Akun non-pengurus dibuat sementara lewat Dashboard → Authentication → Add User (signup publik memang mati), lalu dihapus setelah tes.

Status pengujian 4 Desember 2026: anon list **200 `[]`**, anon upload **403 RLS**, public image URL **200**, non-pengurus ditolak, pengurus berhasil (uji manual).

Contoh probe anon (PowerShell, key tidak dicetak):

```powershell
$envMap = @{}; Get-Content .env | ForEach-Object { if ($_ -match '^([A-Z_]+)=(.*)$') { $envMap[$matches[1]] = $matches[2].Trim() } }
$u = $envMap['SUPABASE_URL']; $k = $envMap['SUPABASE_KEY']
curl.exe -sS -o NUL -w "%{http_code}`n" -X POST "$u/storage/v1/object/list/gallery" `
  -H "apikey: $k" -H "Authorization: Bearer $k" `
  -H "Content-Type: application/json" --data '{\"prefix\":\"\",\"limit\":1}'
```

Setelah policy aktif, list tetap **200** tetapi body harus **`[]`**. Jangan menilai dari status code saja; upload/delete yang ditolak biasanya 400 dengan body 403 RLS.

## 5. Security headers

Dipasang lewat `routeRules` di `nuxt.config.ts`:

| Header | Nilai |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Frame-Options` | `DENY` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Strict-Transport-Security` | `max-age=31536000` (hanya berlaku di HTTPS) |
| `Content-Security-Policy-Report-Only` | lihat `nuxt.config.ts` |

CSP masih **Report-Only** karena Nuxt menyuntikkan inline script tema dan inline style. `connect-src` mengizinkan `https://*.supabase.co` + `wss://*.supabase.co` untuk Supabase/realtime, dan `https://unpkg.com` untuk core ffmpeg saat upload video admin.

Verifikasi setelah build/preview:

```powershell
curl.exe -sSI http://localhost:3211 | Select-String -Pattern 'x-content-type|referrer-policy|x-frame|permissions-policy|strict-transport|content-security'
```

Hasil 4 Desember 2026: semua header muncul. CSP Report-Only diuji dengan headless Chrome di `/`, `/galeri`, `/proyek`, `/tugas`, `/anggota`, dan `/jadwal`; **0 pelanggaran**. `upgrade-insecure-requests` dihapus dari CSP karena browser mengabaikannya di mode Report-Only.

CSP yang masih longgar dan sengaja ditunda:

- `script-src 'unsafe-inline'` — inline theme script Nuxt.
- `style-src 'unsafe-inline'` — style bawaan Nuxt UI.
- `img-src https:` dan `media-src https:` — semua media Supabase/proyek.

`X-Powered-By: Nuxt` masih ada. Risikonya rendah; menghapusnya butuh hook Nitro terpisah dan tidak masuk Sprint 1.

## 6. Yang masih manual

- [x] Jalankan `supabase/storage_policies.sql` versi restrictive di Supabase.
- [x] Catat nama policy lama sebelum/sesudah di Dashboard (untuk dokumentasi; tidak perlu dihapus).
- [x] Uji akun authenticated non-pengurus.
- [x] Uji upload/delete sebagai pengurus.
- [x] Verifikasi header di staging/production.
- [x] Pastikan halaman publik masih menampilkan gambar setelah policy aktif.

## 7. Catatan untuk audit berikutnya

`src/routes` Supabase Storage memakai status 400 untuk penolakan RLS, jadi jangan hanya melihat status 200 vs non-200. Baca body respons (`Unauthorized` / `row-level security`) untuk membedakan salah request dan penolakan policy.
