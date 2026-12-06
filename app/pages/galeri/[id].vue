<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useEventListener, useMediaQuery } from '@vueuse/core'
import { useSeoMeta } from '#app'
import { useAlbum } from '~/composables/useData'
import {
  fetchMediaBlob,
  imageToJpeg,
  isVideoUrl,
  jpegFilename,
  safeFilename,
  saveBlob,
  zipPhotos
} from '~/composables/useGalleryUpload'
import { thumbSrcSet } from '~/utils/image'
// Fase 3: Detail Album + Lightbox
const route = useRoute()
const albumId = route.params.id as string

const { data: album, status: albumStatus } = useAlbum(albumId)

// Lazy: jangan tampilkan "Album ini tidak ditemukan" / "Belum ada foto"
// selama data album masih dimuat.
const loading = computed(() => albumStatus.value === 'pending' || albumStatus.value === 'idle')

useSeoMeta({
  title: computed(() => `${album.value?.nama || 'Album'} - Galeri Magyasaka`)
})

const lightboxOpen = ref(false)
const lightboxIndex = ref(0)
const lightboxRef = ref<HTMLElement | null>(null)
const lastFocusedElement = ref<HTMLElement | null>(null)
let previousBodyOverflow = ''

function openLightbox(index: number) {
  lightboxIndex.value = index
  if (import.meta.client) lastFocusedElement.value = document.activeElement as HTMLElement | null
  lightboxOpen.value = true
  void nextTick(() => {
    lightboxRef.value?.querySelector<HTMLElement>('[data-lightbox-close]')?.focus()
  })
}

function closeLightbox() {
  lightboxOpen.value = false
  void nextTick(() => lastFocusedElement.value?.focus())
}

function focusableInLightbox(): HTMLElement[] {
  if (!lightboxRef.value) return []
  return Array.from(lightboxRef.value.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter(el => !el.hasAttribute('aria-hidden'))
}

// Kunci scroll body + kunci fokus di dalam dialog; kembalikan fokus setelah tutup.
watch(lightboxOpen, (open) => {
  if (!import.meta.client) return
  if (open) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = previousBodyOverflow
  }
})

function nextPhoto() {
  if (album.value?.photos && lightboxIndex.value < album.value.photos.length - 1) {
    lightboxIndex.value++
  }
}

function prevPhoto() {
  if (lightboxIndex.value > 0) {
    lightboxIndex.value--
  }
}

// Swipe horizontal: kiri = berikutnya, kanan = sebelumnya. Abaikan pinch/scroll vertikal.
let swipeStartX: number | null = null
let swipeStartY = 0

function onLightboxTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) {
    swipeStartX = null
    return
  }
  swipeStartX = e.touches[0]!.clientX
  swipeStartY = e.touches[0]!.clientY
}

function onLightboxTouchCancel() {
  swipeStartX = null
}

function onLightboxTouchEnd(e: TouchEvent) {
  if (swipeStartX === null || e.changedTouches.length !== 1) {
    swipeStartX = null
    return
  }
  const dx = e.changedTouches[0]!.clientX - swipeStartX
  const dy = e.changedTouches[0]!.clientY - swipeStartY
  swipeStartX = null
  if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return
  if (dx < 0) nextPhoto()
  else prevPhoto()
}

// Unduhan: hanya foto (video dilewati). Foto WebP di storage dikonversi ke
// JPEG saat diunduh agar bisa dibuka di galeri bawaan perangkat.
const downloading = ref(false)
const downloadError = ref('')
const zipProgress = ref('')
// Batal unduh semua: cek di antara konversi & sebelum simpan ZIP.
const cancelRequested = ref(false)

function cancelDownload() {
  cancelRequested.value = true
}

// Selection mode
const selectionMode = ref(false)
const selectedPhotos = ref<Set<number>>(new Set())
const longPressTimer = ref<number | null>(null)
const longPressTriggered = ref(false)

const images = computed(() =>
  (album.value?.photos || []).filter((p: any) => p.url && !isVideoUrl(p.url))
)

function toggleSelectionMode() {
  selectionMode.value = !selectionMode.value
  if (!selectionMode.value) {
    selectedPhotos.value.clear()
  }
}

function togglePhotoSelection(absoluteIndex: number) {
  if (selectedPhotos.value.has(absoluteIndex)) {
    selectedPhotos.value.delete(absoluteIndex)
  } else {
    selectedPhotos.value.add(absoluteIndex)
  }
}

function isPhotoSelected(absoluteIndex: number) {
  return selectedPhotos.value.has(absoluteIndex)
}

const hasSelectedPhotos = computed(() => selectedPhotos.value.size > 0)

function selectAllVisible() {
  pagedPhotos.value.forEach((_, index) => {
    const absoluteIndex = (photoPage.value - 1) * photosPerPage + index
    const photo = album.value?.photos?.[absoluteIndex]
    if (photo?.url && !isVideoUrl(photo.url)) {
      selectedPhotos.value.add(absoluteIndex)
    }
  })
}

function deselectAll() {
  selectedPhotos.value.clear()
}

// Long press handlers for mobile
function handleTouchStart(absoluteIndex: number, photo: any) {
  if (selectionMode.value || !photo.url || isVideoUrl(photo.url)) return
  
  longPressTriggered.value = false
  longPressTimer.value = window.setTimeout(() => {
    longPressTriggered.value = true
    selectionMode.value = true
    selectedPhotos.value.add(absoluteIndex)
    
    // Haptic feedback if available
    if ('vibrate' in navigator) {
      navigator.vibrate(50)
    }
  }, 500) // 500ms hold
}

function handleTouchEnd() {
  if (longPressTimer.value) {
    clearTimeout(longPressTimer.value)
    longPressTimer.value = null
  }
}

function handleTouchCancel() {
  if (longPressTimer.value) {
    clearTimeout(longPressTimer.value)
    longPressTimer.value = null
  }
}

function handlePhotoClick(absoluteIndex: number, _photo: any) {
  // If long press was triggered, don't open lightbox
  if (longPressTriggered.value) {
    longPressTriggered.value = false
    return
  }
  
  if (!selectionMode.value) {
    openLightbox(absoluteIndex)
  }
}

const currentPhoto = computed(() => album.value?.photos?.[lightboxIndex.value] || null)
const canDownloadCurrent = computed(() =>
  !!currentPhoto.value?.url && !isVideoUrl(currentPhoto.value.url)
)

const photoPage = ref(1)
const photosPerPage = 24

// Mobile: 3 nomor halaman (jangan hanya 1) dengan semua tombol panah & double arrow tetap satu baris;
// desktop tetap 5 nomor halaman.
const isDesktop = useMediaQuery('(min-width: 768px)')
const photoPaginationSiblingCount = computed(() => (isDesktop.value ? 2 : 1))
const photoCount = computed(() => album.value?.photos?.length || 0)
const pagedPhotos = computed(() => {
  const start = (photoPage.value - 1) * photosPerPage
  return (album.value?.photos || []).slice(start, start + photosPerPage)
})
watch(() => album.value?.id, () => { photoPage.value = 1 })

async function downloadPhoto(photo: any, index: number) {
  try {
    downloadError.value = ''
    const blob = await imageToJpeg(await fetchMediaBlob(photo.url))
    saveBlob(blob, jpegFilename(`${album.value?.nama || 'album'}-${index + 1}`))
  } catch {
    downloadError.value = 'Foto gagal diunduh. Coba lagi.'
  }
}

function downloadCurrent() {
  const photo = currentPhoto.value
  if (!photo?.url) return
  downloadPhoto(photo, lightboxIndex.value)
}

// Satu album dikemas jadi satu ZIP berisi JPEG; jauh lebih andal di mobile
// daripada memicu banyak unduhan berurutan yang diblokir browser.
async function downloadAll() {
  if (!album.value || downloading.value) return
  downloading.value = true
  cancelRequested.value = false
  downloadError.value = ''
  const list = images.value
  let failed = 0
  try {
    const files: { name: string; blob: Blob }[] = []
    for (let i = 0; i < list.length; i++) {
      if (cancelRequested.value) return
      zipProgress.value = `Mengonversi foto ${i + 1}/${list.length}…`
      try {
        const jpeg = await imageToJpeg(await fetchMediaBlob(list[i]!.url))
        if (cancelRequested.value) return
        files.push({
          name: jpegFilename(`${album.value.nama}-${String(i + 1).padStart(2, '0')}`),
          blob: jpeg
        })
      } catch {
        failed++
      }
    }
    if (cancelRequested.value) return
    if (!files.length) throw new Error('Tidak ada foto yang bisa diunduh')
    zipProgress.value = `Mengemas ${files.length} foto…`
    const zipped = await zipPhotos(files)
    if (cancelRequested.value) return
    saveBlob(zipped, `${safeFilename(album.value.nama)}.zip`)
    if (failed) downloadError.value = `${failed} foto gagal diunduh dan tidak masuk ZIP.`
  } catch {
    if (!cancelRequested.value) downloadError.value = 'Gagal membuat ZIP. Periksa koneksi lalu coba lagi.'
  } finally {
    downloading.value = false
    cancelRequested.value = false
    zipProgress.value = ''
  }
}

async function downloadSelected() {
  if (!album.value || downloading.value || !hasSelectedPhotos.value) return
  downloading.value = true
  downloadError.value = ''
  
  const selectedIndices = Array.from(selectedPhotos.value).sort((a, b) => a - b)
  let failed = 0
  
  try {
    const files: { name: string; blob: Blob }[] = []
    for (let i = 0; i < selectedIndices.length; i++) {
      const photoIndex = selectedIndices[i]!
      const photo = album.value.photos?.[photoIndex]
      
      if (!photo?.url || isVideoUrl(photo.url)) continue
      
      zipProgress.value = `Mengonversi foto ${i + 1}/${selectedIndices.length}…`
      try {
        const jpeg = await imageToJpeg(await fetchMediaBlob(photo.url))
        files.push({
          name: jpegFilename(`${album.value.nama}-${String(photoIndex + 1).padStart(2, '0')}`),
          blob: jpeg
        })
      } catch {
        failed++
      }
    }
    
    if (!files.length) throw new Error('Tidak ada foto yang bisa diunduh')
    zipProgress.value = `Mengemas ${files.length} foto…`
    saveBlob(await zipPhotos(files), `${safeFilename(album.value.nama)}-pilihan.zip`)
    if (failed) downloadError.value = `${failed} foto gagal diunduh dan tidak masuk ZIP.`
    
    // Reset selection after successful download
    selectedPhotos.value.clear()
    selectionMode.value = false
  } catch {
    downloadError.value = 'Gagal membuat ZIP. Periksa koneksi lalu coba lagi.'
  } finally {
    downloading.value = false
    zipProgress.value = ''
  }
}

function formatDate(dateStr: string) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
}

// Keyboard navigation for lightbox
if (import.meta.client) {
  useEventListener(document, 'keydown', (e: KeyboardEvent) => {
    if (!lightboxOpen.value) return
    if (e.key === 'ArrowRight') nextPhoto()
    if (e.key === 'ArrowLeft') prevPhoto()
    if (e.key === 'Escape') closeLightbox()
    if (e.key === 'Tab') {
      const focusable = focusableInLightbox()
      if (!focusable.length) {
        e.preventDefault()
        return
      }
      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      const active = document.activeElement as HTMLElement | null
      if (e.shiftKey && (active === first || !lightboxRef.value?.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !lightboxRef.value?.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
  })
}
</script>

<template>
  <UContainer class="py-8">
    <UButton
      to="/galeri"
      label="Kembali ke Galeri"
      icon="i-lucide-arrow-left"
      variant="link"
      size="sm"
      class="mb-6"
    />

    <div v-if="loading" class="mb-8 space-y-3">
      <USkeleton class="h-8 w-1/2 rounded-lg" />
      <USkeleton class="h-4 w-2/3" />
      <USkeleton class="h-4 w-1/3" />
    </div>

    <div v-else-if="album" class="mb-8">
      <h1 class="text-2xl md:text-3xl font-bold">{{ album.nama }}</h1>
      <p class="text-muted mt-1">{{ album.deskripsi }}</p>
      <div class="flex items-center gap-4 mt-3 text-sm text-muted">
        <span class="flex items-center gap-1">
          <UIcon name="i-lucide-calendar" />
          {{ formatDate(album.tanggal_kegiatan || '') }}
        </span>
        <span class="flex items-center gap-1">
          <UIcon name="i-lucide-image" />
          {{ album.photos?.length || 0 }} foto
        </span>
      </div>
      <div v-if="images.length" class="mt-4 flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-2">
        <UButton
          :label="downloading ? 'Menyiapkan ZIP…' : 'Unduh semua (ZIP)'"
          icon="i-lucide-file-archive"
          variant="outline"
          size="sm"
          :loading="downloading"
          :disabled="selectionMode"
          class="w-full sm:w-auto"
          @click="downloadAll"
        />
        <UButton
          v-if="downloading && !selectionMode"
          label="Batal"
          icon="i-lucide-x"
          variant="outline"
          color="neutral"
          size="sm"
          :disabled="cancelRequested"
          class="w-full sm:w-auto"
          @click="cancelDownload"
        />
        <UButton
          :label="selectionMode ? 'Batal pilih' : 'Pilih foto'"
          :icon="selectionMode ? 'i-lucide-x' : 'i-lucide-check-square'"
          :variant="selectionMode ? 'solid' : 'outline'"
          :color="selectionMode ? 'neutral' : 'primary'"
          size="sm"
          :disabled="downloading"
          class="w-full sm:w-auto"
          @click="toggleSelectionMode"
        />
        <p v-if="zipProgress" class="text-muted text-xs w-full">{{ zipProgress }}</p>
        <p v-if="downloadError" class="text-error text-xs w-full">{{ downloadError }}</p>
      </div>
    </div>

    <div v-else class="py-20 text-center text-muted">Album ini tidak ditemukan.</div>

    <!-- Selection Actions Bar -->
    <div
      v-if="selectionMode"
      class="sticky top-16 z-10 mb-4 bg-elevated/95 backdrop-blur-md border border-default rounded-xl p-3 shadow-lg"
    >
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div class="text-sm flex items-center gap-2">
          <span class="font-semibold">{{ selectedPhotos.size }}</span>
          <span class="text-muted">foto dipilih</span>
          <span class="text-xs text-muted hidden sm:inline">· Tahan foto untuk mulai memilih</span>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <UButton
            icon="i-lucide-check-square"
            variant="ghost"
            size="xs"
            class="flex-1 sm:flex-none"
            @click="selectAllVisible"
          >
            <span class="hidden sm:inline">Pilih semua</span>
            <span class="sm:hidden">Semua</span>
          </UButton>
          <UButton
            icon="i-lucide-square"
            variant="ghost"
            size="xs"
            :disabled="!hasSelectedPhotos"
            class="flex-1 sm:flex-none"
            @click="deselectAll"
          >
            <span class="hidden sm:inline">Hapus pilihan</span>
            <span class="sm:hidden">Hapus</span>
          </UButton>
          <UButton
            icon="i-lucide-download"
            variant="solid"
            size="xs"
            :disabled="!hasSelectedPhotos"
            :loading="downloading"
            class="flex-1 sm:flex-none"
            @click="downloadSelected"
          >
            <span class="hidden sm:inline">Unduh pilihan (ZIP)</span>
            <span class="sm:hidden">Unduh</span>
          </UButton>
        </div>
      </div>
      <p class="text-xs text-muted mt-1 sm:hidden">Tahan foto untuk mulai memilih</p>
    </div>

    <!-- Photo Grid -->
    <div v-if="loading" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      <USkeleton v-for="i in 8" :key="i" class="aspect-square rounded-lg" />
    </div>

    <div v-else-if="pagedPhotos.length" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      <div
        v-for="(photo, index) in pagedPhotos"
        :key="photo.id"
        class="aspect-square rounded-lg overflow-hidden relative group"
        :class="{ 'ring-4 ring-primary': selectionMode && isPhotoSelected((photoPage - 1) * photosPerPage + index) }"
      >
        <button
          v-if="!selectionMode"
          class="w-full h-full cursor-pointer select-none touch-manipulation"
          @click="handlePhotoClick((photoPage - 1) * photosPerPage + index, photo)"
          @touchstart="handleTouchStart((photoPage - 1) * photosPerPage + index, photo)"
          @touchend="handleTouchEnd"
          @touchcancel="handleTouchCancel"
          @contextmenu.prevent
        >
          <Plate ratio="h-full w-full">
            <div v-if="photo.url" class="w-full h-full">
              <video v-if="isVideoUrl(photo.url)" :src="photo.url" class="w-full h-full object-cover" preload="metadata" muted />
              <img
                v-else
                :src="photo.thumb_url || photo.url"
                :srcset="thumbSrcSet(photo.thumb_url)"
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 400px"
                :alt="photo.caption || `Foto ${index + 1}`"
                class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                loading="lazy"
                decoding="async"
                width="400"
                height="400"
              />
            </div>
            <div v-else class="w-full h-full flex items-center justify-center">
              <UIcon name="i-lucide-image" class="text-2xl text-muted" />
            </div>
          </Plate>
          <div class="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
            <UIcon name="i-lucide-maximize-2" class="text-white text-xl opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </button>

        <button
          v-else
          class="w-full h-full cursor-pointer select-none"
          :disabled="!!photo.url && isVideoUrl(photo.url)"
          @click="photo.url && !isVideoUrl(photo.url) && togglePhotoSelection((photoPage - 1) * photosPerPage + index)"
        >
          <Plate ratio="h-full w-full">
            <div v-if="photo.url" class="w-full h-full">
              <video v-if="isVideoUrl(photo.url)" :src="photo.url" class="w-full h-full object-cover opacity-50" preload="metadata" muted />
              <img
                v-else
                :src="photo.thumb_url || photo.url"
                :srcset="thumbSrcSet(photo.thumb_url)"
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 400px"
                :alt="photo.caption || `Foto ${index + 1}`"
                class="w-full h-full object-cover transition-all"
                :class="isPhotoSelected((photoPage - 1) * photosPerPage + index) ? 'opacity-80' : 'opacity-100'"
                loading="lazy"
                decoding="async"
                width="400"
                height="400"
              />
            </div>
            <div v-else class="w-full h-full flex items-center justify-center">
              <UIcon name="i-lucide-image" class="text-2xl text-muted" />
            </div>
          </Plate>
          
          <!-- Checkbox overlay -->
          <div class="absolute top-2 right-2 z-10" @click.stop="photo.url && !isVideoUrl(photo.url) && togglePhotoSelection((photoPage - 1) * photosPerPage + index)">
            <div
              v-if="photo.url && !isVideoUrl(photo.url)"
              class="w-7 h-7 rounded-md border-2 flex items-center justify-center transition-all shadow-lg"
              :class="isPhotoSelected((photoPage - 1) * photosPerPage + index) 
                ? 'bg-primary border-primary' 
                : 'bg-white/20 backdrop-blur-sm border-white/50'"
            >
              <UIcon
                v-if="isPhotoSelected((photoPage - 1) * photosPerPage + index)"
                name="i-lucide-check"
                class="text-white text-base"
              />
            </div>
          </div>
        </button>
      </div>
    </div>

    <div v-if="photoCount > photosPerPage" class="flex justify-center mt-6">
      <UPagination
        v-model:page="photoPage"
        :total="photoCount"
        :items-per-page="photosPerPage"
        :sibling-count="photoPaginationSiblingCount"
      />
    </div>

    <div v-if="!loading && !!album && photoCount === 0" class="text-center py-16">
      <UIcon name="i-lucide-image-off" class="text-5xl text-muted mb-3" />
      <h3 class="font-semibold text-lg mb-1">Belum ada foto</h3>
      <p class="text-muted text-sm">Foto akan ditambahkan oleh pengurus</p>
    </div>

    <!-- Lightbox Modal -->
    <Teleport to="body">
      <div
        v-if="lightboxOpen && album?.photos?.length"
        ref="lightboxRef"
        class="lightbox-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Foto album"
        @click.self="closeLightbox"
        @touchstart.passive="onLightboxTouchStart"
        @touchend.passive="onLightboxTouchEnd"
        @touchcancel="onLightboxTouchCancel"
      >
        <button
          data-lightbox-close
          class="absolute top-4 right-4 z-10 text-white/70 hover:text-white p-2"
          aria-label="Tutup"
          @click="closeLightbox"
        >
          <UIcon name="i-lucide-x" class="text-2xl" />
        </button>

        <button
          v-if="canDownloadCurrent"
          class="absolute top-4 right-14 z-10 text-white/70 hover:text-white p-2"
          aria-label="Unduh foto ini"
          title="Unduh foto ini"
          @click="downloadCurrent"
        >
          <UIcon name="i-lucide-download" class="text-2xl" />
        </button>

        <button
          v-if="lightboxIndex > 0"
          class="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2"
          aria-label="Foto sebelumnya"
          @click="prevPhoto"
        >
          <UIcon name="i-lucide-chevron-left" class="text-3xl" />
        </button>

        <button
          v-if="album.photos && lightboxIndex < album.photos.length - 1"
          class="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2"
          aria-label="Foto berikutnya"
          @click="nextPhoto"
        >
          <UIcon name="i-lucide-chevron-right" class="text-3xl" />
        </button>

        <div class="max-w-4xl max-h-[80vh] flex items-center justify-center p-4">
          <div v-if="album && album.photos && album.photos[lightboxIndex]?.url">
            <video
              v-if="isVideoUrl(album?.photos?.[lightboxIndex]?.url || '')"
              :src="album?.photos?.[lightboxIndex]?.url"
              controls
              autoplay
              class="max-w-full max-h-[80vh] rounded-lg"
            />
            <img
              v-else
              :src="album?.photos?.[lightboxIndex]?.url"
              :alt="album?.photos?.[lightboxIndex]?.caption || ''"
              class="max-w-full max-h-[80vh] object-contain rounded-lg"
            />
          </div>
          <div v-else class="w-96 h-96 bg-elevated/20 rounded-lg flex items-center justify-center">
            <UIcon name="i-lucide-image" class="text-6xl text-white/30" />
          </div>
        </div>

        <div class="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/70 text-sm">
          {{ lightboxIndex + 1 }} / {{ album?.photos?.length || 0 }}
          <span v-if="album && album.photos && album.photos[lightboxIndex]?.caption" class="ml-2">— {{ album?.photos?.[lightboxIndex]?.caption }}</span>
        </div>
      </div>
    </Teleport>
  </UContainer>
</template>
