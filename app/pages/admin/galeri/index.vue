<script setup lang="ts">

import { useGalleryUpload, isMediaFile, isImageFile, isVideoUrl, type UploadItem } from '~/composables/useGalleryUpload'

useSeoMeta({ title: 'Kelola Galeri - Admin Magyasaka' })

const client = useSupabaseClient()
const { data: albums, refresh } = useAsyncData('admin-albums', async () => {
  const { data, error } = await client.from('albums').select('*, photos(*)').order('tanggal_kegiatan', { ascending: false })
  if (error) throw error
  return (data || []) as any[]
})

const sortBy = ref('tanggal-desc')
const filterFeatured = ref('semua')
const filterYear = ref('semua')
const searchQuery = ref('')

const sortOpts = [
  { label: 'Tanggal Kegiatan Terbaru', value: 'tanggal-desc' },
  { label: 'Tanggal Kegiatan Terlama', value: 'tanggal-asc' },
  { label: 'Terbaru Ditambahkan', value: 'added-desc' },
  { label: 'Terlama Ditambahkan', value: 'added-asc' }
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
watch([sortBy, filterFeatured, filterYear, searchQuery], () => { page.value = 1 })

const modalOpen = ref(false)
const editing = ref<any>(null)
const form = ref({ nama: '', deskripsi: '', tanggal_kegiatan: '', is_featured: false })
const loading = ref(false)

function openCreate() {
  editing.value = null
  form.value = { nama: '', deskripsi: '', tanggal_kegiatan: '', is_featured: false }
  modalOpen.value = true
}

function openEdit(a: any) {
  editing.value = a
  form.value = {
    nama: a.nama || '',
    deskripsi: a.deskripsi || '',
    tanggal_kegiatan: a.tanggal_kegiatan || '',
    is_featured: a.is_featured || false
  }
  modalOpen.value = true
}

async function save() {
  loading.value = true
  try {
    const payload = {
      nama: form.value.nama,
      deskripsi: form.value.deskripsi,
      tanggal_kegiatan: form.value.tanggal_kegiatan || null,
      is_featured: form.value.is_featured
    }
    if (editing.value) {
      const { error } = await client.from('albums').update(payload as any).eq('id', editing.value.id)
      if (error) throw error
    } else {
      const { error } = await client.from('albums').insert(payload as any)
      if (error) throw error
    }
    modalOpen.value = false
    await refresh()
  } catch (e: any) {
    alert(e.message)
  } finally {
    loading.value = false
  }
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
    for (const p of a.photos || []) await removeFromStorage(p.url)
    const { error } = await client.from('albums').delete().eq('id', a.id)
    if (error) alert(error.message)
    else await refresh()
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
    if (error) {
      alert(error.message)
      return
    }
    await removeFromStorage(p.url)
    if (album?.cover_url === p.url) {
      const sisa = (album.photos || []).filter((x: any) => x.id !== p.id && !isVideoUrl(x.url))
      const { error: coverError } = await client.from('albums')
        .update({ cover_url: sisa[0]?.url || null } as any).eq('id', album.id)
      if (coverError) alert(coverError.message)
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
    alert(e.message)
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
// Atribut non-standar untuk input pemilih folder (webkitdirectory).
const folderInputAttrs = { webkitdirectory: '', directory: '' }

function openPhotos(a: any) {
  activeAlbum.value = a
  uploadItems.value = []
  uploading.value = false
  photoModal.value = true
}

// Kartu album hanya menampilkan sebagian foto; sisanya lewat tombol "Lihat semua".
// 7 preview + 1 kotak "tambah" = 2 baris penuh pada grid 4 kolom di mobile.
const PHOTO_PREVIEW_LIMIT = 7
const expandedAlbums = ref<string[]>([])
function previewPhotos(album: any) {
  const photos = album.photos || []
  return expandedAlbums.value.includes(album.id) ? photos : photos.slice(0, PHOTO_PREVIEW_LIMIT)
}
function toggleExpand(id: string) {
  expandedAlbums.value = expandedAlbums.value.includes(id)
    ? expandedAlbums.value.filter(x => x !== id)
    : [...expandedAlbums.value, id]
}

function addFiles(files: FileList | File[] | null) {
  if (!files) return
  for (const f of Array.from(files)) {
    if (isMediaFile(f)) uploadItems.value.push({ file: f, status: 'pending', progress: 0 })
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
  return item.status === 'error' ? (item.error || 'Gagal')
    : item.status === 'compressing' ? 'Mengompres'
    : item.status === 'uploading' ? 'Mengunggah'
    : item.status === 'done' ? 'Selesai'
    : 'Menunggu'
}

async function startUpload() {
  if (!activeAlbum.value || uploading.value) return
  const batch = uploadItems.value.filter(i => i.status === 'pending' || i.status === 'error')
  if (!batch.length) return
  uploading.value = true
  const imageUrls: string[] = []
  for (const item of batch) {
    try {
      const url = await uploadOne(item, activeAlbum.value.id)
      if (isImageFile(item.file)) imageUrls.push(url)
    } catch {
      /* status sudah di-set ke error oleh uploadOne */
    }
  }
  // Simpan foto yang berhasil ke tabel photos
  const doneInBatch = batch.filter(i => i.status === 'done' && i.url)
  if (doneInBatch.length) {
    const rows = doneInBatch.map(i => ({ album_id: activeAlbum.value.id, url: i.url as string, caption: null }))
    const { error } = await client.from('photos').insert(rows as any)
    if (error) alert(error.message)
    // Auto-set cover dari foto pertama bila album belum punya cover
    if (!activeAlbum.value.cover_url && imageUrls.length) {
      await client.from('albums').update({ cover_url: imageUrls[0] } as any).eq('id', activeAlbum.value.id)
    }
    await refresh()
  }
  uploading.value = false
}

async function setCover(albumId: string, url: string) {
  const { error } = await client.from('albums').update({ cover_url: url } as any).eq('id', albumId)
  if (error) alert(error.message)
  else await refresh()
}

// Lightbox: admin bisa melihat foto/video ukuran penuh dari album.
const lightboxOpen = ref(false)
const lightboxPhotos = ref<any[]>([])
const lightboxIndex = ref(0)

function openLightbox(photos: any[], index: number | string) {
  lightboxPhotos.value = photos || []
  lightboxIndex.value = Number(index)
  lightboxOpen.value = true
}
function closeLightbox() {
  lightboxOpen.value = false
}
function nextPhoto() {
  if (lightboxIndex.value < lightboxPhotos.value.length - 1) lightboxIndex.value++
}
function prevPhoto() {
  if (lightboxIndex.value > 0) lightboxIndex.value--
}

if (import.meta.client) {
  useEventListener(document, 'keydown', (e: KeyboardEvent) => {
    if (!lightboxOpen.value) return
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
      <UButton label="Tambah Album" icon="i-lucide-plus" @click="openCreate" />
    </div>

    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
      <USelect v-model="sortBy" :items="sortOpts" size="sm" class="sm:w-56" aria-label="Urutkan album" />
      <USelect v-model="filterFeatured" :items="featuredOpts" size="sm" class="sm:w-44" aria-label="Filter status unggulan" />
      <USelect v-model="filterYear" :items="yearOpts" size="sm" class="sm:w-36" aria-label="Filter tahun kegiatan" />
      <UInput v-model="searchQuery" placeholder="Cari nama atau deskripsi album..." size="sm" class="sm:w-60" aria-label="Cari album" />
      <p class="text-xs text-muted sm:ml-auto">{{ total }} album</p>
    </div>

    <div class="space-y-3">
      <UCard v-for="album in pagedAlbums" :key="album.id">
        <div class="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 class="font-semibold">{{ album.nama }}</h3>
            <p class="text-xs text-muted">
              <span v-if="album.tanggal_kegiatan">{{ album.tanggal_kegiatan }} · </span>{{ album.photos?.length || 0 }} foto/video
            </p>
            <p class="text-sm text-muted">{{ album.deskripsi }}</p>
          </div>
          <div class="flex gap-1">
            <UButton size="xs" variant="ghost" icon="i-lucide-images" @click="openPhotos(album)" />
            <UButton size="xs" variant="ghost" icon="i-lucide-edit" @click="openEdit(album)" />
            <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="confirmDeleteAlbum(album)" />
          </div>
        </div>
        <div class="grid grid-cols-4 gap-2 lg:grid-cols-8">
          <div v-for="(p, pi) in previewPhotos(album)" :key="p.id" class="relative group aspect-square">
            <video v-if="isVideoUrl(p.url)" :src="p.url" class="w-full h-full object-cover rounded cursor-zoom-in" preload="metadata" muted @click="openLightbox(album.photos, pi)" />
            <img v-else :src="p.url" class="w-full h-full object-cover rounded cursor-zoom-in" @click="openLightbox(album.photos, pi)" />
            <!-- Hanya ditampilkan pada gambar yang belum jadi thumbnail; yang aktif diberi badge Cover. -->
            <button
              v-if="!isVideoUrl(p.url) && p.url !== album.cover_url"
              class="absolute top-1 left-1 bg-primary/80 hover:bg-primary text-white rounded-full p-1 text-[10px] opacity-100 md:opacity-0 md:group-hover:opacity-100"
              title="Jadikan thumbnail album"
              aria-label="Jadikan thumbnail album"
              @click="setCover(album.id, p.url)"
            >
              <UIcon name="i-lucide-star" class="text-[10px]" />
            </button>
            <span v-if="p.url === album.cover_url" class="absolute top-1 left-1 bg-primary text-white rounded-full px-1.5 py-0.5 text-[10px]">Cover</span>
            <button class="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 md:w-4 md:h-4 text-xs flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100" aria-label="Hapus foto" @click="confirmDeletePhoto(p)">×</button>
          </div>
          <button class="aspect-square border border-dashed border-default rounded flex items-center justify-center" aria-label="Tambah foto/video" @click="openPhotos(album)">
            <UIcon name="i-lucide-plus" />
          </button>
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
      </UCard>
      <p v-if="!pagedAlbums.length" class="py-10 text-center text-sm text-muted">
        {{ albums?.length ? 'Tidak ada album yang cocok dengan filter atau pencarian.' : 'Belum ada album.' }}
      </p>
    </div>

    <AdminPagination v-model:page="page" :items-per-page="5" :total="total" />

    <UModal v-model:open="modalOpen">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl">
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
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Album</label>
              <UInput v-model="form.nama" placeholder="Contoh: Makrab Magyasaka 2024" size="md" class="w-full shadow-sm" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi Album</label>
              <UTextarea v-model="form.deskripsi" placeholder="Tuliskan cerita singkat tentang kegiatan ini..." :rows="3" size="md" class="w-full shadow-sm" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tanggal Kegiatan</label>
              <DateTimeField v-model="form.tanggal_kegiatan" date-only placeholder="Pilih tanggal kegiatan" />
            </div>

            <div class="p-3.5 rounded-xl bg-default/40 border border-default/30">
              <label class="flex items-center gap-3 text-sm cursor-pointer select-none">
                <UCheckbox v-model="form.is_featured" />
                <div>
                  <p class="font-medium text-default text-xs sm:text-sm">Tampilkan di Beranda (Album Unggulan)</p>
                  <p class="text-xs text-muted">Album ini akan disorot pada halaman beranda utama</p>
                </div>
              </label>
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" label="Simpan Album" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
          </div>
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
            <p class="text-xs text-muted mt-1">Foto (termasuk HEIC/HEIF) dikompres ke WebP, video dikompres ke MP4. Bisa pilih banyak sekaligus.</p>
            <input ref="fileInput" type="file" multiple accept="image/*,video/*,.heic,.heif" class="hidden" @change="onFileChange" />
          </div>

          <!-- Pilih folder -->
          <div class="flex items-center gap-2">
            <UButton label="Pilih Folder" icon="i-lucide-folder-up" variant="outline" size="sm" @click="folderInput?.click()" />
            <p class="text-xs text-muted">Unggah seluruh isi folder sekaligus</p>
            <input ref="folderInput" type="file" multiple class="hidden" v-bind="folderInputAttrs" @change="onFolderChange" />
          </div>

          <!-- Daftar file -->
          <div v-if="uploadItems.length" class="space-y-2 max-h-64 overflow-y-auto">
            <div v-for="(item, i) in uploadItems" :key="i" class="flex items-center gap-3 p-2 rounded-lg bg-default/40 border border-default/30">
              <UIcon :name="isImageFile(item.file) ? 'i-lucide-image' : 'i-lucide-video'" class="text-muted shrink-0" />
              <div class="flex-1 min-w-0">
                <p class="text-xs font-medium truncate">{{ item.file.name }}</p>
                <p class="text-[11px] text-muted">{{ formatSize(item.file.size) }} · {{ statusText(item) }}</p>
              </div>
              <UBadge v-if="item.status === 'done'" label="Selesai" color="success" variant="subtle" size="xs" />
              <UBadge v-else-if="item.status === 'error'" :label="item.error || 'Gagal'" color="error" variant="subtle" size="xs" />
              <UBadge v-else-if="item.status === 'compressing'" label="Mengompres" color="warning" variant="subtle" size="xs" />
              <UBadge v-else-if="item.status === 'uploading'" label="Mengunggah" color="info" variant="subtle" size="xs" />
              <UButton v-if="item.status === 'pending' || item.status === 'error'" icon="i-lucide-x" size="xs" variant="ghost" color="neutral" @click="removeItem(i)" />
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
        @click.self="closeLightbox"
      >
        <button class="absolute top-4 right-4 z-10 text-white/70 hover:text-white p-2" @click="closeLightbox">
          <UIcon name="i-lucide-x" class="text-2xl" />
        </button>

        <button v-if="lightboxIndex > 0" class="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2" @click="prevPhoto">
          <UIcon name="i-lucide-chevron-left" class="text-3xl" />
        </button>

        <button v-if="lightboxIndex < lightboxPhotos.length - 1" class="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2" @click="nextPhoto">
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
