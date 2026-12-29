<script setup lang="ts">

import { useMediaQuery } from '@vueuse/core'
import { useGalleryUpload, isMediaFile, isImageFile, isVideoFile, isVideoUrl, estimateCompressionTime, MAX_VIDEO_SIZE_MB, MAX_COMPRESSED_VIDEO_MB, validateFileSize, hashFile, type UploadItem } from '~/composables/useGalleryUpload'
import { isHttpUrl } from '~/utils/url'

useSeoMeta({ title: 'Kelola Galeri - Admin Magyasaka' })

const client = useSupabaseClient()
const { data: albums, refresh } = useAsyncData('admin-albums', async () => {
  const { data, error } = await client.from('albums').select('*, photos(*)').order('tanggal_kegiatan', { ascending: false })
  if (error) throw error
  return (data || []) as any[]
})

// Antrean pengajuan galeri; hanya yang masih pending yang ditampilkan.
// Dibatasi 100 baris tertua + kolom eksplisit agar halaman admin tetap ringan.
const SUBMISSION_QUEUE_LIMIT = 100
const { data: submissions, refresh: refreshSubmissions } = useAsyncData('admin-galeri-submissions', async () => {
  const { data, error } = await client
    .from('galeri_submissions')
    .select('id, nama, deskripsi, tanggal_kegiatan, media_method, media_urls, pengaju_nama, existing_album_id, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .range(0, SUBMISSION_QUEUE_LIMIT - 1)
  if (error) {
    // Jangan gagalkan seluruh halaman bila migration belum dijalankan.
    console.error('Gagal memuat pengajuan galeri:', error.message)
    return []
  }
  return (data || []) as any[]
})

const sortBy = ref('added-desc')
const filterFeatured = ref('semua')
const filterYear = ref('semua')
const searchQuery = ref('')

const sortOpts = [
  { label: 'Terbaru Ditambahkan', value: 'added-desc' },
  { label: 'Terlama Ditambahkan', value: 'added-asc' },
  { label: 'Tanggal Kegiatan Terbaru', value: 'tanggal-desc' },
  { label: 'Tanggal Kegiatan Terlama', value: 'tanggal-asc' }
]
const featuredOpts = [
  { label: 'Semua Album', value: 'semua' },
  { label: 'Album Unggulan', value: 'ya' },
  { label: 'Bukan Unggulan', value: 'tidak' }
]
const yearOf = (a: any) => (a.tanggal_kegiatan || '').slice(0, 4)
const yearOpts = computed(() => {
  const years = [...new Set((albums.value || []).map(yearOf).filter(Boolean))]
  return [
    { label: 'Semua Tahun', value: 'semua' },
    ...years.sort((a, b) => b.localeCompare(a)).map(y => ({ label: y, value: y }))
  ]
})

const filteredAlbums = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = (albums.value || []).filter((a: any) => {
    if (filterFeatured.value === 'ya' && !a.is_featured) return false
    if (filterFeatured.value === 'tidak' && a.is_featured) return false
    if (filterYear.value !== 'semua' && yearOf(a) !== filterYear.value) return false
    // Nama album adalah kunci utama; deskripsi ikut agar album lama tetap ketemu.
    if (q && ![a.nama, a.deskripsi].some(v => String(v || '').toLowerCase().includes(q))) return false
    return true
  })

  const time = (value: string | null | undefined) => {
    const t = value ? new Date(value).getTime() : Number.NaN
    return Number.isNaN(t) ? null : t
  }
  const byDate = (a: any, b: any, field: string, dir: 1 | -1) => {
    const ta = time(a[field])
    const tb = time(b[field])
    if (ta === tb) return 0
    if (ta === null) return 1
    if (tb === null) return -1
    return dir * (ta - tb)
  }

  switch (sortBy.value) {
    case 'tanggal-asc': return list.sort((a, b) => byDate(a, b, 'tanggal_kegiatan', 1))
    case 'added-desc': return list.sort((a, b) => byDate(a, b, 'created_at', -1))
    case 'added-asc': return list.sort((a, b) => byDate(a, b, 'created_at', 1))
    default: return list.sort((a, b) => byDate(a, b, 'tanggal_kegiatan', -1))
  }
})

const { page, total, pagedItems: pagedAlbums } = usePagination(filteredAlbums, 5)
watch([sortBy, filterFeatured, filterYear, searchQuery], () => { page.value = 1; clearAlbumSelection() })

// --- Seleksi album untuk hapus batch ---
const selectedAlbumIds = ref<Record<string, boolean>>({})
const selectedAlbumCount = computed(() => Object.keys(selectedAlbumIds.value).length)
const albumPageIds = computed(() => pagedAlbums.value.map((a: any) => a.id))
const allAlbumsSelected = computed(() => albumPageIds.value.length > 0 && albumPageIds.value.every(id => selectedAlbumIds.value[id]))
const someAlbumsSelected = computed(() => albumPageIds.value.some(id => selectedAlbumIds.value[id]))
const albumPageSelectState = computed<boolean | 'indeterminate'>(() => allAlbumsSelected.value ? true : someAlbumsSelected.value ? 'indeterminate' : false)

function isAlbumSelected(id: string) {
  return !!selectedAlbumIds.value[id]
}
function toggleAlbumSelected(id: string) {
  selectedAlbumIds.value = selectedAlbumIds.value[id]
    ? omitKey(selectedAlbumIds.value, id)
    : { ...selectedAlbumIds.value, [id]: true }
}
function toggleSelectAllAlbums() {
  if (allAlbumsSelected.value) {
    const ids = new Set(albumPageIds.value)
    selectedAlbumIds.value = Object.fromEntries(Object.entries(selectedAlbumIds.value).filter(([id]) => !ids.has(id)))
  } else {
    const next = { ...selectedAlbumIds.value }
    for (const id of albumPageIds.value) next[id] = true
    selectedAlbumIds.value = next
  }
}
function clearAlbumSelection() {
  selectedAlbumIds.value = {}
}

const toast = useToast()

const modalOpen = ref(false)
const editing = ref<any>(null)
const sourceSubmission = ref<any>(null)
const submissionsOpen = ref(false)
// Antrean pengajuan bisa panjang; tampilkan 5 per halaman.
const { page: submissionPage, total: submissionTotal, pagedItems: pagedSubmissions } = usePagination(submissions, 5)
watch(submissionsOpen, open => { if (open) submissionPage.value = 1 })
const form = ref({ nama: '', deskripsi: '', tanggal_kegiatan: '', is_featured: false })
const loading = ref(false)

const formErrors = ref({ nama: '' })

// Kuota album unggulan yang tampil di halaman Galeri user.
const FEATURED_LIMIT = 4
const featuredOthersCount = computed(() =>
  (albums.value || []).filter((a: any) => a.is_featured && a.id !== editing.value?.id).length
)
const featuredLimitReached = computed(() => featuredOthersCount.value >= FEATURED_LIMIT)

function clearErrors() {
  formErrors.value = { nama: '' }
}

function openCreate() {
  editing.value = null
  sourceSubmission.value = null
  form.value = { nama: '', deskripsi: '', tanggal_kegiatan: '', is_featured: false }
  clearErrors()
  modalOpen.value = true
}

// Isi form Tambah Album dari pengajuan publik; admin tetap melengkapi media.
function openCreateFromSubmission(s: any) {
  editing.value = null
  sourceSubmission.value = s
  form.value = {
    nama: s.nama || '',
    deskripsi: s.deskripsi || '',
    tanggal_kegiatan: s.tanggal_kegiatan || '',
    is_featured: false
  }
  clearErrors()
  submissionsOpen.value = false
  modalOpen.value = true
}

function openEdit(a: any) {
  editing.value = a
  sourceSubmission.value = null
  form.value = {
    nama: a.nama || '',
    deskripsi: a.deskripsi || '',
    tanggal_kegiatan: a.tanggal_kegiatan || '',
    is_featured: a.is_featured || false
  }
  clearErrors()
  modalOpen.value = true
}

async function save() {
  clearErrors()

  if (!form.value.nama.trim()) {
    formErrors.value.nama = 'Nama album wajib diisi'
    toast.add({ title: 'Formulir belum lengkap', description: 'Nama album wajib diisi sebelum menyimpan.', color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  if (form.value.is_featured && featuredLimitReached.value) {
    toast.add({ title: 'Batas album unggulan tercapai', description: `Maksimal ${FEATURED_LIMIT} album unggulan. Lepas salah satu album unggulan terlebih dahulu.`, color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  loading.value = true
  try {
    const payload = {
      nama: form.value.nama.trim(),
      deskripsi: form.value.deskripsi,
      tanggal_kegiatan: form.value.tanggal_kegiatan || null,
      is_featured: form.value.is_featured
    }
    if (editing.value) {
      const { error } = await client.from('albums').update(payload as any).eq('id', editing.value.id)
      if (error) throw error
    } else {
      const { data: created, error } = await client.from('albums').insert(payload as any).select('id').single()
      if (error) throw error
      if (sourceSubmission.value) {
        const { error: reviewError } = await client.from('galeri_submissions').update({
          status: 'diterima',
          album_id: created?.id ?? null,
          reviewed_at: new Date().toISOString()
        }).eq('id', sourceSubmission.value.id)
        if (reviewError) {
          toast.add({ title: 'Album tersimpan, status pengajuan gagal diubah', description: reviewError.message, color: 'error', icon: 'i-lucide-circle-x' })
        }
        toast.add({
          title: 'Album dari pengajuan dibuat',
          description: 'Buka album lalu unggah foto/video dari media pengaju.',
          color: 'success',
          icon: 'i-lucide-folder-check'
        })
        sourceSubmission.value = null
        await refreshSubmissions()
      }
    }
    modalOpen.value = false
    await refresh()
  } catch (e: any) {
    toast.add({ title: 'Gagal menyimpan', description: e.message, color: 'error', icon: 'i-lucide-circle-x' })
  } finally {
    loading.value = false
  }
}

async function rejectSubmission(s: any) {
  const { error } = await client.from('galeri_submissions').update({
    status: 'ditolak',
    reviewed_at: new Date().toISOString()
  }).eq('id', s.id)
  if (error) {
    toast.add({ title: 'Gagal menolak pengajuan', description: error.message, color: 'error', icon: 'i-lucide-circle-x' })
    return
  }
  toast.add({ title: 'Pengajuan ditolak', description: `Pengajuan dari ${s.pengaju_nama} tidak dipublikasikan.`, color: 'neutral', icon: 'i-lucide-inbox' })
  await refreshSubmissions()
  if (!submissions.value?.length) submissionsOpen.value = false
}

const albumNameById = (id?: string | null) =>
  (albums.value || []).find((a: any) => a.id === id)?.nama || 'album yang dipilih'

// Tutup pengajuan tanpa membuat album: media sudah diunduh dan akan
// ditambahkan ke album yang sudah ada.
async function markSubmissionDone(s: any) {
  const { error } = await client.from('galeri_submissions').update({
    status: 'diterima',
    album_id: s.existing_album_id ?? null,
    reviewed_at: new Date().toISOString()
  }).eq('id', s.id)
  if (error) {
    toast.add({ title: 'Gagal menandai pengajuan', description: error.message, color: 'error', icon: 'i-lucide-circle-x' })
    return
  }
  toast.add({
    title: 'Pengajuan ditandai sudah',
    description: s.existing_album_id
      ? `Media dari ${s.pengaju_nama} siap ditambahkan ke album "${albumNameById(s.existing_album_id)}".`
      : `Media dari ${s.pengaju_nama} siap ditambahkan ke album yang sudah ada.`,
    color: 'success',
    icon: 'i-lucide-check'
  })
  await refreshSubmissions()
  if (!submissions.value?.length) submissionsOpen.value = false
}

const deleteModalOpen = ref(false)
const deleteTitle = ref('Hapus Data')
const deleteDesc = ref('Apakah Anda yakin ingin menghapus data ini?')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDeleteAlbum(a: any) {
  deleteTitle.value = 'Hapus Album Galeri'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus album "${a.nama}" beserta seluruh foto di dalamnya? Tindakan ini bersifat permanen.`
  pendingDeleteAction = async () => {
    for (const p of a.photos || []) await removeFromStorage(p.url, `${a.id}/`)
    const { error } = await client.from('albums').delete().eq('id', a.id)
    if (error) throw error
    selectedAlbumIds.value = omitKey(selectedAlbumIds.value, a.id)
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmBulkDeleteAlbums() {
  const ids = Object.keys(selectedAlbumIds.value)
  if (!ids.length) return
  const albumsToDelete = (albums.value || []).filter((a: any) => ids.includes(a.id))
  deleteTitle.value = 'Hapus Album Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} album yang dipilih beserta seluruh foto di dalamnya? Tindakan ini bersifat permanen.`
  pendingDeleteAction = async () => {
    for (const a of albumsToDelete) {
      for (const p of a.photos || []) {
        if (p.url) await removeFromStorage(p.url, `${a.id}/`)
      }
    }
    const { error } = await client.from('albums').delete().in('id', ids)
    if (error) throw error
    clearAlbumSelection()
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmDeletePhoto(p: any) {
  deleteTitle.value = 'Hapus Foto'
  deleteDesc.value = 'Apakah Anda yakin ingin menghapus foto ini dari album? Tindakan ini bersifat permanen.'
  pendingDeleteAction = async () => {
    // activeAlbum hanya diisi saat modal unggah dibuka. Saat menghapus dari
    // kartu album, ambil albumnya dari data yang sudah dimuat.
    const album = albums.value?.find((a: any) => a.id === p.album_id)
    const { error } = await client.from('photos').delete().eq('id', p.id)
    if (error) throw error
    await removeFromStorage(p.url, `${p.album_id}/`)
    if (album?.cover_url === p.url) {
      const sisa = (album.photos || []).filter((x: any) => x.id !== p.id && !isVideoUrl(x.url))
      const { error: coverError } = await client.from('albums')
        .update({ cover_url: sisa[0]?.url || null, cover_thumb_url: sisa[0]?.thumb_url || null } as any).eq('id', album.id)
      if (coverError) toast.add({ title: 'Gagal memperbarui cover', description: coverError.message, color: 'error', icon: 'i-lucide-circle-x' })
    }
    await refresh()
  }
  deleteModalOpen.value = true
}

async function executeDelete() {
  if (!pendingDeleteAction) return
  deleteLoading.value = true
  try {
    await pendingDeleteAction()
    deleteModalOpen.value = false
  } catch (e: any) {
    toast.add({ title: 'Gagal menghapus', description: e.message, color: 'error', icon: 'i-lucide-circle-x' })
  } finally {
    deleteLoading.value = false
  }
}

// Unggah foto/video langsung dari browser (kompres ke WebP) ke Supabase Storage.
const { uploadOne, removeFromStorage } = useGalleryUpload()
const photoModal = ref(false)
const activeAlbum = ref<any>(null)
const uploadItems = ref<UploadItem[]>([])
const uploading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const folderInput = ref<HTMLInputElement | null>(null)
const dragOver = ref(false)
const uploadWarnings = ref<{ file: File; fileSizeMB: number; estimatedTime: string; category: 'warning' | 'error'; message: string }[]>([])
// Set untuk tracking file: kombinasi nama+ukuran untuk deteksi duplikat dalam sesi
const addedFiles = ref<Set<string>>(new Set())
// Map hash foto yang sudah ada di album (dimuat saat buka modal)
const existingHashes = ref<Set<string>>(new Set())
// Atribut non-standar untuk input pemilih folder (webkitdirectory).
const folderInputAttrs = { webkitdirectory: '', directory: '' }

// Key unik berdasarkan nama file + ukuran (cukup untuk kebanyakan kasus)
function getFileKey(file: File): string {
  return `${file.name}|${file.size}`
}

async function openPhotos(a: any) {
  activeAlbum.value = a
  uploadItems.value = []
  uploadWarnings.value = []
  addedFiles.value.clear()
  existingHashes.value.clear()
  uploading.value = false
  photoModal.value = true

  // Muat hash foto yang sudah ada di album dari database
  if (a.id) {
    const { data } = await client
      .from('photos')
      .select('file_hash')
      .eq('album_id', a.id)
      .not('file_hash', 'is', null)
    if (data) {
      for (const row of data) {
        if (row.file_hash) existingHashes.value.add(row.file_hash)
      }
    }
  }
}

// Kartu album hanya menampilkan sebagian foto; sisanya lewat tombol "Lihat semua".
// 7 preview + 1 kotak "tambah" = 2 baris penuh pada grid 4 kolom di mobile.
const PHOTO_PREVIEW_LIMIT = 7
// Saat "Lihat semua", media dirender per halaman agar tidak membuka semua foto/video sekaligus (bikin lag).
const PHOTO_PAGE_SIZE = 16
// Mobile: 3 nomor halaman (bukan 1 seperti galeri publik) supaya navigasi tetap informatif;
// desktop tetap 5. Arrow & double arrow selalu tampil karena showControls default aktif.
const isDesktop = useMediaQuery('(min-width: 768px)')
const albumPaginationSiblingCount = computed(() => (isDesktop.value ? 2 : 1))
const expandedAlbums = ref<string[]>([])
const albumPages = ref<Record<string, number>>({})

function albumPageCount(album: any) {
  return Math.max(1, Math.ceil((album.photos?.length || 0) / PHOTO_PAGE_SIZE))
}
function albumPage(album: any) {
  return Math.min(albumPages.value[album.id] || 1, albumPageCount(album))
}
function photoOffset(album: any) {
  return expandedAlbums.value.includes(album.id) ? (albumPage(album) - 1) * PHOTO_PAGE_SIZE : 0
}
function previewPhotos(album: any): any[] {
  const photos = album.photos || []
  if (!expandedAlbums.value.includes(album.id)) return photos.slice(0, PHOTO_PREVIEW_LIMIT)
  const start = (albumPage(album) - 1) * PHOTO_PAGE_SIZE
  return photos.slice(start, start + PHOTO_PAGE_SIZE)
}
function setAlbumPage(album: any, value: number) {
  albumPages.value = { ...albumPages.value, [album.id]: value }
}
function toggleExpand(id: string) {
  if (expandedAlbums.value.includes(id)) {
    expandedAlbums.value = expandedAlbums.value.filter(x => x !== id)
  } else {
    expandedAlbums.value = [...expandedAlbums.value, id]
    albumPages.value = { ...albumPages.value, [id]: 1 }
  }
}

// --- Seleksi foto untuk hapus batch ---
// selectMode: { [albumId]: true } — album yang sedang dalam mode pilih
const selectMode = ref<Record<string, boolean>>({})
// selectedPhotos: { [albumId]: { [photoId]: true } }
const selectedPhotos = ref<Record<string, Record<string, boolean>>>({})

function isSelectMode(albumId: string) {
  return !!selectMode.value[albumId]
}
function enterSelectMode(albumId: string) {
  selectMode.value = { ...selectMode.value, [albumId]: true }
  if (!selectedPhotos.value[albumId]) {
    selectedPhotos.value = { ...selectedPhotos.value, [albumId]: {} }
  }
}
// Record tanpa satu key — pengganti `delete` yang dilarang eslint.
function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
}
function exitSelectMode(albumId: string) {
  selectMode.value = omitKey(selectMode.value, albumId)
  selectedPhotos.value = omitKey(selectedPhotos.value, albumId)
}
function isPhotoSelected(albumId: string, photoId: string) {
  return !!selectedPhotos.value[albumId]?.[photoId]
}
function togglePhotoSelect(albumId: string, photoId: string) {
  const cur = selectedPhotos.value[albumId] || {}
  const next = cur[photoId] ? omitKey(cur, photoId) : { ...cur, [photoId]: true }
  selectedPhotos.value = { ...selectedPhotos.value, [albumId]: next }
}
function selectedCount(albumId: string) {
  return Object.keys(selectedPhotos.value[albumId] || {}).length
}
function selectAll(album: any) {
  const all: Record<string, boolean> = {}
  for (const p of (album.photos || [])) all[p.id] = true
  selectedPhotos.value = { ...selectedPhotos.value, [album.id]: all }
}
function clearSelection(albumId: string) {
  selectedPhotos.value = { ...selectedPhotos.value, [albumId]: {} }
}

const bulkDeleteLoading = ref(false)

function confirmBulkDelete(album: any) {
  const ids = Object.keys(selectedPhotos.value[album.id] || {})
  if (!ids.length) return
  const photos = (album.photos || []).filter((p: any) => ids.includes(p.id))
  deleteTitle.value = 'Hapus Foto Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} foto yang dipilih dari album "${album.nama}"? Tindakan ini bersifat permanen.`
  pendingDeleteAction = async () => {
    bulkDeleteLoading.value = true
    try {
      const { error } = await client.from('photos').delete().in('id', ids)
      if (error) throw error
      await Promise.all(photos.map((p: any) => removeFromStorage(p.url, `${album.id}/`)))
      const deletedUrls = new Set(photos.map((p: any) => p.url))
      if (deletedUrls.has(album.cover_url)) {
        const sisa = (album.photos || []).filter((p: any) => !ids.includes(p.id) && !isVideoUrl(p.url))
        const { error: coverError } = await client.from('albums')
          .update({ cover_url: sisa[0]?.url || null, cover_thumb_url: sisa[0]?.thumb_url || null } as any).eq('id', album.id)
        if (coverError) toast.add({ title: 'Gagal memperbarui cover', description: coverError.message, color: 'error', icon: 'i-lucide-circle-x' })
      }
      exitSelectMode(album.id)
      await refresh()
    } finally {
      bulkDeleteLoading.value = false
    }
  }
  deleteModalOpen.value = true
}

async function addFiles(files: FileList | File[] | null) {
  if (!files) return
  let skippedDuplicates = 0

  for (const f of Array.from(files)) {
    if (!isMediaFile(f)) continue

    // Cek duplikat sesi (nama+ukuran) — cepat, tanpa hash
    const fileKey = getFileKey(f)
    if (addedFiles.value.has(fileKey)) {
      skippedDuplicates++
      continue
    }

    // Validasi ukuran
    const sizeCheck = validateFileSize(f)
    if (!sizeCheck.valid) {
      uploadWarnings.value.push({
        file: f,
        fileSizeMB: f.size / (1024 * 1024),
        estimatedTime: '',
        category: 'error',
        message: sizeCheck.error!
      })
      continue
    }

    // Cek duplikat lintas-sesi via SHA-256 hash terhadap foto yang sudah ada di album
    let hash: string | undefined
    try {
      hash = await hashFile(f)
      if (existingHashes.value.has(hash)) {
        skippedDuplicates++
        continue
      }
    } catch {
      // Jika hash gagal, lanjut saja tanpa cek lintas-sesi
    }

    // Tambahkan ke daftar
    addedFiles.value.add(fileKey)
    uploadItems.value.push({ file: f, status: 'pending', progress: 0, fileHash: hash })

    // Peringatkan video berukuran besar
    if (isVideoFile(f)) {
      const fileSizeMB = f.size / (1024 * 1024)
      if (fileSizeMB >= 50 && fileSizeMB <= MAX_VIDEO_SIZE_MB) {
        uploadWarnings.value.push({
          file: f,
          fileSizeMB,
          estimatedTime: estimateCompressionTime(fileSizeMB),
          category: 'warning',
          message: fileSizeMB > 100
            ? `Video ini tidak bisa diunggah dengan kompresi otomatis. Pilih "Upload Tanpa Kompresi" jika video sudah dikompres (maks ${MAX_COMPRESSED_VIDEO_MB}MB hasil).`
            : `Video besar akan memakan waktu kompresi sekitar ${estimateCompressionTime(fileSizeMB)}. Anda bisa mengunggah langsung tanpa kompresi untuk mempercepat (maks ${MAX_COMPRESSED_VIDEO_MB}MB).`
        })
      }
    }
  }

  if (skippedDuplicates > 0) {
    toast.add({
      title: 'File duplikat dilewati',
      description: `${skippedDuplicates} file sudah ada di album ini dan tidak ditambahkan lagi.`,
      color: 'info',
      icon: 'i-lucide-info'
    })
  }
}

function onFileChange(e: Event) {
  const t = e.target as HTMLInputElement
  addFiles(t.files)
  t.value = ''
}
function onFolderChange(e: Event) {
  const t = e.target as HTMLInputElement
  addFiles(t.files)
  t.value = ''
}
function onDrop(e: DragEvent) {
  dragOver.value = false
  if (e.dataTransfer?.files) addFiles(e.dataTransfer.files)
}
function removeItem(i: number) {
  const item = uploadItems.value[i]
  if (item) {
    const fileKey = getFileKey(item.file)
    addedFiles.value.delete(fileKey)
  }
  uploadItems.value.splice(i, 1)
}

const doneCount = computed(() => uploadItems.value.filter(i => i.status === 'done').length)
const errorCount = computed(() => uploadItems.value.filter(i => i.status === 'error').length)
const pendingCount = computed(() => uploadItems.value.filter(i => i.status === 'pending' || i.status === 'error').length)

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
function statusText(item: UploadItem) {
  if (item.status === 'error') return item.error || 'Gagal'
  if (item.status === 'compressing') return 'Mengompres'
  if (item.status === 'uploading') return 'Mengunggah'
  if (item.status === 'done') return 'Selesai'
  if (item.status === 'skipped-compression') return 'Upload tanpa kompresi'
  return 'Menunggu'
}

function dismissWarning(file: File) {
  uploadWarnings.value = uploadWarnings.value.filter(w => w.file !== file)
}

async function uploadWithSkip(item: UploadItem, skipCompression: boolean) {
  try {
    const url = await uploadOne(item, activeAlbum.value.id, skipCompression)
    if (isImageFile(item.file)) return url
    return url
  } catch {
    /* status sudah di-set ke error oleh uploadOne */
    return null
  }
}

async function startUpload() {
  if (!activeAlbum.value || uploading.value) return
  const batch = uploadItems.value.filter(i => i.status === 'pending' || i.status === 'error')
  if (!batch.length) return
  uploading.value = true
  const imageUrls: { url: string; thumb?: string | null }[] = []
  for (const item of batch) {
    dismissWarning(item.file)
    const url = await uploadWithSkip(item, false)
    if (url && isImageFile(item.file)) imageUrls.push({ url, thumb: item.thumbUrl ?? null })
  }
  // Simpan foto yang berhasil ke tabel photos
  const doneInBatch = batch.filter(i => i.status === 'done' && i.url)
  const failedInBatch = batch.filter(i => i.status === 'error')
  if (doneInBatch.length) {
    const rows = doneInBatch.map(i => ({
      album_id: activeAlbum.value.id,
      url: i.url as string,
      thumb_url: i.thumbUrl || null,
      caption: null,
      file_hash: i.fileHash || null
    }))
    const { error } = await client.from('photos').insert(rows as any)
    if (error) toast.add({ title: 'Gagal menyimpan foto', description: error.message, color: 'error', icon: 'i-lucide-circle-x' })
    for (const i of doneInBatch) {
      if (i.fileHash) existingHashes.value.add(i.fileHash)
    }
    if (!activeAlbum.value.cover_url && imageUrls.length) {
      await client.from('albums').update({ cover_url: imageUrls[0]!.url, cover_thumb_url: imageUrls[0]!.thumb ?? null } as any).eq('id', activeAlbum.value.id)
    }
    await refresh()
  }
  uploading.value = false

  // Notifikasi hasil upload
  if (doneInBatch.length && !failedInBatch.length) {
    toast.add({
      title: 'Upload selesai',
      description: `${doneInBatch.length} file berhasil diunggah ke album "${activeAlbum.value.nama}".`,
      color: 'success',
      icon: 'i-lucide-circle-check'
    })
  } else if (doneInBatch.length && failedInBatch.length) {
    toast.add({
      title: 'Upload selesai dengan error',
      description: `${doneInBatch.length} berhasil, ${failedInBatch.length} gagal. Periksa item yang gagal dan coba lagi.`,
      color: 'warning',
      icon: 'i-lucide-triangle-alert'
    })
  } else if (!doneInBatch.length && failedInBatch.length) {
    toast.add({
      title: 'Upload gagal',
      description: `Semua ${failedInBatch.length} file gagal diunggah. Periksa koneksi dan coba lagi.`,
      color: 'error',
      icon: 'i-lucide-circle-x'
    })
  }
}

async function skipCompressionAndUpload(item: UploadItem) {
  if (!activeAlbum.value) return
  dismissWarning(item.file)
  uploading.value = true
  const url = await uploadWithSkip(item, true)
  if (url && item.status === 'done') {
    const { error } = await client.from('photos').insert({
      album_id: activeAlbum.value.id,
      url,
      thumb_url: item.thumbUrl || null,
      caption: null,
      file_hash: item.fileHash || null
    } as any)
    if (error) {
      toast.add({ title: 'Gagal menyimpan', description: error.message, color: 'error', icon: 'i-lucide-circle-x' })
    } else {
      if (item.fileHash) existingHashes.value.add(item.fileHash)
      await refresh()
      toast.add({
        title: 'Upload selesai',
        description: `"${item.file.name}" berhasil diunggah ke album "${activeAlbum.value.nama}".`,
        color: 'success',
        icon: 'i-lucide-circle-check'
      })
    }
  } else if (item.status === 'error') {
    toast.add({
      title: 'Upload gagal',
      description: item.error || 'File gagal diunggah. Periksa koneksi dan coba lagi.',
      color: 'error',
      icon: 'i-lucide-circle-x'
    })
  }
  uploading.value = false
}

async function setCover(albumId: string, url: string, thumbUrl?: string | null) {
  const { error } = await client.from('albums').update({ cover_url: url, cover_thumb_url: thumbUrl ?? null } as any).eq('id', albumId)
  if (error) {
    toast.add({ title: 'Gagal memperbarui cover', description: error.message, color: 'error', icon: 'i-lucide-circle-x' })
    return false
  }
  await refresh()
  return true
}

// Lightbox: admin bisa melihat foto/video ukuran penuh dari album.
const lightboxOpen = ref(false)
const lightboxAlbum = ref<any>(null)
const lightboxPhotos = ref<any[]>([])
const lightboxIndex = ref(0)
const lightboxPhoto = computed(() => lightboxPhotos.value[lightboxIndex.value])

function openLightbox(album: any, index: number | string) {
  lightboxAlbum.value = album
  lightboxPhotos.value = album?.photos || []
  lightboxIndex.value = Number(index)
  lightboxOpen.value = true
}

// Jadikan foto yang sedang dilihat sebagai cover album, tanpa menutup lightbox.
const coverSaving = ref(false)
async function setCoverFromLightbox() {
  if (!lightboxAlbum.value || !lightboxPhoto.value || isVideoUrl(lightboxPhoto.value.url) || coverSaving.value) return
  coverSaving.value = true
  try {
    const url = lightboxPhoto.value.url
    if (await setCover(lightboxAlbum.value.id, url, lightboxPhoto.value.thumb_url)) lightboxAlbum.value.cover_url = url
  } finally {
    coverSaving.value = false
  }
}
function closeLightbox() {
  lightboxOpen.value = false
}
// Hapus foto yang sedang dilihat; lightbox tetap terbuka ke foto berikutnya.
function confirmDeleteFromLightbox() {
  const photo = lightboxPhoto.value
  if (!photo) return
  confirmDeletePhoto(photo)
  const remove = pendingDeleteAction!
  pendingDeleteAction = async () => {
    await remove()
    lightboxAlbum.value = albums.value?.find((a: any) => a.id === lightboxAlbum.value?.id) || lightboxAlbum.value
    lightboxPhotos.value = lightboxPhotos.value.filter((p: any) => p.id !== photo.id)
    if (!lightboxPhotos.value.length) closeLightbox()
    else if (lightboxIndex.value >= lightboxPhotos.value.length) lightboxIndex.value = lightboxPhotos.value.length - 1
  }
}
function nextPhoto() {
  if (lightboxIndex.value < lightboxPhotos.value.length - 1) lightboxIndex.value++
}
function prevPhoto() {
  if (lightboxIndex.value > 0) lightboxIndex.value--
}

if (import.meta.client) {
  useEventListener(document, 'keydown', (e: KeyboardEvent) => {
    if (!lightboxOpen.value || deleteModalOpen.value) return
    if (e.key === 'ArrowRight') nextPhoto()
    if (e.key === 'ArrowLeft') prevPhoto()
    if (e.key === 'Escape') closeLightbox()
  })
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-lg font-semibold flex items-center gap-2">
        <UIcon name="i-lucide-image" class="text-primary" />
        Kelola Galeri
      </h2>
      <div class="flex items-center gap-2">
        <UButton
          v-if="submissions?.length"
          color="primary"
          variant="subtle"
          icon="i-lucide-inbox"
          :label="`Pengajuan Media (${submissions.length})`"
          @click="submissionsOpen = true"
        />
        <UButton label="Tambah Album" icon="i-lucide-plus" @click="openCreate" />
      </div>
    </div>

    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
      <USelect v-model="sortBy" :items="sortOpts" size="sm" class="sm:w-56" aria-label="Urutkan album" />
      <USelect v-model="filterFeatured" :items="featuredOpts" size="sm" class="sm:w-44" aria-label="Filter status unggulan" />
      <USelect v-model="filterYear" :items="yearOpts" size="sm" class="sm:w-36" aria-label="Filter tahun kegiatan" />
      <UInput v-model="searchQuery" placeholder="Cari nama atau deskripsi album..." size="sm" class="sm:w-60" aria-label="Cari album" />
      <div class="flex items-center gap-2 sm:ml-auto">
        <UCheckbox
          v-if="pagedAlbums.length"
          :model-value="albumPageSelectState"
          label="Pilih semua"
          aria-label="Pilih semua album di halaman ini"
          @update:model-value="toggleSelectAllAlbums"
        />
        <p class="text-xs text-muted">{{ total }} album</p>
        <template v-if="selectedAlbumCount">
          <UButton size="xs" color="error" variant="subtle" icon="i-lucide-trash-2" :label="`Hapus ${selectedAlbumCount} Terpilih`" @click="confirmBulkDeleteAlbums" />
          <UButton size="xs" variant="ghost" label="Batal" @click="clearAlbumSelection" />
        </template>
      </div>
    </div>

    <div class="space-y-3">
      <UCard v-for="album in pagedAlbums" :key="album.id" :class="isAlbumSelected(album.id) ? 'ring-2 ring-primary/40' : ''">
        <div class="flex items-start justify-between gap-3 mb-3">
          <div class="flex min-w-0 items-start gap-2">
            <UCheckbox
              class="mt-0.5"
              :model-value="isAlbumSelected(album.id)"
              :aria-label="`Pilih album ${album.nama}`"
              @update:model-value="toggleAlbumSelected(album.id)"
            />
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="font-semibold">{{ album.nama }}</h3>
                <UBadge v-if="album.is_featured" label="Unggulan" icon="i-lucide-star" color="warning" variant="subtle" size="xs" />
              </div>
              <p class="text-xs text-muted">
                <span v-if="album.tanggal_kegiatan">{{ album.tanggal_kegiatan }} · </span>{{ album.photos?.length || 0 }} foto/video
              </p>
              <p class="text-sm text-muted">{{ album.deskripsi }}</p>
            </div>
          </div>
          <div class="hidden md:flex shrink-0 gap-1">
            <UButton
              v-if="(album.photos?.length || 0) > 0"
              size="xs"
              variant="ghost"
              :color="isSelectMode(album.id) ? 'primary' : 'neutral'"
              :icon="isSelectMode(album.id) ? 'i-lucide-square-check' : 'i-lucide-square-dashed-mouse-pointer'"
              :title="isSelectMode(album.id) ? 'Keluar mode pilih' : 'Pilih foto'"
              :aria-label="isSelectMode(album.id) ? 'Keluar mode pilih' : 'Pilih foto'"
              @click="isSelectMode(album.id) ? exitSelectMode(album.id) : enterSelectMode(album.id)"
            />
            <UButton size="xs" variant="ghost" icon="i-lucide-images" @click="openPhotos(album)" />
            <UButton size="xs" variant="ghost" icon="i-lucide-edit" @click="openEdit(album)" />
            <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="confirmDeleteAlbum(album)" />
          </div>
        </div>

        <div class="grid grid-cols-4 gap-2 lg:grid-cols-8">
          <div
            v-for="(p, pi) in previewPhotos(album)"
            :key="p.id"
            class="relative group aspect-square"
            :class="isSelectMode(album.id) ? 'cursor-pointer' : ''"
            @click="isSelectMode(album.id) ? togglePhotoSelect(album.id, p.id) : undefined"
          >
            <!-- Media -->
            <video
              v-if="isVideoUrl(p.url)"
              :src="p.url"
              class="w-full h-full object-cover rounded transition-opacity"
              :class="isSelectMode(album.id) ? '' : 'cursor-zoom-in'"
              preload="metadata"
              muted
              @click.stop="isSelectMode(album.id) ? togglePhotoSelect(album.id, p.id) : openLightbox(album, photoOffset(album) + pi)"
            />
            <img
              v-else
              :src="p.url"
              class="w-full h-full object-cover rounded transition-opacity"
              :class="isSelectMode(album.id) ? '' : 'cursor-zoom-in'"
              @click.stop="isSelectMode(album.id) ? togglePhotoSelect(album.id, p.id) : openLightbox(album, photoOffset(album) + pi)"
            />

            <!-- Overlay seleksi — pointer-events-none agar tidak memblok klik ke wrapper -->
            <template v-if="isSelectMode(album.id)">
              <div
                class="absolute inset-0 rounded pointer-events-none transition-colors"
                :class="isPhotoSelected(album.id, p.id) ? 'bg-primary/30 ring-2 ring-primary ring-inset' : 'bg-black/0 hover:bg-black/20'"
              />
              <div
                class="absolute top-1.5 left-1.5 w-5 h-5 rounded-full border-2 flex items-center justify-center pointer-events-none transition-colors shadow-sm"
                :class="isPhotoSelected(album.id, p.id) ? 'bg-primary border-primary' : 'bg-black/30 border-white/70'"
              >
                <UIcon v-if="isPhotoSelected(album.id, p.id)" name="i-lucide-check" class="text-white w-3 h-3" />
              </div>
            </template>

            <!-- Tombol cover & badge (hanya di luar mode pilih) -->
            <template v-else>
              <button
                v-if="!isVideoUrl(p.url) && p.url !== album.cover_url"
                class="absolute top-1 left-1 bg-primary/80 hover:bg-primary text-white rounded-full p-1 text-xs opacity-100 md:opacity-0 md:group-hover:opacity-100"
                title="Jadikan thumbnail album"
                aria-label="Jadikan thumbnail album"
                @click="setCover(album.id, p.url, p.thumb_url)"
              >
                <UIcon name="i-lucide-star" class="text-xs" />
              </button>
              <span v-if="p.url === album.cover_url" class="absolute top-1 left-1 bg-primary text-white rounded-full px-1.5 py-0.5 text-xs">Cover</span>
              <button
                class="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 md:w-4 md:h-4 text-xs flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100"
                aria-label="Hapus foto"
                @click="confirmDeletePhoto(p)"
              >×</button>
            </template>
          </div>

          <!-- Tombol tambah (sembunyikan saat mode pilih) -->
          <button
            v-if="!isSelectMode(album.id)"
            class="aspect-square border border-dashed border-default rounded flex items-center justify-center hover:border-primary/50 hover:text-primary transition-colors"
            aria-label="Tambah foto/video"
            @click="openPhotos(album)"
          >
            <UIcon name="i-lucide-plus" />
          </button>
        </div>

        <!-- Pagination dalam album saat "Lihat semua" -->
        <div
          v-if="expandedAlbums.includes(album.id) && albumPageCount(album) > 1"
          class="mt-3 flex flex-col sm:flex-row items-center justify-between gap-2"
        >
          <p class="text-xs text-muted">
            Halaman {{ albumPage(album) }} dari {{ albumPageCount(album) }} · {{ album.photos.length }} foto/video
          </p>
          <UPagination
            :page="albumPage(album)"
            :total="album.photos.length"
            :items-per-page="PHOTO_PAGE_SIZE"
            :sibling-count="albumPaginationSiblingCount"
            size="sm"
            @update:page="setAlbumPage(album, $event)"
          />
        </div>

        <!-- Toolbar seleksi -->
        <div
          v-if="isSelectMode(album.id)"
          class="mt-3 flex items-center gap-2 flex-wrap p-2.5 rounded-xl bg-default/60 border border-default/40"
        >
          <span class="text-xs font-semibold text-default mr-1">
            {{ selectedCount(album.id) }} dipilih
          </span>
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            label="Pilih Semua"
            icon="i-lucide-check-check"
            @click="selectAll(album)"
          />
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            label="Batal Pilih"
            icon="i-lucide-x"
            @click="clearSelection(album.id)"
          />
          <UButton
            size="xs"
            color="error"
            variant="solid"
            :disabled="selectedCount(album.id) === 0"
            :label="`Hapus ${selectedCount(album.id) > 0 ? selectedCount(album.id) + ' Foto' : 'Terpilih'}`"
            icon="i-lucide-trash-2"
            class="ml-auto"
            @click="confirmBulkDelete(album)"
          />
        </div>

        <UButton
          v-if="(album.photos?.length || 0) > PHOTO_PREVIEW_LIMIT"
          size="xs"
          variant="ghost"
          class="mt-2"
          :trailing-icon="expandedAlbums.includes(album.id) ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
          :label="expandedAlbums.includes(album.id) ? 'Sembunyikan' : `Lihat semua ${album.photos.length} foto/video`"
          @click="toggleExpand(album.id)"
        />
        <div class="flex md:hidden items-center justify-end gap-1 pt-2 mt-3 -mr-3 -mb-1 border-t border-default/50">
          <UButton
            v-if="(album.photos?.length || 0) > 0"
            size="xs"
            variant="ghost"
            :color="isSelectMode(album.id) ? 'primary' : 'neutral'"
            :icon="isSelectMode(album.id) ? 'i-lucide-square-check' : 'i-lucide-square-dashed-mouse-pointer'"
            :title="isSelectMode(album.id) ? 'Keluar mode pilih' : 'Pilih foto'"
            :aria-label="isSelectMode(album.id) ? 'Keluar mode pilih' : 'Pilih foto'"
            @click="isSelectMode(album.id) ? exitSelectMode(album.id) : enterSelectMode(album.id)"
          />
          <UButton size="xs" variant="ghost" icon="i-lucide-images" aria-label="Kelola foto" @click="openPhotos(album)" />
          <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(album)" />
          <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDeleteAlbum(album)" />
        </div>
      </UCard>
      <p v-if="!pagedAlbums.length" class="py-10 text-center text-sm text-muted">
        {{ albums?.length ? 'Tidak ada album yang cocok dengan filter atau pencarian.' : 'Belum ada album.' }}
      </p>
    </div>

    <AdminPagination v-model:page="page" :items-per-page="5" :total="total" />

    <UModal v-model:open="modalOpen">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="editing ? 'i-lucide-folder-pen' : 'i-lucide-folder-plus'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Album Galeri</h3>
                <p class="text-xs text-muted">Kelola koleksi foto dokumentasi kegiatan angkatan</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Album <span class="text-error">*</span></label>
              <UInput v-model="form.nama" placeholder="Contoh: Makrab Magyasaka 2024" size="md" class="w-full shadow-sm" :color="formErrors.nama ? 'error' : undefined" @input="formErrors.nama = ''" />
              <p v-if="formErrors.nama" class="text-xs text-error mt-1">{{ formErrors.nama }}</p>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi Album</label>
              <UTextarea v-model="form.deskripsi" placeholder="Tuliskan cerita singkat tentang kegiatan ini..." :rows="3" size="md" class="w-full shadow-sm" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tanggal Kegiatan</label>
              <DateTimeField v-model="form.tanggal_kegiatan" date-only side="top" placeholder="Pilih tanggal kegiatan" />
            </div>

            <div v-if="sourceSubmission?.media_method === 'whatsapp'" class="p-3.5 rounded-xl bg-success/5 border border-success/20">
              <p class="text-xs font-medium text-default">Media dikirim via WhatsApp ke Agung.</p>
              <p class="mt-1 text-xs text-muted">Minta/terima file dari Agung, lalu unggah lewat tombol foto/video pada album setelah album ini tersimpan.</p>
            </div>
            <div v-else-if="sourceSubmission?.media_urls?.length" class="p-3.5 rounded-xl bg-primary/5 border border-primary/20">
              <p class="text-xs font-medium text-default">Link Google Drive dari pengaju. Buka dan unduh dulu; setelah album tersimpan, unggah foto/video lewat tombol foto/video pada album.</p>
              <div class="mt-2 flex flex-wrap gap-2 text-xs">
                <template v-for="(url, i) in (sourceSubmission.media_urls || [])" :key="url">
                  <a v-if="isHttpUrl(url)" :href="url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 rounded-md border border-default/40 bg-default/40 px-2 py-1 text-primary hover:underline">
                    <UIcon name="i-lucide-hard-drive" /> Drive {{ Number(i) + 1 }}
                  </a>
                </template>
              </div>
            </div>

            <div class="p-3.5 rounded-xl bg-default/40 border border-default/30">
              <label
                class="flex items-center gap-3 text-sm select-none"
                :class="!form.is_featured && featuredLimitReached ? 'cursor-not-allowed' : 'cursor-pointer'"
              >
                <UCheckbox v-model="form.is_featured" :disabled="!form.is_featured && featuredLimitReached" />
                <div>
                  <p class="font-medium text-default text-xs sm:text-sm">Tampilkan di Beranda (Album Unggulan)</p>
                  <p class="text-xs text-muted">Album ini akan disorot pada halaman beranda utama</p>
                </div>
              </label>
              <p v-if="!form.is_featured && featuredLimitReached" class="mt-2 text-xs text-warning flex items-center gap-1.5">
                <UIcon name="i-lucide-triangle-alert" class="shrink-0" />
                Batas {{ FEATURED_LIMIT }} album unggulan sudah tercapai. Lepas centang album unggulan lain terlebih dahulu.
              </p>
            </div>

            <p class="text-xs text-muted"><span class="text-error font-semibold">*</span> Wajib diisi</p>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" label="Simpan Album" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Antrean pengajuan galeri dari form publik -->
    <UModal v-model:open="submissionsOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-2xl' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-4 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon name="i-lucide-inbox" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">Pengajuan Media Galeri</h3>
                <p class="text-xs text-muted">{{ submissions?.length || 0 }} menunggu ditinjau</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="submissionsOpen = false" />
          </div>

          <p class="text-xs text-muted rounded-xl border border-default/30 bg-default/40 p-3">
            <span class="font-medium text-default">Buat Album</span> untuk media album baru.
            <span class="font-medium text-default">Tandai Sudah</span> untuk media yang sudah diunduh dan ditambahkan ke album yang sudah ada; album tujuan pilihan pengaju tertera di kartu.
          </p>

          <UCard v-for="s in pagedSubmissions" :key="s.id">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold wrap-anywhere">{{ s.nama }}</p>
                <p class="text-xs text-muted mt-0.5">
                  {{ s.pengaju_nama }}<span v-if="s.tanggal_kegiatan"> · {{ formatDateId(s.tanggal_kegiatan) }}</span>
                  <span v-if="s.media_method === 'whatsapp'"> · Media via WhatsApp</span>
                  <span v-else-if="s.media_urls?.length"> · {{ s.media_urls.length }} link Drive</span>
                </p>
              </div>
            </div>

            <p v-if="s.deskripsi" class="mt-3 text-sm text-default whitespace-pre-line">{{ s.deskripsi }}</p>

            <div v-if="s.existing_album_id" class="mt-2 inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs text-primary">
              <UIcon name="i-lucide-folder-input" /> Tambahkan ke album: {{ albumNameById(s.existing_album_id) }}
            </div>

            <div v-if="s.media_method === 'whatsapp'" class="mt-2 inline-flex items-center gap-1 rounded-md border border-success/30 bg-success/10 px-2 py-1 text-xs text-success">
              <UIcon name="i-simple-icons-whatsapp" /> Media dikirim via WhatsApp ke Agung
            </div>
            <div v-else-if="s.media_urls?.length" class="mt-2 flex flex-wrap gap-2 text-xs">
              <template v-for="(url, i) in (s.media_urls || [])" :key="url">
                <a v-if="isHttpUrl(url)" :href="url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 rounded-md border border-default/40 bg-default/40 px-2 py-1 text-primary hover:underline">
                  <UIcon name="i-lucide-hard-drive" /> Drive {{ Number(i) + 1 }}
                </a>
              </template>
            </div>

            <div class="mt-4 flex flex-wrap justify-end gap-2 border-t border-default/30 pt-3">
              <UButton size="sm" variant="ghost" color="error" icon="i-lucide-x" label="Tolak" @click="rejectSubmission(s)" />
              <UButton size="sm" variant="soft" color="neutral" icon="i-lucide-check-check" label="Tandai Sudah" @click="markSubmissionDone(s)" />
              <UButton v-if="!s.existing_album_id" size="sm" icon="i-lucide-folder-plus" label="Buat Album" @click="openCreateFromSubmission(s)" />
            </div>
          </UCard>

          <UCard v-if="!submissions?.length" class="text-center py-6 text-sm text-muted">
            Tidak ada pengajuan baru.
          </UCard>

          <AdminPagination v-model:page="submissionPage" :items-per-page="5" :total="submissionTotal" />
        </div>
      </template>
    </UModal>

    <UModal v-model:open="photoModal">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon name="i-lucide-image-up" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">Unggah Foto / Video</h3>
                <p class="text-xs text-muted">Album: <span class="font-semibold text-primary">{{ activeAlbum?.nama }}</span></p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="photoModal = false" />
          </div>

          <!-- Dropzone -->
          <div
            :class="['border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer', dragOver ? 'border-primary bg-primary/5' : 'border-default hover:border-primary/50']"
            @click="fileInput?.click()"
            @dragover.prevent="dragOver = true"
            @dragleave.prevent="dragOver = false"
            @drop.prevent="onDrop"
          >
            <UIcon name="i-lucide-cloud-upload" class="text-3xl text-muted mb-2" />
            <p class="text-sm text-default font-medium">Seret & lepas foto/video di sini, atau klik untuk memilih</p>
            <p class="text-xs text-muted mt-1">Foto maks 20MB. Video maks 200MB (hasil kompresi otomatis maks 50MB). Video &gt;100MB tidak bisa dikompres otomatis.</p>
            <input ref="fileInput" type="file" multiple accept="image/*,video/*,.heic,.heif" class="hidden" @change="onFileChange" />
          </div>

          <!-- Pilih folder -->
          <div class="flex items-center gap-2">
            <UButton label="Pilih Folder" icon="i-lucide-folder-up" variant="outline" size="sm" @click="folderInput?.click()" />
            <p class="text-xs text-muted">Unggah seluruh isi folder sekaligus</p>
            <input ref="folderInput" type="file" multiple class="hidden" v-bind="folderInputAttrs" @change="onFolderChange" />
          </div>

          <!-- Warning untuk video besar -->
          <div v-if="uploadWarnings.length" class="space-y-2">
            <div
              v-for="warning in uploadWarnings"
              :key="warning.file.name"
              class="p-3 rounded-lg border"
              :class="warning.category === 'error' ? 'bg-error/10 border-error/30' : 'bg-warning/10 border-warning/30'"
            >
              <div class="flex items-start gap-2">
                <UIcon
                  :name="warning.category === 'error' ? 'i-lucide-circle-x' : 'i-lucide-triangle-alert'"
                  :class="warning.category === 'error' ? 'text-error' : 'text-warning'"
                  class="shrink-0 mt-0.5"
                />
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-semibold text-default">{{ warning.file.name }} ({{ warning.fileSizeMB.toFixed(1) }} MB)</p>
                  <p class="text-xs text-muted mt-0.5">{{ warning.message }}</p>
                  <div v-if="warning.category === 'warning'" class="flex items-center gap-2 mt-2">
                    <UButton
                      size="xs"
                      variant="solid"
                      color="warning"
                      label="Upload Tanpa Kompresi"
                      icon="i-lucide-zap"
                      :disabled="uploading"
                      @click="skipCompressionAndUpload(uploadItems.find(i => i.file === warning.file)!)"
                    />
                    <UButton
                      size="xs"
                      variant="ghost"
                      label="Tetap Kompres"
                      @click="dismissWarning(warning.file)"
                    />
                  </div>
                  <div v-else class="mt-2">
                    <UButton
                      size="xs"
                      variant="ghost"
                      color="neutral"
                      label="Tutup"
                      icon="i-lucide-x"
                      @click="dismissWarning(warning.file)"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Daftar file -->
          <div v-if="uploadItems.length" class="space-y-2 max-h-64 overflow-y-auto">
            <div v-for="(item, i) in uploadItems" :key="i" class="flex items-start gap-3 p-2 rounded-lg bg-default/40 border border-default/30">
              <UIcon :name="isImageFile(item.file) ? 'i-lucide-image' : 'i-lucide-video'" class="text-muted shrink-0 mt-0.5" />
              <div class="flex-1 min-w-0">
                <p class="text-xs font-medium truncate">{{ item.file.name }}</p>
                <p class="text-xs text-muted">{{ formatSize(item.file.size) }} · {{ statusText(item) }}</p>
                <p v-if="item.compressionSkipped && item.skipReason" class="text-xs text-warning mt-0.5 flex items-center gap-1 flex-wrap">
                  <UIcon name="i-lucide-info" class="shrink-0" />
                  <span>{{ item.skipReason }}, diunggah tanpa kompresi</span>
                </p>
                <p v-if="item.status === 'error' && item.error" class="text-xs text-error mt-0.5 wrap-break-words leading-relaxed">
                  {{ item.error }}
                </p>
              </div>
              <div class="flex flex-col gap-1 items-end shrink-0">
                <UBadge v-if="item.status === 'done'" label="Selesai" color="success" variant="subtle" size="xs" />
                <UBadge v-else-if="item.status === 'error'" label="Gagal" color="error" variant="subtle" size="xs" />
                <UBadge v-else-if="item.status === 'compressing'" label="Mengompres" color="warning" variant="subtle" size="xs" />
                <UBadge v-else-if="item.status === 'uploading'" label="Mengunggah" color="info" variant="subtle" size="xs" />
                <UBadge v-else-if="item.status === 'skipped-compression'" label="Tanpa Kompresi" color="neutral" variant="subtle" size="xs" />
                <UButton v-if="item.status === 'pending' || item.status === 'error'" icon="i-lucide-x" size="xs" variant="ghost" color="neutral" @click="removeItem(i)" />
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div class="flex items-center justify-between pt-4 border-t border-default/30">
            <p class="text-xs text-muted">{{ uploadItems.length }} item · {{ doneCount }} selesai <span v-if="errorCount">· {{ errorCount }} gagal</span></p>
            <div class="flex items-center gap-2">
              <UButton variant="outline" color="neutral" label="Tutup" size="md" class="rounded-xl px-4" @click="photoModal = false" />
              <UButton :loading="uploading" :disabled="!pendingCount" label="Unggah" color="primary" icon="i-lucide-upload" size="md" class="rounded-xl px-5 shadow-sm" @click="startUpload" />
            </div>
          </div>
        </div>
      </template>
    </UModal>

    <!-- Lightbox: lihat foto/video ukuran penuh -->
    <Teleport to="body">
      <div
        v-if="lightboxOpen && lightboxPhotos.length"
        class="lightbox-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Pratinjau media album"
        @click.self="closeLightbox"
      >
        <button class="absolute top-4 right-4 z-10 text-white/70 hover:text-white p-2" aria-label="Tutup pratinjau" @click="closeLightbox">
          <UIcon name="i-lucide-x" class="text-2xl" />
        </button>

        <button v-if="lightboxIndex > 0" class="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2" aria-label="Foto/video sebelumnya" @click="prevPhoto">
          <UIcon name="i-lucide-chevron-left" class="text-3xl" />
        </button>

        <button v-if="lightboxIndex < lightboxPhotos.length - 1" class="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2" aria-label="Foto/video berikutnya" @click="nextPhoto">
          <UIcon name="i-lucide-chevron-right" class="text-3xl" />
        </button>

        <div class="max-w-4xl max-h-[80vh] flex items-center justify-center p-4" @click.stop>
          <video
            v-if="isVideoUrl(lightboxPhotos[lightboxIndex]?.url || '')"
            :src="lightboxPhotos[lightboxIndex]?.url"
            controls
            autoplay
            class="max-w-full max-h-[80vh] rounded-lg"
          />
          <img
            v-else-if="lightboxPhotos[lightboxIndex]?.url"
            :src="lightboxPhotos[lightboxIndex]?.url"
            :alt="lightboxPhotos[lightboxIndex]?.caption || ''"
            class="max-w-full max-h-[80vh] object-contain rounded-lg"
          />
          <div v-else class="w-96 h-96 bg-elevated/20 rounded-lg flex items-center justify-center">
            <UIcon name="i-lucide-image" class="text-6xl text-white/30" />
          </div>
        </div>

        <div class="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/70 text-sm">
          {{ lightboxIndex + 1 }} / {{ lightboxPhotos.length }}
        </div>

        <!-- Aksi cepat dari lightbox: jadikan cover atau hapus -->
        <div class="absolute bottom-16 right-4 z-10 flex items-center gap-2 sm:bottom-4">
          <span
            v-if="lightboxPhoto && lightboxPhoto.url === lightboxAlbum?.cover_url"
            class="flex items-center gap-2 rounded-full bg-primary/30 text-white px-4 py-2.5 text-sm font-semibold"
            role="status"
          >
            <UIcon name="i-lucide-star" class="text-lg" />
            Cover album
          </span>
          <UButton
            v-else-if="lightboxPhoto && !isVideoUrl(lightboxPhoto.url)"
            size="lg"
            color="primary"
            icon="i-lucide-star"
            label="Jadikan cover"
            :loading="coverSaving"
            class="rounded-full shadow-lg"
            aria-label="Jadikan foto ini sebagai cover album"
            @click="setCoverFromLightbox"
          />
          <UButton
            v-if="lightboxPhoto"
            size="lg"
            color="error"
            icon="i-lucide-trash-2"
            label="Hapus"
            class="rounded-full shadow-lg"
            aria-label="Hapus media ini dari album"
            @click="confirmDeleteFromLightbox"
          />
        </div>
      </div>
    </Teleport>

    <!-- Modal Konfirmasi Hapus -->
    <ConfirmModal
      v-model:open="deleteModalOpen"
      :title="deleteTitle"
      :description="deleteDesc"
      :loading="deleteLoading"
      @confirm="executeDelete"
    />
  </div>
</template>
