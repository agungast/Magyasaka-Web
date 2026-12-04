<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSeoMeta } from '#app'
import { useProjects } from '~/composables/useData'
import { formatDateId } from '~/utils/date'
import { projectKategoriLabel, projectKategoris } from '~/utils/project'
// Fase 3: Katalog Proyek Kelas
useSeoMeta({ title: 'Proyek Kelas - Magyasaka' })

const { data: projects, error, refresh } = useProjects()

const searchQuery = ref('')
const filterKategori = ref('semua')
const dateFrom = ref('')
const dateTo = ref('')
const page = ref(1)
const itemsPerPage = 9

const allProjects = computed(() => (projects.value || []))

const FEATURED_LIMIT = 4
const highlightedProjects = computed(() =>
  allProjects.value.filter((p: any) => p.is_highlighted).slice(0, FEATURED_LIMIT)
)

// Sorotan sudah tampil di atas; jangan ulang proyek yang sama di daftar bawah.
// Proyek unggulan di luar kuota tetap tampil di daftar biasa.
const otherProjects = computed(() => {
  const shown = new Set(highlightedProjects.value.map((p: any) => p.id))
  return allProjects.value.filter((p: any) => !shown.has(p.id))
})

const kategoriOptions = computed(() => {
  const names = Array.from(new Set(allProjects.value.flatMap((p: any) => projectKategoris(p.kategori)))) as string[]
  names.sort((a, b) => a.localeCompare(b))
  return [
    { label: 'Semua kategori', value: 'semua' },
    ...names.map(n => ({ label: projectKategoriLabel(n), value: n }))
  ]
})

// Proyek tanpa kategori tetap tampil sebagai "umum".
const kategoris = (p: any) => {
  const list = projectKategoris(p.kategori)
  return list.length ? list : ['umum']
}

const hasFilter = computed(() =>
  !!searchQuery.value.trim()
  || filterKategori.value !== 'semua'
  || !!dateFrom.value
  || !!dateTo.value
)

const dateOnly = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : '')

const filteredProjects = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const from = dateOnly(dateFrom.value)
  const to = dateOnly(dateTo.value)
  return allProjects.value.filter((p: any) => {
    if (filterKategori.value !== 'semua' && !projectKategoris(p.kategori).includes(filterKategori.value)) return false
    if (q) {
      const haystack = [
        p.nama,
        p.deskripsi,
        ...(Array.isArray(p.teknologi) ? p.teknologi : []),
        ...(Array.isArray(p.anggota) ? p.anggota : [])
      ].join(' ').toLowerCase()
      if (!haystack.includes(q)) return false
    }
    if (!from && !to) return true
    const d = dateOnly(p.tanggal_selesai)
    if (!d) return false
    return (!from || d >= from) && (!to || d <= to)
  })
})

// Tanpa filter: sorotan tampil terpisah, sisanya dipaginasi.
// Dengan filter: semua hasil masuk satu grid agar tidak ada proyek ganda.
const visibleProjects = computed(() => hasFilter.value ? filteredProjects.value : otherProjects.value)
const visibleCount = computed(() => visibleProjects.value.length)
const pagedProjects = computed(() => {
  const start = (page.value - 1) * itemsPerPage
  return visibleProjects.value.slice(start, start + itemsPerPage)
})

watch([searchQuery, filterKategori, dateFrom, dateTo], () => {
  page.value = 1
})

function resetFilters() {
  searchQuery.value = ''
  filterKategori.value = 'semua'
  dateFrom.value = ''
  dateTo.value = ''
}

const kategoriColors: Record<string, string> = {
  IoT: '#10b981',
  'Mobile App': '#6366f1',
  Security: '#f43f5e',
  Web: '#0ea5e9',
  AI: '#a855f7',
  akademik: '#f59e0b'
}
</script>

<template>
  <UContainer class="py-8">
    <div class="mb-8">
      <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2">
        <UIcon name="i-lucide-folder-code" class="text-primary" />
        Proyek Kelas
      </h1>
      <p class="text-muted mt-1">Karya dan proyek akademik mahasiswa Magyasaka</p>
    </div>

    <DataError v-if="error" @retry="refresh()" />

    <template v-else>
    <!-- Pencarian & filter -->
    <div class="flex flex-col md:flex-row md:items-end gap-3 mb-8">
      <UInput
        v-model="searchQuery"
        icon="i-lucide-search"
        placeholder="Cari nama, teknologi, atau anggota..."
        class="flex-1"
        aria-label="Cari proyek"
      />
      <USelect
        v-model="filterKategori"
        :items="kategoriOptions"
        class="md:w-48"
        aria-label="Filter kategori"
      />
      <div class="grid grid-cols-2 gap-2">
        <div>
          <span class="block text-xs text-muted mb-1">Selesai dari</span>
          <!-- Kalender bertema, sama dengan filter tanggal di Galeri. -->
          <DateTimeField v-model="dateFrom" date-only placeholder="Pilih tanggal" aria-label="Tanggal selesai dari" />
        </div>
        <div>
          <span class="block text-xs text-muted mb-1">Sampai</span>
          <DateTimeField v-model="dateTo" date-only placeholder="Pilih tanggal" aria-label="Tanggal selesai sampai" />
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

    <!-- Sorotan Terbaik: hanya tanpa filter -->
    <section v-if="!hasFilter && highlightedProjects.length > 0" class="mb-12">
      <div class="flex items-center gap-2 mb-6">
        <UIcon name="i-lucide-trophy" class="text-amber-500 text-xl" />
        <h2 class="text-lg font-semibold">Sorotan Terbaik</h2>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <NuxtLink
          v-for="project in highlightedProjects"
          :key="project.id"
          :to="`/proyek/${project.id}`"
          class="group"
        >
          <UCard class="card-hover h-full border-2 border-amber-500/20 hover:border-amber-500/40">
            <div class="flex flex-wrap items-center gap-2 mb-3">
              <UBadge
                label="⭐ Unggulan"
                class="accent"
                :style="{ '--accent': 'var(--ui-color-warning-500)' }"
                variant="outline"
                size="xs"
              />
              <UBadge
                v-for="kategori in kategoris(project)"
                :key="kategori"
                :label="projectKategoriLabel(kategori)"
                class="accent-text"
                :style="{ '--accent': kategoriColors[kategori] || '#6366f1' }"
                variant="outline"
                size="xs"
              />
            </div>
            <h3 class="font-bold text-lg mb-2 group-hover:text-primary transition-colors">{{ project.nama }}</h3>
            <p class="text-sm text-muted line-clamp-3 mb-4">{{ project.deskripsi }}</p>
            <div class="flex flex-wrap gap-1.5 mb-3">
              <UBadge
                v-for="tech in project.teknologi"
                :key="tech"
                :label="tech"
                variant="outline"
                size="xs"
              />
            </div>
            <div class="flex items-center gap-1 text-xs text-muted">
              <UIcon name="i-lucide-users" />
              <span>{{ project.anggota?.join(', ') }}</span>
            </div>
            <div v-if="project.tanggal_selesai" class="flex items-center gap-1 text-xs text-muted mt-1">
              <UIcon name="i-lucide-calendar-check" />
              <span>Selesai: {{ formatDateId(project.tanggal_selesai) }}</span>
            </div>
          </UCard>
        </NuxtLink>
      </div>
    </section>

    <!-- Semua Proyek -->
    <section v-if="visibleCount > 0">
      <div class="flex items-center gap-2 mb-6">
        <UIcon name="i-lucide-grid-3x3" class="text-primary text-xl" />
        <h2 class="text-lg font-semibold">{{ hasFilter ? 'Hasil Pencarian' : 'Semua Proyek' }}</h2>
        <span v-if="hasFilter" class="text-xs text-muted">{{ visibleCount }} hasil</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <NuxtLink
          v-for="project in pagedProjects"
          :key="project.id"
          :to="`/proyek/${project.id}`"
          class="group"
        >
          <UCard class="card-hover h-full">
            <!-- Thumbnail placeholder -->
            <Plate class="mb-3">
              <div v-if="project.thumbnail_url" class="w-full h-full">
                <img
                  :src="project.thumb_url || project.thumbnail_url"
                  :alt="project.nama"
                  class="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  loading="lazy"
                  decoding="async"
                  width="400"
                  height="400"
                />
              </div>
              <div v-else class="w-full h-full flex items-center justify-center">
                <UIcon name="i-lucide-code-2" class="text-3xl text-muted" />
              </div>
            </Plate>
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <UBadge
                v-for="kategori in kategoris(project)"
                :key="kategori"
                :label="projectKategoriLabel(kategori)"
                class="accent-text"
                :style="{ '--accent': kategoriColors[kategori] || '#6366f1' }"
                variant="outline"
                size="xs"
              />
              <UBadge
                v-if="project.is_highlighted"
                label="⭐ Proyek Unggulan"
                class="accent"
                :style="{ '--accent': 'var(--ui-color-warning-500)' }"
                variant="outline"
                size="xs"
              />
            </div>
            <h3 class="font-semibold text-sm group-hover:text-primary transition-colors mb-1">{{ project.nama }}</h3>
            <p class="text-xs text-muted line-clamp-2 mb-2">{{ project.deskripsi }}</p>
            <div v-if="project.tanggal_selesai" class="flex items-center gap-1 text-xs text-muted mb-2">
              <UIcon name="i-lucide-calendar-check" />
              <span>Selesai: {{ formatDateId(project.tanggal_selesai) }}</span>
            </div>
            <div class="flex flex-wrap gap-1">
              <UBadge
                v-for="tech in (project.teknologi || []).slice(0, 3)"
                :key="tech"
                :label="tech"
                variant="outline"
                size="xs"
              />
              <UBadge
                v-if="(project.teknologi || []).length > 3"
                :label="`+${(project.teknologi || []).length - 3}`"
                variant="outline"
                size="xs"
              />
            </div>
          </UCard>
        </NuxtLink>
      </div>
      <div v-if="visibleCount > itemsPerPage" class="flex justify-center mt-8">
        <UPagination
          v-model:page="page"
          :total="visibleCount"
          :items-per-page="itemsPerPage"
        />
      </div>
    </section>

    <div v-if="hasFilter && visibleCount === 0" class="text-center py-16">
      <UIcon name="i-lucide-search-x" class="text-5xl text-muted mb-3" />
      <h3 class="font-semibold text-lg mb-1">Tidak ada proyek yang cocok</h3>
      <p class="text-muted text-sm mb-4">Coba kata kunci atau filter lain.</p>
      <UButton
        label="Reset Filter"
        icon="i-lucide-rotate-ccw"
        variant="outline"
        @click="resetFilters"
      />
    </div>

    <div v-else-if="allProjects.length === 0" class="text-center py-16">
      <UIcon name="i-lucide-package-open" class="text-5xl text-muted mb-3" />
      <h3 class="font-semibold text-lg mb-1">Belum ada proyek</h3>
      <p class="text-muted text-sm">Proyek kelas akan ditampilkan di sini</p>
    </div>
    </template>
  </UContainer>
</template>
