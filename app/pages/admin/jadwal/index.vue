<script setup lang="ts">

useSeoMeta({ title: 'Kelola Jadwal - Admin Magyasaka' })

const client = useSupabaseClient()
const { data: items, refresh } = useAsyncData('admin-schedules', async () => {
  const { data, error } = await client.from('schedules').select('*').order('hari').order('jam_mulai')
  if (error) throw error
  return (data || []) as any[]
})

const { semesters, sortedSemesters } = useActiveSemester()

const semesterOpts = computed(() =>
  sortedSemesters.value.map((s: any) => ({
    label: s.nomor === 7 ? `${semesterLabel(s)} (Magang — Tidak tersedia)` : semesterLabel(s),
    value: s.id,
    disabled: s.nomor === 7
  }))
)

const defaultEditableSemesterId = computed(() => {
  return sortedSemesters.value.find((s: any) => s.nomor !== 7)?.id || null
})

const warnaOpts = [
  { label: 'Biru', value: '#6366f1' },
  { label: 'Hijau', value: '#10b981' },
  { label: 'Merah', value: '#ef4444' },
  { label: 'Kuning', value: '#f59e0b' },
  { label: 'Ungu', value: '#8b5cf6' },
  { label: 'Pink', value: '#ec4899' },
  { label: 'Cyan', value: '#06b6d4' },
  { label: 'Oranye', value: '#f97316' }
]

const hariOpts = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'].map(h => ({ label: h, value: h }))

// Filter tabel berdasarkan semester & hari
// "Semua Semester" dihilangkan agar jadwal dari berbagai semester tidak menumpuk
// di tabel. Default: semester yang paling baru ditambahkan (created_at terbaru).
const filterSemesterId = ref<string | null>(null)
const activeFilterSemester = computed(() =>
  sortedSemesters.value.find((s: any) => s.id === filterSemesterId.value) || null
)
// Semester 7 adalah periode Magang Kerja (MBKM), tidak memiliki jadwal perkuliahan reguler.
const isInternshipFilterSemester = computed(() => activeFilterSemester.value?.nomor === 7)
const filterHari = ref('all')
const searchQuery = ref('')

const filterHariOpts = [
  { label: 'Semua Hari', value: 'all' },
  ...hariOpts
]

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (items.value || []).filter((s: any) =>
    (filterSemesterId.value !== null && s.semester_id === filterSemesterId.value)
    && (filterHari.value === 'all' || s.hari === filterHari.value)
    // Mata kuliah, dosen, ruangan, dan kode MK — tanpa mengubah filter semester/hari.
    && (!q || [s.mata_kuliah, s.dosen, s.ruangan, s.kode_mk].some(v => String(v || '').toLowerCase().includes(q)))
  )
})

// Pilih otomatis semester terbaru saat data semester tersedia
watchEffect(() => {
  if (filterSemesterId.value || !sortedSemesters.value.length) return
  filterSemesterId.value = sortedSemesters.value[0]?.id || null
})

// Pengaturan waktu perkuliahan (Jam & Menit)
const hourOptions = Array.from({ length: 16 }, (_, i) => {
  const h = String(i + 7).padStart(2, '0') // 07 hingga 22
  return { label: h, value: h }
})

const minuteOptions = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(m => ({
  label: m,
  value: m
}))

const timePresets = [
  { label: 'Pagi 1', start: '07:00', end: '11:50' },
  { label: 'Pagi 2', start: '07:00', end: '08:30' },
  { label: 'Siang 1', start: '12:30', end: '14:00' },
  { label: 'Siang 2', start: '12:30', end: '17:30' },
  { label: 'Sore', start: '16:00', end: '21:00' }
]

function applyPreset(start: string, end: string) {
  form.value.jam_mulai = start
  form.value.jam_selesai = end
}

const startHour = computed({
  get: () => form.value.jam_mulai?.slice(0, 2) || '00',
  set: (v) => {
    const m = form.value.jam_mulai?.slice(3, 5) || '00'
    form.value.jam_mulai = `${v}:${m}`
  }
})

const startMinute = computed({
  get: () => form.value.jam_mulai?.slice(3, 5) || '00',
  set: (v) => {
    const h = form.value.jam_mulai?.slice(0, 2) || '00'
    form.value.jam_mulai = `${h}:${v}`
  }
})

const endHour = computed({
  get: () => form.value.jam_selesai?.slice(0, 2) || '00',
  set: (v) => {
    const m = form.value.jam_selesai?.slice(3, 5) || '00'
    form.value.jam_selesai = `${v}:${m}`
  }
})

const endMinute = computed({
  get: () => form.value.jam_selesai?.slice(3, 5) || '00',
  set: (v) => {
    const h = form.value.jam_selesai?.slice(0, 2) || '00'
    form.value.jam_selesai = `${h}:${v}`
  }
})

const durationText = computed(() => {
  const [h1 = 0, m1 = 0] = (form.value.jam_mulai || '07:00').split(':').map(Number)
  const [h2 = 0, m2 = 0] = (form.value.jam_selesai || '11:50').split(':').map(Number)
  const totalMin = (h2 * 60 + m2) - (h1 * 60 + m1)
  if (isNaN(totalMin) || totalMin <= 0) return ''
  const hours = Math.floor(totalMin / 60)
  const mins = totalMin % 60
  if (hours > 0 && mins > 0) return `${hours} jam ${mins} mnt`
  if (hours > 0) return `${hours} jam`
  return `${mins} mnt`
})

const toast = useToast()

const modalOpen = ref(false)
const editing = ref<any>(null)
const form = ref({ semester_id: null as string | null, mata_kuliah: '', dosen: '', hari: 'Senin', jam_mulai: '00:00', jam_selesai: '00:00', ruangan: '', kode_mk: '', sks: 3, warna: '#6366f1' })
const loading = ref(false)

const formErrors = ref({
  semester_id: '',
  mata_kuliah: '',
  kode_mk: '',
  dosen: '',
  ruangan: '',
  jam_mulai: '',
  jam_selesai: '',
})

function clearErrors() {
  for (const key of Object.keys(formErrors.value) as (keyof typeof formErrors.value)[]) {
    formErrors.value[key] = ''
  }
}

function openCreate() {
  if (isInternshipFilterSemester.value) return
  editing.value = null
  const initialSemesterId = filterSemesterId.value || defaultEditableSemesterId.value
  form.value = { semester_id: initialSemesterId, mata_kuliah: '', dosen: '', hari: 'Senin', jam_mulai: '00:00', jam_selesai: '00:00', ruangan: '', kode_mk: '', sks: 3, warna: '#6366f1' }
  clearErrors()
  modalOpen.value = true
}

function semesterName(id: string | null) {
  const sem = semesters.value?.find((s: any) => s.id === id)
  return sem ? `Sem ${sem.nomor} ${sem.tipe}` : '—'
}

function openEdit(s: any) {
  editing.value = s
  form.value = {
    ...s,
    jam_mulai: s.jam_mulai?.slice(0, 5) || '07:00',
    jam_selesai: s.jam_selesai?.slice(0, 5) || '11:50'
  }
  clearErrors()
  modalOpen.value = true
}

async function save() {
  // Validasi semua field mandatory
  clearErrors()
  let hasError = false

  if (!form.value.semester_id) {
    formErrors.value.semester_id = 'Semester wajib dipilih'
    hasError = true
  } else if (semesters.value?.find((s: any) => s.id === form.value.semester_id)?.nomor === 7) {
    formErrors.value.semester_id = 'Semester 7 adalah periode Magang Kerja dan tidak dapat diisi jadwal'
    hasError = true
  }
  if (!form.value.mata_kuliah.trim()) {
    formErrors.value.mata_kuliah = 'Nama mata kuliah wajib diisi'
    hasError = true
  }
  if (!form.value.kode_mk.trim()) {
    formErrors.value.kode_mk = 'Kode MK wajib diisi'
    hasError = true
  }
  if (!form.value.dosen.trim()) {
    formErrors.value.dosen = 'Nama dosen pengampu wajib diisi'
    hasError = true
  }
  if (!form.value.ruangan.trim()) {
    formErrors.value.ruangan = 'Ruangan / Lab wajib diisi'
    hasError = true
  }
  if (form.value.jam_mulai === '00:00') {
    formErrors.value.jam_mulai = 'Jam mulai wajib diatur'
    hasError = true
  }
  if (form.value.jam_selesai === '00:00') {
    formErrors.value.jam_selesai = 'Jam selesai wajib diatur'
    hasError = true
  }
  if (!hasError && !durationText.value) {
    formErrors.value.jam_selesai = 'Jam selesai harus lebih lambat dari jam mulai'
    hasError = true
  }

  if (hasError) {
    toast.add({ title: 'Formulir belum lengkap', description: 'Lengkapi semua field yang wajib diisi sebelum menyimpan.', color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  loading.value = true
  try {
    const payload = {
      semester_id: form.value.semester_id,
      mata_kuliah: form.value.mata_kuliah.trim(),
      dosen: form.value.dosen.trim(),
      hari: form.value.hari,
      jam_mulai: form.value.jam_mulai,
      jam_selesai: form.value.jam_selesai,
      ruangan: form.value.ruangan.trim(),
      kode_mk: form.value.kode_mk.trim(),
      sks: form.value.sks,
      warna: form.value.warna
    }
    if (editing.value) {
      const { error } = await client.from('schedules').update(payload as any).eq('id', editing.value.id)
      if (error) throw error
    } else {
      const { error } = await client.from('schedules').insert(payload as any)
      if (error) throw error
    }
    modalOpen.value = false
    await refresh()
  } catch (e: any) {
    toast.add({ title: 'Gagal menyimpan', description: e.message, color: 'error', icon: 'i-lucide-circle-x' })
  } finally {
    loading.value = false
  }
}

// --- Seleksi jadwal untuk hapus batch ---
const selectedIds = ref<Record<string, boolean>>({})
const selectedCount = computed(() => Object.keys(selectedIds.value).length)
const pageIds = computed(() => filteredItems.value.map((s: any) => s.id))
const allPageSelected = computed(() => pageIds.value.length > 0 && pageIds.value.every(id => selectedIds.value[id]))
const somePageSelected = computed(() => pageIds.value.some(id => selectedIds.value[id]))
const pageSelectState = computed<boolean | 'indeterminate'>(() => allPageSelected.value ? true : somePageSelected.value ? 'indeterminate' : false)

function isSelected(id: string) {
  return !!selectedIds.value[id]
}
function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
}
function toggleSelected(id: string) {
  selectedIds.value = selectedIds.value[id]
    ? omitKey(selectedIds.value, id)
    : { ...selectedIds.value, [id]: true }
}
function toggleSelectAllPage() {
  if (allPageSelected.value) {
    const ids = new Set(pageIds.value)
    selectedIds.value = Object.fromEntries(Object.entries(selectedIds.value).filter(([id]) => !ids.has(id)))
  } else {
    const next = { ...selectedIds.value }
    for (const id of pageIds.value) next[id] = true
    selectedIds.value = next
  }
}
function clearSelection() {
  selectedIds.value = {}
}
watch([filterSemesterId, filterHari, searchQuery], () => clearSelection())

const deleteModalOpen = ref(false)
const deleteTitle = ref('Hapus Jadwal Kuliah')
const deleteDesc = ref('Apakah Anda yakin ingin menghapus jadwal ini? Tindakan ini tidak dapat dibatalkan.')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDelete(s: any) {
  deleteTitle.value = 'Hapus Jadwal Kuliah'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus jadwal mata kuliah '${s.mata_kuliah}' pada hari ${s.hari}? Tindakan ini tidak dapat dibatalkan.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('schedules').delete().eq('id', s.id)
    if (error) throw error
    selectedIds.value = omitKey(selectedIds.value, s.id)
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmBulkDelete() {
  const ids = Object.keys(selectedIds.value)
  if (!ids.length) return
  deleteTitle.value = 'Hapus Jadwal Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} jadwal yang dipilih? Tindakan ini tidak dapat dibatalkan.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('schedules').delete().in('id', ids)
    if (error) throw error
    clearSelection()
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

</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-lg font-semibold flex items-center gap-2">
        <UIcon name="i-lucide-calendar" class="text-primary" />
        Kelola Jadwal
      </h2>
      <UButton
        label="Tambah"
        icon="i-lucide-plus"
        :disabled="isInternshipFilterSemester"
        :title="isInternshipFilterSemester ? 'Semester 7 adalah periode Magang Kerja, tidak dapat diisi jadwal' : undefined"
        @click="openCreate"
      />
    </div>

    <!-- Tab filter semester: dari semester terbaru (kiri) ke lama (kanan) -->
    <div v-if="sortedSemesters.length" class="flex gap-1 overflow-x-auto pb-2 mb-4 scrollbar-subtle">
      <UButton
        v-for="sem in sortedSemesters"
        :key="sem.id"
        :color="filterSemesterId === sem.id ? 'primary' : 'neutral'"
        :variant="filterSemesterId === sem.id ? 'solid' : 'ghost'"
        size="sm"
        class="shrink-0 whitespace-nowrap"
        @click="filterSemesterId = sem.id"
      >
        <span class="md:hidden">Sem {{ sem.nomor }}</span>
        <span class="hidden md:inline">Semester {{ sem.nomor }} {{ sem.tipe }}</span>
      </UButton>
    </div>

    <!-- Semester 7: tampilkan pemberitahuan periode magang seperti di halaman jadwal user -->
    <InternshipNotice v-if="isInternshipFilterSemester" :semester="activeFilterSemester" />

    <UCard v-else>
      <div class="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
        <div class="flex flex-col sm:flex-row gap-2 flex-1">
          <USelect v-model="filterHari" :items="filterHariOpts" size="sm" class="sm:w-44" />
          <UInput v-model="searchQuery" placeholder="Cari mata kuliah, dosen, atau ruangan..." size="sm" class="sm:w-72" aria-label="Cari jadwal" />
        </div>
        <div class="flex items-center gap-2">
          <span class="text-xs text-muted">{{ filteredItems.length }} jadwal</span>
          <UButton
            v-if="filterHari !== 'all' || searchQuery"
            label="Reset"
            icon="i-lucide-x"
            size="xs"
            variant="ghost"
            color="neutral"
            @click="filterHari = 'all'; searchQuery = ''"
          />
          <template v-if="selectedCount">
            <UButton size="xs" color="error" variant="subtle" icon="i-lucide-trash-2" :label="`Hapus ${selectedCount} Terpilih`" @click="confirmBulkDelete" />
            <UButton size="xs" variant="ghost" label="Batal" @click="clearSelection" />
          </template>
        </div>
      </div>
      <!-- Mobile: kartu per jadwal -->
      <div class="space-y-3 md:hidden">
        <div v-for="s in filteredItems" :key="s.id" class="rounded-lg border border-default p-3" :class="isSelected(s.id) ? 'bg-primary/5' : ''">
          <div class="flex items-start gap-2">
            <UCheckbox
              class="mt-0.5"
              :model-value="isSelected(s.id)"
              :aria-label="`Pilih jadwal ${s.mata_kuliah}`"
              @update:model-value="toggleSelected(s.id)"
            />
            <div class="min-w-0 flex-1">
              <p class="font-medium wrap-break-words">{{ s.mata_kuliah }}</p>
              <p class="text-xs text-muted wrap-break-words">{{ s.dosen }}</p>
            </div>
          </div>
          <dl class="mt-2 space-y-1 text-xs">
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Semester</dt>
              <dd class="text-right">{{ semesterName(s.semester_id) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Hari</dt>
              <dd class="text-right">{{ s.hari }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Jam</dt>
              <dd class="text-right">{{ s.jam_mulai.slice(0, 5) }} - {{ s.jam_selesai.slice(0, 5) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Ruangan</dt>
              <dd class="text-right wrap-break-words">{{ s.ruangan }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Warna</dt>
              <dd><span class="inline-block w-3 h-3 rounded-full" :style="{ backgroundColor: s.warna }" aria-label="warna" /></dd>
            </div>
          </dl>
          <div class="flex items-center justify-end gap-1 pt-2 mt-3 -mr-3 -mb-1 border-t border-default/50">
            <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(s)" />
            <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(s)" />
          </div>
        </div>
        <p v-if="!filteredItems.length" class="py-6 text-center text-sm text-muted">
          {{ items?.length ? 'Tidak ada jadwal yang cocok dengan filter atau pencarian.' : 'Belum ada jadwal.' }}
        </p>
      </div>

      <!-- Desktop: tabel -->
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="w-10 py-2">
                <UCheckbox
                  :model-value="pageSelectState"
                  aria-label="Pilih semua jadwal"
                  @update:model-value="toggleSelectAllPage"
                />
              </th>
              <th class="text-left py-2">Mata Kuliah</th>
              <th class="text-left py-2">Semester</th>
              <th class="text-left py-2">Hari</th>
              <th class="text-left py-2">Jam</th>
              <th class="text-left py-2">Ruangan</th>
              <th class="text-left py-2">Warna</th>
              <th class="text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="s in filteredItems"
              :key="s.id"
              class="border-b border-default/50"
              :class="isSelected(s.id) ? 'bg-primary/5' : ''"
            >
              <td class="py-2">
                <UCheckbox
                  :model-value="isSelected(s.id)"
                  :aria-label="`Pilih jadwal ${s.mata_kuliah}`"
                  @update:model-value="toggleSelected(s.id)"
                />
              </td>
              <td class="py-2">
                <p class="font-medium">{{ s.mata_kuliah }}</p>
                <p class="text-xs text-muted">{{ s.dosen }}</p>
              </td>
              <td class="py-2 text-xs text-muted">{{ semesterName(s.semester_id) }}</td>
              <td class="py-2">{{ s.hari }}</td>
              <td class="py-2">{{ s.jam_mulai.slice(0, 5) }} - {{ s.jam_selesai.slice(0, 5) }}</td>
              <td class="py-2">{{ s.ruangan }}</td>
              <td class="py-2">
                <span class="inline-block w-3 h-3 rounded-full" :style="{ backgroundColor: s.warna }" aria-label="warna" />
              </td>
              <td class="py-2 text-right">
                <UButton size="xs" variant="ghost" icon="i-lucide-edit" @click="openEdit(s)" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="confirmDelete(s)" />
              </td>
            </tr>
            <tr v-if="!filteredItems.length">
              <td colspan="8" class="py-6 text-center text-muted">
                {{ items?.length ? 'Tidak ada jadwal yang cocok dengan filter atau pencarian.' : 'Belum ada jadwal.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <UModal v-model:open="modalOpen">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="editing ? 'i-lucide-calendar-clock' : 'i-lucide-calendar-plus'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Jadwal Kuliah</h3>
                <p class="text-xs text-muted">Atur jadwal mata kuliah per semester dan jam perkuliahan</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Semester <span class="text-error">*</span></label>
                <USelect v-model="form.semester_id" :items="semesterOpts" placeholder="Pilih Semester" size="md" class="w-full shadow-sm" :color="formErrors.semester_id ? 'error' : undefined" />
                <p v-if="formErrors.semester_id" class="text-xs text-error mt-1">{{ formErrors.semester_id }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Hari <span class="text-error">*</span></label>
                <USelect v-model="form.hari" :items="hariOpts" placeholder="Pilih Hari" size="md" class="w-full shadow-sm" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div class="sm:col-span-2">
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Mata Kuliah <span class="text-error">*</span></label>
                <UInput v-model="form.mata_kuliah" placeholder="Contoh: Pemrograman Web" size="md" class="w-full shadow-sm" :color="formErrors.mata_kuliah ? 'error' : undefined" @input="formErrors.mata_kuliah = ''" />
                <p v-if="formErrors.mata_kuliah" class="text-xs text-error mt-1">{{ formErrors.mata_kuliah }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Kode MK <span class="text-error">*</span></label>
                <UInput v-model="form.kode_mk" placeholder="000-000-000" size="md" class="w-full shadow-sm" :color="formErrors.kode_mk ? 'error' : undefined" @input="formErrors.kode_mk = ''" />
                <p v-if="formErrors.kode_mk" class="text-xs text-error mt-1">{{ formErrors.kode_mk }}</p>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div class="sm:col-span-2">
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Dosen Pengampu <span class="text-error">*</span></label>
                <UInput v-model="form.dosen" placeholder="Nama dosen beserta gelar" size="md" class="w-full shadow-sm" :color="formErrors.dosen ? 'error' : undefined" @input="formErrors.dosen = ''" />
                <p v-if="formErrors.dosen" class="text-xs text-error mt-1">{{ formErrors.dosen }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Jumlah SKS</label>
                <UInputNumber v-model="form.sks" :min="1" :max="6" size="md" class="w-full shadow-sm" />
                <p class="text-xs text-muted mt-1">Rentang 1–6 SKS</p>
              </div>
            </div>

            <!-- Custom Time Picker Section -->
            <div
              class="p-4 rounded-xl border space-y-3 transition-colors"
              :class="formErrors.jam_mulai || formErrors.jam_selesai
                ? 'bg-error/5 border-error/40'
                : 'bg-default/40 border-default/30'"
            >
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <UIcon name="i-lucide-clock" class="text-primary text-base" />
                  <label class="text-xs font-semibold text-muted uppercase tracking-wider">Waktu Perkuliahan <span class="text-error">*</span></label>
                </div>
                <span v-if="durationText" class="text-xs text-primary font-medium bg-primary/10 px-2.5 py-0.5 rounded-full border border-primary/20">
                  Durasi: {{ durationText }}
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <!-- Jam Mulai -->
                <div
                  class="p-3 rounded-xl border shadow-xs transition-colors"
                  :class="formErrors.jam_mulai ? 'bg-error/5 border-error/40' : 'bg-elevated/80 border-default/30'"
                >
                  <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center gap-1.5">
                      <div class="w-2 h-2 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50" />
                      <span class="text-xs font-semibold text-default">Jam Mulai</span>
                    </div>
                    <span class="text-xs font-mono text-muted">{{ form.jam_mulai }} WIB</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <USelect v-model="startHour" :items="hourOptions" size="md" class="flex-1 text-center font-mono" @update:model-value="formErrors.jam_mulai = ''; formErrors.jam_selesai = ''" />
                    <span class="text-muted font-bold text-base select-none">:</span>
                    <USelect v-model="startMinute" :items="minuteOptions" size="md" class="flex-1 text-center font-mono" @update:model-value="formErrors.jam_mulai = ''; formErrors.jam_selesai = ''" />
                  </div>
                  <p v-if="formErrors.jam_mulai" class="text-xs text-error mt-2">{{ formErrors.jam_mulai }}</p>
                </div>

                <!-- Jam Selesai -->
                <div
                  class="p-3 rounded-xl border shadow-xs transition-colors"
                  :class="formErrors.jam_selesai ? 'bg-error/5 border-error/40' : 'bg-elevated/80 border-default/30'"
                >
                  <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center gap-1.5">
                      <div class="w-2 h-2 rounded-full bg-amber-500 shadow-xs shadow-amber-500/50" />
                      <span class="text-xs font-semibold text-default">Jam Selesai</span>
                    </div>
                    <span class="text-xs font-mono text-muted">{{ form.jam_selesai }} WIB</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <USelect v-model="endHour" :items="hourOptions" size="md" class="flex-1 text-center font-mono" @update:model-value="formErrors.jam_selesai = ''" />
                    <span class="text-muted font-bold text-base select-none">:</span>
                    <USelect v-model="endMinute" :items="minuteOptions" size="md" class="flex-1 text-center font-mono" @update:model-value="formErrors.jam_selesai = ''" />
                  </div>
                  <p v-if="formErrors.jam_selesai" class="text-xs text-error mt-2">{{ formErrors.jam_selesai }}</p>
                </div>
              </div>

              <!-- Pilihan Cepat Slot Perkuliahan -->
              <div class="pt-1">
                <span class="text-xs font-medium text-muted block mb-1.5">Pilihan Cepat Sesi Kuliah:</span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="preset in timePresets"
                    :key="preset.label"
                    type="button"
                    :class="[
                      'text-xs px-2.5 py-1 rounded-lg border transition-all select-none',
                      form.jam_mulai === preset.start && form.jam_selesai === preset.end
                        ? 'bg-primary/15 border-primary/40 text-primary font-semibold shadow-xs'
                        : 'border-default/30 bg-elevated/50 hover:bg-primary/10 hover:border-primary/30 hover:text-primary text-muted'
                    ]"
                    @click="applyPreset(preset.start, preset.end)"
                  >
                    {{ preset.label }} ({{ preset.start }} - {{ preset.end }})
                  </button>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Ruangan / Lab <span class="text-error">*</span></label>
                <UInput v-model="form.ruangan" placeholder="Contoh: Lab Jaringan 2" size="md" class="w-full shadow-sm" :color="formErrors.ruangan ? 'error' : undefined" @input="formErrors.ruangan = ''" />
                <p v-if="formErrors.ruangan" class="text-xs text-error mt-1">{{ formErrors.ruangan }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Warna Aksen</label>
                <USelect v-model="form.warna" :items="warnaOpts" placeholder="Pilih Warna" size="md" class="w-full shadow-sm" />
              </div>
            </div>

            <p class="text-xs text-muted"><span class="text-error font-semibold">*</span> Wajib diisi</p>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" label="Simpan Jadwal" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
          </div>
        </div>
      </template>
    </UModal>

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
