<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSeoMeta } from '#app'
import { thumbSrcSet } from '~/utils/image'
// Fase 3: Galeri Kegiatan
useSeoMeta({ title: 'Galeri - Magyasaka' })

const searchQuery = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const debouncedSearch = useDebounce(searchQuery, 400)
const page = ref(1)
const itemsPerPage = 9

interface GaleriList {
  items: any[]
  total: number
  totalAll: number
  page: number
  featured: any[]
}

const hasFilter = computed(() =>
  !!searchQuery.value.trim() || !!dateFrom.value || !!dateTo.value
)

// `tanggal_kegiatan` bertipe DATE; potong waktu bila ada agar perbandingan
// string tetap inklusif per hari.
const dateOnly = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : '')

// Pagination + filter dijalankan di server; browser hanya menerima satu halaman.
const params = computed(() => ({
  page: page.value,
  q: debouncedSearch.value.trim(),
  from: dateOnly(dateFrom.value),
  to: dateOnly(dateTo.value)
}))

const { data, status, error, refresh } = useAsyncData<GaleriList>(
  'public-galeri',
  () => $fetch('/api/public/galeri', { query: params.value }),
  { watch: [params] }
)

// Lazy: data album belum ada saat pindah halaman — tampilkan skeleton, bukan
// state "Belum ada album".
const loading = computed(() => !data.value && (status.value === 'pending' || status.value === 'idle'))

const featuredAlbums = computed(() => data.value?.featured ?? [])
const visibleCount = computed(() => data.value?.total ?? 0)
const totalAll = computed(() => data.value?.totalAll ?? 0)
const pagedAlbums = computed(() => data.value?.items ?? [])

watch([searchQuery, dateFrom, dateTo], () => {
  page.value = 1
})

watch(visibleCount, (value) => {
  const maxPage = Math.max(1, Math.ceil(value / itemsPerPage))
  if (page.value > maxPage) page.value = maxPage
})

function resetFilters() {
  searchQuery.value = ''
  dateFrom.value = ''
  dateTo.value = ''
}

function formatDate(dateStr: string) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
}

function getPhotoCount(album: any) {
  // photos(count) dari PostgREST; fallback ke array penuh.
  return album.photos?.[0]?.count ?? album.photos?.length ?? 0
}

// Cover album: thumbnail eksplisit bila ada, fallback cover_url asli.
function coverOf(album: any) {
  return album.cover_thumb_url || album.cover_url || null
}
</script>

<template>
  <UContainer class="py-8">
    <div class="mb-8">
      <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2">
        <UIcon name="i-lucide-image" class="text-primary" />
        Galeri Kegiatan
      </h1>
      <p class="text-muted mt-1">Dokumentasi momen berharga angkatan Magyasaka</p>
      <div class="mt-4">
        <UButton to="/galeri/ajukan" label="Ajukan Galeri" icon="i-lucide-send" size="sm" />
      </div>
    </div>

    <!-- Skeleton saat album sedang dimuat -->
    <div v-if="loading" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <UCard v-for="i in 6" :key="i">
        <USkeleton class="h-40 w-full rounded-lg mb-3" />
        <USkeleton class="h-4 w-2/3 mb-2" />
        <USkeleton class="h-3 w-full" />
      </UCard>
    </div>

    <DataError v-else-if="error" @retry="refresh()" />

    <template v-else>
    <!-- Pencarian & filter tanggal -->
    <div class="flex flex-col md:flex-row md:items-end gap-3 mb-8">
      <UInput
        v-model="searchQuery"
        icon="i-lucide-search"
        placeholder="Cari album..."
        class="flex-1"
        aria-label="Cari album"
      />
      <div class="grid grid-cols-2 gap-2">
        <div>
          <span class="block text-xs text-muted mb-1">Dari</span>
          <!-- Kalender bertema, sama dengan field tanggal di admin. -->
          <DateTimeField v-model="dateFrom" date-only placeholder="Pilih tanggal" aria-label="Dari tanggal" />
        </div>
        <div>
          <span class="block text-xs text-muted mb-1">Sampai</span>
          <DateTimeField v-model="dateTo" date-only placeholder="Pilih tanggal" aria-label="Sampai tanggal" />
        </div>
      </div>
      <UButton
        v-if="hasFilter"
        label="Reset"
        icon="i-lucide-rotate-ccw"
        variant="outline"
        @click="resetFilters"
      />
    </div>

    <!-- Album Pilihan: hanya tanpa filter, agar tidak menduplikasi hasil -->
    <section v-if="!hasFilter && featuredAlbums.length > 0" class="mb-12">
      <div class="flex items-center gap-2 mb-6">
        <UIcon name="i-lucide-sparkles" class="text-primary text-xl" />
        <h2 class="text-lg font-semibold">Album Pilihan</h2>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <NuxtLink
          v-for="album in featuredAlbums"
          :key="album.id"
          :to="`/galeri/${album.id}`"
          class="group"
        >
          <UCard class="card-hover overflow-hidden h-full">
            <!-- Cover placeholder -->
            <Plate class="mb-4">
              <div v-if="coverOf(album)" class="w-full h-full">
                <img
                  :src="coverOf(album)"
                  :srcset="thumbSrcSet(album.cover_thumb_url)"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  :alt="album.nama"
                  class="w-full h-full object-cover"
                  loading="lazy"
                  decoding="async"
                  width="800"
                  height="400"
                />
              </div>
              <div v-else class="w-full h-full flex items-center justify-center">
                <span class="text-xs text-muted">{{ getPhotoCount(album) }} foto</span>
              </div>
            </Plate>
            <div>
              <div class="flex items-center gap-2 mb-1">
                <h3 class="font-display font-bold text-base group-hover:text-primary transition-colors">{{ album.nama }}</h3>
                <UBadge label="Unggulan" icon="i-lucide-star" color="warning" variant="subtle" size="xs" />
              </div>
              <p class="text-sm text-muted line-clamp-2 mb-2">{{ album.deskripsi }}</p>
              <div class="flex items-center gap-3 text-xs text-muted">
                <span class="flex items-center gap-1">
                  <UIcon name="i-lucide-calendar" />
                  {{ formatDate(album.tanggal_kegiatan || '') }}
                </span>
                <span class="flex items-center gap-1">
                  <UIcon name="i-lucide-image" />
                  {{ getPhotoCount(album) }} foto
                </span>
              </div>
            </div>
          </UCard>
        </NuxtLink>
      </div>
    </section>

    <!-- Daftar album: sisanya saat tanpa filter, atau semua hasil saat filter aktif -->
    <section v-if="pagedAlbums.length">
      <div class="flex items-center gap-2 mb-6">
        <UIcon :name="hasFilter ? 'i-lucide-search' : 'i-lucide-folder'" class="text-primary text-xl" />
        <h2 class="text-lg font-semibold">
          {{ hasFilter ? `Hasil Pencarian (${visibleCount})` : (featuredAlbums.length ? 'Album Lainnya' : 'Semua Album') }}
        </h2>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <NuxtLink
          v-for="album in pagedAlbums"
          :key="album.id"
          :to="`/galeri/${album.id}`"
          class="group"
        >
          <UCard class="card-hover h-full">
            <Plate class="mb-3">
              <div v-if="coverOf(album)" class="w-full h-full">
                <img
                  :src="coverOf(album)"
                  :srcset="thumbSrcSet(album.cover_thumb_url)"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
                  :alt="album.nama"
                  class="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  loading="lazy"
                  decoding="async"
                  width="400"
                  height="400"
                />
              </div>
              <div v-else class="w-full h-full flex items-center justify-center">
                <UIcon name="i-lucide-camera" class="text-3xl text-muted" />
              </div>
            </Plate>
            <h3 class="font-display font-semibold text-sm group-hover:text-primary transition-colors mb-1">{{ album.nama }}</h3>
            <p class="text-xs text-muted line-clamp-2 mb-2">{{ album.deskripsi }}</p>
            <div class="flex items-center gap-3 text-xs text-muted">
              <span class="flex items-center gap-1">
                <UIcon name="i-lucide-calendar" />
                {{ formatDate(album.tanggal_kegiatan || '') }}
              </span>
              <span class="flex items-center gap-1">
                <UIcon name="i-lucide-image" />
                {{ getPhotoCount(album) }}
              </span>
            </div>
          </UCard>
        </NuxtLink>
      </div>
    </section>

    <div v-if="visibleCount > itemsPerPage" class="flex justify-center mt-6">
      <UPagination
        v-model:page="page"
        :total="visibleCount"
        :items-per-page="itemsPerPage"
      />
    </div>

    <div v-if="hasFilter && visibleCount === 0" class="text-center py-16">
      <UIcon name="i-lucide-search-x" class="text-5xl text-muted mb-3" />
      <h3 class="font-semibold text-lg mb-1">Tidak ada album yang cocok</h3>
      <p class="text-muted text-sm">Coba kata kunci atau rentang tanggal lain.</p>
      <UButton
        label="Reset filter"
        icon="i-lucide-rotate-ccw"
        variant="outline"
        size="sm"
        class="mt-4"
        @click="resetFilters"
      />
    </div>

    <div v-else-if="totalAll === 0" class="text-center py-16">
      <UIcon name="i-lucide-image-off" class="text-5xl text-muted mb-3" />
      <h3 class="font-semibold text-lg mb-1">Belum ada album</h3>
      <p class="text-muted text-sm">Album kegiatan akan ditampilkan di sini</p>
    </div>
    </template>
  </UContainer>
</template>
