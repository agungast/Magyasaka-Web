<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAnnouncements } from '~/composables/useData'
import { parseDescription } from '~/utils/description'
import { announcementColors } from '~/utils/announcement'
import { formatDateId } from '~/utils/date'

useSeoMeta({ title: 'Pengumuman - Magyasaka' })

const { data: announcements, status } = useAnnouncements()

const searchQuery = ref('')
const filterKategori = ref('semua')
const kategoriFilterOpts = [
  { label: 'Semua Kategori', value: 'semua' },
  { label: 'Umum', value: 'umum' },
  { label: 'Akademik', value: 'akademik' },
  { label: 'Kegiatan', value: 'kegiatan' },
  { label: 'Penting', value: 'penting' }
]

const list = computed(() => announcements.value || [])
const filteredList = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return list.value.filter((a) => {
    const kategori = (a.kategori || '').toLowerCase()
    if (filterKategori.value !== 'semua' && kategori !== filterKategori.value) return false
    if (q && ![a.judul, a.konten, a.penulis].some(v => String(v || '').toLowerCase().includes(q))) return false
    return true
  })
})

// Arsip: tampilkan per halaman supaya tidak semua pengumuman dimuat sekaligus.
const { page, itemsPerPage, total, pagedItems } = usePagination(filteredList, 10)
watch([searchQuery, filterKategori], () => { page.value = 1 })
</script>

<template>
  <UContainer class="py-8">
    <div class="mb-8">
      <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2">
        <UIcon name="i-lucide-megaphone" class="text-primary" />
        Pengumuman
      </h1>
      <p class="text-muted mt-1">Semua pengumuman kelas, terbaru di atas.</p>
    </div>

    <div v-if="status === 'pending' && !list.length" class="space-y-4">
      <USkeleton v-for="i in 3" :key="i" class="h-24 rounded-xl" />
    </div>

    <div v-else-if="!list.length" class="text-center py-16 border-y border-default">
      <UIcon name="i-lucide-megaphone" class="text-3xl text-muted mb-2" />
      <p class="text-muted text-sm">Belum ada pengumuman.</p>
    </div>

    <template v-else>
      <div class="flex flex-col sm:flex-row sm:items-center gap-2 mb-4">
        <UInput v-model="searchQuery" placeholder="Cari judul, isi, atau penulis..." size="sm" class="sm:w-72" aria-label="Cari pengumuman" />
        <USelect v-model="filterKategori" :items="kategoriFilterOpts" size="sm" class="sm:w-48" aria-label="Filter kategori pengumuman" />
        <p class="text-xs text-muted sm:ml-auto">{{ total }} pengumuman</p>
      </div>

      <div v-if="!pagedItems.length" class="text-center py-12 border-y border-default">
        <UIcon name="i-lucide-search-x" class="text-3xl text-muted mb-2" />
        <p class="text-muted text-sm">Tidak ada pengumuman yang cocok dengan pencarian atau filter.</p>
      </div>

      <div v-else class="divide-y divide-default">
        <article v-for="announcement in pagedItems" :key="announcement.id" class="py-5 flex items-start gap-4">
          <div class="accent w-10 h-10 rounded-md flex items-center justify-center shrink-0" :style="{ '--accent': 'var(--ui-color-primary)' }">
            <UIcon name="i-lucide-megaphone" class="text-lg" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2 mb-1">
              <h2 class="font-display font-semibold text-sm sm:text-base">{{ announcement.judul }}</h2>
              <span v-if="announcement.is_pinned" class="text-primary inline-flex items-center">
                <UIcon name="i-lucide-pin" class="text-sm" />
                <span class="sr-only">Disematkan</span>
              </span>
            </div>
            <div class="text-sm text-muted space-y-1">
              <template v-for="(block, bi) in parseDescription(announcement.konten)" :key="bi">
                <ul v-if="block.type === 'ul'" class="list-disc pl-4 space-y-1">
                  <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                </ul>
                <ol v-else-if="block.type === 'ol'" class="list-decimal pl-4 space-y-1">
                  <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                </ol>
                <p v-else class="whitespace-pre-wrap">{{ block.text }}</p>
              </template>
            </div>
            <div class="flex flex-wrap items-center gap-3 mt-2">
              <UBadge
                :label="announcement.kategori || 'umum'"
                :color="announcementColors[announcement.kategori || 'umum'] || 'neutral'"
                variant="outline"
                size="sm"
                class="capitalize"
              />
              <span class="text-xs text-muted">{{ formatDateId(announcement.created_at) }} • {{ announcement.penulis }}</span>
            </div>
          </div>
        </article>
      </div>

      <div v-if="total > itemsPerPage" class="mt-8 flex justify-center">
        <UPagination
          v-model:page="page"
          :total="total"
          :items-per-page="itemsPerPage"
        />
      </div>
    </template>
  </UContainer>
</template>
