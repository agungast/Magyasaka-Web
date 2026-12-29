// Unggah langsung dari browser: kompres gambar ke WebP (orientasi EXIF tetap
// lurus, HEIC didukung) dan video ke MP4 via ffmpeg.wasm, lalu unggah ke
// Supabase Storage. Dipakai bersama oleh galeri dan proyek. Kompresi gambar
// memakai createImageBitmap + canvas; HEIC dikonversi dulu via heic-to.

import { thumb800PathFor, thumbPathFor } from '../utils/image'

const BUCKET = 'gallery'

// HEIC/HEIF tidak bisa didecode browser (selain Safari), jadi dideteksi lewat
// MIME atau ekstensi karena sebagian OS melaporkan type kosong.
export function isHeicFile(file: File): boolean {
  return /^image\/(heic|heif)$/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || isHeicFile(file)
}

export function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name)
}

export function isMediaFile(file: File): boolean {
  return isImageFile(file) || isVideoFile(file)
}

// Batasan ukuran file
export const MAX_IMAGE_SIZE_MB = 20 // 20MB untuk foto original
export const MAX_VIDEO_SIZE_MB = 200 // 200MB untuk video original
export const MAX_COMPRESSED_VIDEO_MB = 50 // Target max 50MB setelah kompresi

export function validateFileSize(file: File): { valid: boolean; error?: string } {
  const sizeMB = file.size / (1024 * 1024)
  
  if (isImageFile(file)) {
    if (sizeMB > MAX_IMAGE_SIZE_MB) {
      return {
        valid: false,
        error: `Ukuran foto maksimal ${MAX_IMAGE_SIZE_MB}MB. File ini ${sizeMB.toFixed(1)}MB.`
      }
    }
  } else if (isVideoFile(file)) {
    if (sizeMB > MAX_VIDEO_SIZE_MB) {
      return {
        valid: false,
        error: `Ukuran video maksimal ${MAX_VIDEO_SIZE_MB}MB. File ini ${sizeMB.toFixed(1)}MB. Kompres video terlebih dahulu menggunakan aplikasi eksternal.`
      }
    }
  }
  
  return { valid: true }
}

// Deteksi tipe media dari URL (path storage menyimpan ekstensi file).
export function isVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(url)
}

export function videoExt(file: File): string {
  const m = /\.(\w+)$/.exec(file.name)
  const ext = m?.[1]?.toLowerCase()
  if (ext && /^(mp4|webm|mov|m4v|ogg)$/.test(ext)) return ext
  if (file.type === 'video/webm') return 'webm'
  if (file.type === 'video/quicktime') return 'mov'
  return 'mp4'
}

// Unduh media lintas-origin lewat blob: atribut `download` diabaikan browser
// untuk URL beda origin (Supabase Storage), jadi file harus di-fetch dulu.
export async function fetchMediaBlob(url: string): Promise<Blob> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Unduhan gagal (HTTP ${res.status})`)
  return await res.blob()
}

export function saveBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Beri waktu browser memulai unduhan sebelum blob dilepas.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

export async function downloadMedia(url: string, filename: string): Promise<void> {
  saveBlob(await fetchMediaBlob(url), filename)
}

// Nama file aman untuk semua OS.
export function safeFilename(base: string): string {
  return base.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'media'
}

// Nama file unduhan: gabungan nama dasar + ekstensi asli dari URL storage.
export function mediaFilename(url: string, base: string): string {
  const clean = url.split('?')[0]!.split('#')[0]!
  const ext = /\.(\w{2,5})$/.exec(clean)?.[1]?.toLowerCase() || 'jpg'
  return `${safeFilename(base)}.${ext}`
}

// Foto disimpan sebagai WebP agar web ringan; saat diunduh dikonversi ke JPEG
// supaya langsung terbuka di galeri HP, Photos, dan Windows.
export function jpegFilename(base: string): string {
  return `${safeFilename(base)}.jpg`
}

// Konversi blob gambar apa pun (termasuk WebP) ke JPEG berlatar putih. Latar
// putih mencegah area transparan menjadi hitam di JPEG.
export async function imageToJpeg(blob: Blob, quality = 0.92): Promise<Blob> {
  const draw = async (source: CanvasImageSource, width: number, height: number): Promise<Blob> => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D tidak tersedia di browser ini')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(source, 0, 0)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        b => (b ? resolve(b) : reject(new Error('Gagal mengonversi ke JPEG'))),
        'image/jpeg',
        quality
      )
    })
  }

  try {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
    try {
      return await draw(bitmap, bitmap.width, bitmap.height)
    } finally {
      bitmap.close?.()
    }
  } catch {
    // Mundur: decode <img> untuk browser lama.
    const objectUrl = URL.createObjectURL(blob)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image()
        i.onload = () => resolve(i)
        i.onerror = () => reject(new Error('Gagal memuat gambar'))
        i.src = objectUrl
      })
      return await draw(img, img.naturalWidth, img.naturalHeight)
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }
}

// Kemas foto (sudah JPEG) menjadi satu ZIP. client-zip diimpor dinamis karena
// hanya dibutuhkan saat tombol unduh album diklik.
export async function zipPhotos(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const { downloadZip } = await import('client-zip')
  return await downloadZip(files.map(f => ({ name: f.name, input: f.blob }))).blob()
}

// Kompres File gambar menjadi Blob WebP. Sisi terpanjang diskalakan ke maxDim
// dan dikodekan ulang dengan `quality`. Orientasi EXIF dihormati lewat
// createImageBitmap({ imageOrientation: 'from-image' }) supaya foto ponsel
// tidak miring; mundur ke decode <img> bila API itu tidak tersedia.
export async function compressImage(file: File, maxDim = 1920, quality = 0.8): Promise<Blob> {
  // HEIC/HEIF tidak bisa didecode langsung browser non-Safari. Konversi ke
  // JPEG dulu lewat libheif (WASM) versi terbaru, diimpor dinamis agar tidak
  // membebani muat awal. heic2any sengaja tidak dipakai: libheif bawaannya
  // menolak HEIC dari iOS 18+ ("ERR_LIBHEIF format not supported").
  const source: Blob = isHeicFile(file)
    ? await (async () => {
        const { heicTo } = await import('heic-to')
        try {
          return await heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 })
        } catch (err) {
          throw new Error('Foto HEIC gagal dikonversi. Coba simpan ulang sebagai JPEG lalu unggah lagi.', { cause: err })
        }
      })()
    : file

  const draw = async (source: CanvasImageSource, sw: number, sh: number): Promise<Blob> => {
    let width = sw
    let height = sh
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height)
      width = Math.round(width * ratio)
      height = Math.round(height * ratio)
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D tidak tersedia di browser ini')
    ctx.drawImage(source, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Gagal mengompres ke WebP'))),
        'image/webp',
        quality
      )
    })
  }

  try {
    const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' })
    try {
      return await draw(bitmap, bitmap.width, bitmap.height)
    } finally {
      bitmap.close?.()
    }
  } catch {
    // Mundur: decode <img> (orientasi tidak dikoreksi pada browser lama)
    const objectUrl = URL.createObjectURL(source)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image()
        i.onload = () => resolve(i)
        i.onerror = () => reject(new Error('Gagal memuat gambar'))
        i.src = objectUrl
      })
      return await draw(img, img.naturalWidth, img.naturalHeight)
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }
}

// Buat thumbnail WebP (~400/800 px) dari gambar. Bukan untuk video.
// Mengembalikan null bila gambar tidak bisa didecode di browser ini.
export async function makeThumbnail(source: Blob, maxDim = 400, quality = 0.7): Promise<Blob | null> {
  if (typeof document === 'undefined') return null
  try {
    const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' })
    try {
      let width = bitmap.width
      let height = bitmap.height
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, width)
      canvas.height = Math.max(1, height)
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      return await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(b => resolve(b), 'image/webp', quality)
      })
    } finally {
      bitmap.close?.()
    }
  } catch {
    return null
  }
}

// Kompres video ke MP4 (H.264/AAC) dengan ffmpeg.wasm. Core single-thread
// diunduh on-demand dari CDN (tanpa perlu COOP/COEP). Sisi terpanjang dibatasi
// maxDim supaya file ringan tanpa upscale / distorsi.
let ffmpegPromise: Promise<any> | null = null
async function loadFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      try {
        const { FFmpeg } = await import('@ffmpeg/ffmpeg')
        const { toBlobURL } = await import('@ffmpeg/util')
        const base = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm'
        const ffmpeg = new FFmpeg()
        await ffmpeg.load({
          coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
          wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm')
        })
        return ffmpeg
      } catch (err) {
        // Reset promise agar bisa retry
        ffmpegPromise = null
        throw new Error('Gagal memuat kompresor video. Periksa koneksi internet.', { cause: err })
      }
    })()
  }
  return ffmpegPromise
}

// Timeout wrapper untuk kompresi video
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMsg: string): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout>
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error(errorMsg)), timeoutMs)
  })
  try {
    return await Promise.race([promise, timeoutPromise])
  } finally {
    clearTimeout(timeoutHandle!)
  }
}

// Estimasi durasi kompresi berdasarkan ukuran file (kasar)
export function estimateCompressionTime(fileSizeMB: number): string {
  if (fileSizeMB < 20) return '10-30 detik'
  if (fileSizeMB < 50) return '30-60 detik'
  if (fileSizeMB < 100) return '1-2 menit'
  return '2-5 menit atau lebih'
}

export function getVideoSizeCategory(fileSizeMB: number): 'small' | 'medium' | 'large' | 'xlarge' {
  if (fileSizeMB < 50) return 'small'
  if (fileSizeMB < 100) return 'medium'
  if (fileSizeMB < 200) return 'large'
  return 'xlarge'
}

export async function compressVideo(
  file: File,
  maxDim = 1280,
  crf = 28,
  timeoutMs = 120000, // 2 menit default timeout
  targetSizeMB = MAX_COMPRESSED_VIDEO_MB
): Promise<Blob> {
  const ffmpeg = await loadFFmpeg()
  const { fetchFile } = await import('@ffmpeg/util')
  const input = `in-${Date.now()}.${videoExt(file)}`
  const output = `out-${Date.now()}.mp4`
  
  const compressionTask = async () => {
    try {
      await ffmpeg.writeFile(input, await fetchFile(file))
      const scale = `scale=w='min(${maxDim},iw)':h='min(${maxDim},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`
      
      // Coba kompresi dengan CRF 28 dulu
      await ffmpeg.exec([
        '-i', input,
        '-vf', scale,
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf),
        '-c:a', 'aac', '-b:a', '128k',
        '-movflags', '+faststart',
        output
      ])
      
      const data = (await ffmpeg.readFile(output)) as Uint8Array
      const resultBlob = new Blob([data as unknown as BlobPart], { type: 'video/mp4' })
      
      // Jika hasil masih >50MB, tolak dan minta user kompres manual
      const resultSizeMB = resultBlob.size / (1024 * 1024)
      if (resultSizeMB > targetSizeMB) {
        throw new Error(`Video hasil kompresi masih ${resultSizeMB.toFixed(1)}MB (maks ${targetSizeMB}MB). Kompres lebih lanjut menggunakan aplikasi eksternal.`)
      }
      
      return resultBlob
    } finally {
      await ffmpeg.deleteFile(input).catch(() => {})
      await ffmpeg.deleteFile(output).catch(() => {})
    }
  }
  
  return await withTimeout(
    compressionTask(),
    timeoutMs,
    'Kompresi video timeout. File akan diunggah tanpa kompresi.'
  )
}

export interface UploadItem {
  file: File
  status: 'pending' | 'compressing' | 'uploading' | 'done' | 'error' | 'skipped-compression'
  progress: number
  error?: string
  url?: string
  /** Thumbnail 400px WebP di storage; null untuk video / jika gagal. */
  thumbUrl?: string | null
  compressionSkipped?: boolean
  skipReason?: string
  fileHash?: string
}

// Hitung SHA-256 dari konten file, hasilnya hex string 64 karakter.
// Dipakai untuk deteksi duplikat lintas-sesi di tabel photos.
export async function hashFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

export function useGalleryUpload() {
  const client = useSupabaseClient()

  // Unggah satu file media: kompres gambar ke WebP / video ke MP4, lalu simpan
  // di bucket `gallery` under <folder>/<unik>.<ext>. `folder` mis. albumId atau
  // `projects/<id>`.
  async function uploadOne(item: UploadItem, folder: string, skipCompression = false): Promise<string> {
    try {
      // Validasi ukuran file sebelum proses apapun
      const sizeCheck = validateFileSize(item.file)
      if (!sizeCheck.valid) {
        throw new Error(sizeCheck.error)
      }

      let blob: Blob = item.file
      let ext = 'bin'
      let contentType: string | undefined
      const isImage = isImageFile(item.file)

      if (isImage) {
        item.status = 'compressing'
        blob = await compressImage(item.file)
        ext = 'webp'
        contentType = 'image/webp'
      } else if (isVideoFile(item.file)) {
        const fileSizeMB = item.file.size / (1024 * 1024)
        const category = getVideoSizeCategory(fileSizeMB)
        
        // Skip kompresi untuk file >100MB atau jika user memilih skip
        if (skipCompression) {
          // Jika user pilih skip tapi file >100MB, tetap tolak
          if (fileSizeMB > 100) {
            throw new Error(`Video ${fileSizeMB.toFixed(1)}MB terlalu besar untuk diunggah tanpa kompresi. Kompres terlebih dahulu menggunakan aplikasi eksternal.`)
          }
          
          item.status = 'skipped-compression'
          item.compressionSkipped = true
          item.skipReason = 'Kompresi dilewati oleh user'
          blob = item.file
          ext = videoExt(item.file)
          contentType = item.file.type || undefined
        } else if (fileSizeMB > 100) {
          // Auto-reject video >100MB yang tidak di-skip manual
          throw new Error(`Video ${fileSizeMB.toFixed(1)}MB terlalu besar. Maksimal 100MB. Kompres video terlebih dahulu atau pilih "Upload Tanpa Kompresi" untuk video yang sudah dikompres.`)
        } else {
          item.status = 'compressing'
          
          // Timeout berdasarkan ukuran file
          const timeout = category === 'small' ? 60000 : category === 'medium' ? 120000 : 180000
          
          try {
            blob = await compressVideo(item.file, 1280, 28, timeout, MAX_COMPRESSED_VIDEO_MB)
            ext = 'mp4'
            contentType = 'video/mp4'
          } catch (compressionError: any) {
            const errMsg = compressionError?.message || ''
            
            // Jika hasil kompresi masih >50MB setelah berhasil, tolak
            if (errMsg.includes('masih')) {
              throw new Error('Video terlalu besar setelah kompresi. Gunakan aplikasi eksternal untuk kompres lebih lanjut.', { cause: compressionError })
            }
            
            // Untuk video <50MB yang gagal kompresi (ffmpeg error/timeout),
            // fallback: upload original daripada reject total
            console.warn('Kompresi video gagal, fallback upload original:', errMsg)
            item.compressionSkipped = true
            item.skipReason = errMsg.includes('memuat kompresor') 
              ? 'Kompresor gagal dimuat'
              : errMsg.includes('timeout')
                ? 'Kompresi terlalu lama'
                : 'Kompresi gagal'
            blob = item.file
            ext = videoExt(item.file)
            contentType = item.file.type || undefined
          }
        }
      } else {
        throw new Error('File bukan foto atau video')
      }

      // Hitung hash dari file original sebelum upload
      // (konsisten meski format berubah, mis. MOV→MP4 atau HEIC→WebP)
      try {
        item.fileHash = await hashFile(item.file)
      } catch {
        item.fileHash = undefined
      }

      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const path = `${folder}/${stamp}.${ext}`
      item.status = 'uploading'
      const { error } = await client.storage.from(BUCKET).upload(path, blob, {
        contentType,
        upsert: false
      })
      if (error) throw error

      // Thumbnail hanya untuk gambar; video tidak diproses sebagai gambar.
      item.thumbUrl = null
      if (isImage) {
        const [thumb, large] = await Promise.all([
          makeThumbnail(blob, 400, 0.7),
          makeThumbnail(blob, 800, 0.72)
        ])
        if (thumb) {
          const thumbPath = `${folder}/${stamp}-thumb.webp`
          const thumbErr = await client.storage.from(BUCKET).upload(thumbPath, thumb, { contentType: 'image/webp', upsert: false })
          if (!thumbErr.error) {
            item.thumbUrl = client.storage.from(BUCKET).getPublicUrl(thumbPath).data.publicUrl
          }
        }
        if (large) {
          const largePath = `${folder}/${stamp}-thumb-800.webp`
          // Best-effort: 800px hanya untuk srcset; kalau gagal, 400px tetap dipakai.
          await client.storage.from(BUCKET).upload(largePath, large, { contentType: 'image/webp', upsert: false }).catch(() => {})
        }
      }

      const { data } = client.storage.from(BUCKET).getPublicUrl(path)
      item.url = data.publicUrl
      item.status = 'done'
      item.progress = 100
      return item.url
    } catch (e: any) {
      item.status = 'error'
      item.error = e?.message || 'Gagal mengunggah'
      throw e
    }
  }

  // Hapus object storage dari URL publiknya (best-effort, abaikan jika gagal).
  async function removeFromStorage(publicUrl: string, allowedPrefix?: string | string[]): Promise<void> {
    try {
      const clean = publicUrl.split('?')[0]!.split('#')[0]!
      const parsed = new URL(clean)
      const config = useRuntimeConfig()
      const supabaseUrl = ((config.public as any).supabase?.url || (client as any).supabaseUrl) as string | undefined
      if (!supabaseUrl) return
      if (parsed.origin !== new URL(supabaseUrl).origin) return
      const prefix = `/storage/v1/object/public/${BUCKET}/`
      if (!parsed.pathname.startsWith(prefix)) return
      const path = decodeURIComponent(parsed.pathname.slice(prefix.length))
      if (!path) return
      const allowed = allowedPrefix ? (Array.isArray(allowedPrefix) ? allowedPrefix : [allowedPrefix]) : null
      if (allowed && !allowed.some(p => path.startsWith(p))) return
      const paths = [path]
      // Hapus juga thumbnail 400/800 yang dibuat pipeline; missing = best-effort.
      if (!isVideoUrl(clean)) {
        paths.push(thumbPathFor(path), thumb800PathFor(path))
      }
      await client.storage.from(BUCKET).remove(paths)
    } catch {
      /* ignore */
    }
  }

  return { uploadOne, removeFromStorage, bucket: BUCKET }
}
