<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSeoMeta } from '#app'
import { useAssignments } from '~/composables/useData'
import { parseDescription } from '~/utils/description'
import { assignmentTypeIcons, assignmentTypeColors } from '~/utils/assignment'
import { deadlineInfo, effectiveDate, formatDateTime, isPastDue } from '~/utils/date'
// Fase 2: Daftar Tugas & Ujian
useSeoMeta({ title: 'Tugas & Ujian - Magyasaka' })

const { data: assignments } = useAssignments()

const filterType = ref('semua')
const filterStatus = ref<'upcoming' | 'past' | 'nodate' | 'all'>('upcoming')
const searchQuery = ref('')
const page = ref(1)
const itemsPerPage = 10

// Stored `tipe` values are lowercase (tugas/uts/uas/tubes/praktikum), so the
// filter compares against lowercase values. Labels are cased for display only.
const filterOptions = [
  { label: 'Semua tipe', value: 'semua' },
  { label: 'Tugas', value: 'tugas' },
  { label: 'UTS', value: 'uts' },
  { label: 'UAS', value: 'uas' },
  { label: 'TUBES', value: 'tubes' },
  { label: 'Praktikum', value: 'praktikum' }
]

function tipeLabel(tipe: string | null | undefined) {
  return filterOptions.find(o => o.value === tipe)?.label
    ?? (tipe ? tipe.charAt(0).toUpperCase() + tipe.slice(1) : 'Tugas')
}

// Item tanpa tanggal acuan tidak masuk "Akan datang" maupun "Terlewat".
function matchesStatus(a: any, status: typeof filterStatus.value) {
  if (status === 'all') return true
  const hasDate = !!effectiveDate(a)
  if (status === 'upcoming') return hasDate && !isPastDue(a)
  if (status === 'past') return hasDate && isPastDue(a)
  return !hasDate
}

const statusCounts = computed(() => {
  const items = (assignments.value || []) as any[]
  return {
    upcoming: items.filter(a => matchesStatus(a, 'upcoming')).length,
    past: items.filter(a => matchesStatus(a, 'past')).length,
    nodate: items.filter(a => matchesStatus(a, 'nodate')).length,
    all: items.length
  }
})

const statusOptions = computed(() => [
  { label: `Akan datang (${statusCounts.value.upcoming})`, value: 'upcoming' },
  { label: `Terlewat (${statusCounts.value.past})`, value: 'past' },
  { label: `Tanpa tenggat (${statusCounts.value.nodate})`, value: 'nodate' },
  { label: `Semua (${statusCounts.value.all})`, value: 'all' }
])

const hasActiveFilter = computed(() =>
  !!searchQuery.value.trim()
  || filterStatus.value !== 'upcoming'
  || filterType.value !== 'semua'
)

const filteredAssignments = computed(() => {
  let items = ((assignments.value || []) as any[])
    .filter(a => matchesStatus(a, filterStatus.value))
  if (filterType.value !== 'semua') {
    items = items.filter((a: any) => a.tipe === filterType.value)
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    items = items.filter((a: any) =>
      [a.judul, a.mata_kuliah, a.deskripsi, a.ruangan_ujian]
        .some(v => (v || '').toLowerCase().includes(q))
    )
  }
  return items
})

const pagedAssignments = computed(() => {
  const start = (page.value - 1) * itemsPerPage
  return filteredAssignments.value.slice(start, start + itemsPerPage)
})

const hasData = computed(() => (assignments.value || []).length > 0)

const detailOpen = ref(false)
const detailTask = ref<any>(null)

function openDetail(task: any) {
  detailTask.value = task
  detailOpen.value = true
}

watch([searchQuery, filterType, filterStatus], () => {
  page.value = 1
})

function resetFilters() {
  searchQuery.value = ''
  filterType.value = 'semua'
  filterStatus.value = 'upcoming'
}

const upcomingExams = computed(() =>
  (assignments.value || [])
    .filter((a: any) =>
      ['uts', 'uas'].includes(a.tipe) && !!effectiveDate(a) && !isPastDue(a)
    )
    .sort((a: any, b: any) => {
      const dateA = new Date(effectiveDate(a) || 0).getTime()
      const dateB = new Date(effectiveDate(b) || 0).getTime()
      return dateA - dateB
    })
    .slice(0, 4)
)

// Satu sumber label/warna badge tenggat, dibandingkan per hari kalender.
const deadlineLabel = (a: any) => deadlineInfo(effectiveDate(a)).label
const deadlineColor = (a: any) => deadlineInfo(effectiveDate(a)).color
</script>

<template>
  <UContainer class="py-8">
    <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
      <div>
        <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <UIcon name="i-lucide-clipboard-list" class="text-primary" />
          Tugas & Ujian
        </h1>
        <p class="text-muted mt-1">
          {{ filteredAssignments.length }} item
        </p>
      </div>
    </div>

    <!-- Pengingat Ujian: disembunyikan saat filter aktif agar tidak menduplikasi daftar -->
    <div v-if="upcomingExams.length > 0 && !hasActiveFilter" class="mb-8">
      <div class="flex items-center gap-2 mb-4">
          <UIcon name="i-lucide-bell-ring" class="text-error text-xl" />
        <h2 class="text-lg font-semibold">Pengingat Ujian</h2>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <UCard
          v-for="exam in upcomingExams"
          :key="exam.id"
          class="card-hover cursor-pointer"
          @click="openDetail(exam)"
        >
          <div class="flex items-start gap-3">
            <div class="w-12 h-12 rounded-xl bg-error/10 flex items-center justify-center shrink-0 mt-0.5">
              <UIcon name="i-lucide-file-warning" class="text-2xl text-error" />
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <p class="font-bold text-sm">{{ exam.judul }}</p>
                  <p class="text-xs text-muted">{{ exam.mata_kuliah }}</p>
                </div>
                <UBadge :label="deadlineLabel(exam)" :color="deadlineColor(exam)" variant="subtle" size="xs" class="shrink-0" />
              </div>
              <div class="flex flex-wrap items-center gap-2 mt-1.5">
                <span class="text-xs text-muted flex items-center gap-1">
                  <UIcon name="i-lucide-clock" />
                  {{ formatDateTime(effectiveDate(exam)) }}
                </span>
                <span v-if="exam.ruangan_ujian" class="text-xs text-muted flex items-center gap-1">
                  <UIcon name="i-lucide-map-pin" />
                  {{ exam.ruangan_ujian }}
                </span>
              </div>
              <div v-if="exam.deskripsi" class="mt-2 pt-2 border-t border-default text-xs text-muted space-y-1">
                <template v-for="(block, bi) in parseDescription(exam.deskripsi)" :key="bi">
                  <ul v-if="block.type === 'ul'" class="list-disc pl-4 space-y-1">
                    <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                  </ul>
                  <ol v-else-if="block.type === 'ol'" class="list-decimal pl-4 space-y-1">
                    <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                  </ol>
                  <p v-else class="whitespace-pre-wrap">{{ block.text }}</p>
                </template>
              </div>
            </div>
          </div>
        </UCard>
      </div>
    </div>

    <!-- Search & Filter -->
    <div class="flex flex-col sm:flex-row gap-3 mb-6">
      <UInput
        v-model="searchQuery"
        placeholder="Cari judul, mata kuliah, atau ruangan..."
        icon="i-lucide-search"
        class="flex-1"
        aria-label="Cari tugas"
      />
      <USelect
        v-model="filterStatus"
        :items="statusOptions"
        class="sm:w-48"
        aria-label="Filter status tenggat"
      />
      <USelect
        v-model="filterType"
        :items="filterOptions"
        class="sm:w-40"
        aria-label="Filter tipe"
      />
    </div>

    <!-- Daftar Tugas -->
    <div class="space-y-3">
      <UCard
        v-for="task in pagedAssignments"
        :key="task.id"
        class="card-hover transition-all cursor-pointer"
        @click="openDetail(task)"
      >
        <div class="flex items-start gap-3">
          <!-- Icon -->
          <div
            class="accent w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
            :style="{ '--accent': assignmentTypeColors[task.tipe || 'tugas'] || '#6366f1' }"
          >
            <UIcon :name="assignmentTypeIcons[task.tipe || 'tugas'] || 'i-lucide-file-text'" class="text-lg" />
          </div>

          <!-- Content -->
          <div class="flex-1 min-w-0">
            <h2 class="font-semibold text-sm">
              {{ task.judul }}
            </h2>
            <p class="text-xs text-muted mt-0.5">{{ task.mata_kuliah }}</p>
            <div v-if="task.deskripsi" class="text-xs text-muted mt-1 space-y-1">
              <template v-for="(block, bi) in parseDescription(task.deskripsi)" :key="bi">
                <ul v-if="block.type === 'ul'" class="list-disc pl-4 space-y-1">
                  <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                </ul>
                <ol v-else-if="block.type === 'ol'" class="list-decimal pl-4 space-y-1">
                  <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                </ol>
                <p v-else class="whitespace-pre-wrap">{{ block.text }}</p>
              </template>
            </div>
            <div class="flex flex-wrap items-center gap-2 mt-2">
              <span
                class="accent inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium"
                :style="{ '--accent': assignmentTypeColors[task.tipe || 'tugas'] || '#6366f1' }"
              >{{ tipeLabel(task.tipe) }}</span>
              <span v-if="effectiveDate(task)" class="text-xs text-muted flex items-center gap-1">
                <UIcon name="i-lucide-clock" />
                {{ formatDateTime(effectiveDate(task)) }}
              </span>
              <span v-if="task.ruangan_ujian" class="text-xs text-muted flex items-center gap-1">
                <UIcon name="i-lucide-map-pin" />
                {{ task.ruangan_ujian }}
              </span>
            </div>
          </div>

          <!-- Deadline badge -->
          <UBadge
            v-if="effectiveDate(task)"
            :label="deadlineLabel(task)"
            :color="deadlineColor(task)"
            variant="subtle"
            size="xs"
            class="shrink-0"
          />
        </div>
      </UCard>
    </div>

    <div v-if="filteredAssignments.length > itemsPerPage" class="flex justify-center mt-6">
      <UPagination
        v-model:page="page"
        :total="filteredAssignments.length"
        :items-per-page="itemsPerPage"
      />
    </div>

    <div v-if="filteredAssignments.length === 0" class="text-center py-16">
      <UIcon :name="hasData ? 'i-lucide-search-x' : 'i-lucide-inbox'" class="text-5xl text-muted mb-3" />
      <h2 class="font-semibold text-lg mb-1">
        {{ hasData ? 'Tidak ada hasil' : 'Belum ada tugas' }}
      </h2>
      <p class="text-muted text-sm">
        {{ hasData ? 'Tidak ada tugas yang cocok dengan pencarian atau filter.' : 'Data tugas & ujian belum diisi.' }}
      </p>
      <UButton
        v-if="hasData"
        label="Reset filter"
        icon="i-lucide-rotate-ccw"
        variant="outline"
        size="sm"
        class="mt-4"
        @click="resetFilters"
      />
    </div>

    <UModal v-model:open="detailOpen">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="assignmentTypeIcons[detailTask?.tipe || 'tugas'] || 'i-lucide-file-text'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ detailTask?.judul }}</h3>
                <p class="text-xs text-muted">{{ detailTask?.mata_kuliah }}</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="detailOpen = false" />
          </div>

          <!-- Body -->
          <div class="space-y-4">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="accent inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium" :style="{ '--accent': assignmentTypeColors[detailTask?.tipe || 'tugas'] || '#6366f1' }">
                  {{ tipeLabel(detailTask?.tipe) }}
                </span>
                <span v-if="effectiveDate(detailTask)" class="text-xs text-muted flex items-center gap-1">
                  <UIcon name="i-lucide-clock" />
                  {{ formatDateTime(effectiveDate(detailTask)) }}
                </span>
                <span v-if="detailTask?.ruangan_ujian" class="text-xs text-muted flex items-center gap-1">
                  <UIcon name="i-lucide-map-pin" />
                  {{ detailTask?.ruangan_ujian }}
                </span>
              </div>
            </div>

            <div>
              <p class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi / Petunjuk Pengerjaan</p>
              <div v-if="detailTask?.deskripsi" class="text-sm text-default space-y-1">
                <template v-for="(block, bi) in parseDescription(detailTask.deskripsi)" :key="bi">
                  <ul v-if="block.type === 'ul'" class="list-disc pl-4 space-y-1">
                    <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                  </ul>
                  <ol v-else-if="block.type === 'ol'" class="list-decimal pl-4 space-y-1">
                    <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                  </ol>
                  <p v-else class="whitespace-pre-wrap">{{ block.text }}</p>
                </template>
              </div>
              <p v-else class="text-sm text-muted">Belum ada deskripsi.</p>
            </div>
          </div>

          <div class="flex items-center justify-end pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Tutup" size="md" class="rounded-xl px-4" @click="detailOpen = false" />
          </div>
        </div>
      </template>
    </UModal>
  </UContainer>
</template>
