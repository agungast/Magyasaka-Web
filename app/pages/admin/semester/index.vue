<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSeoMeta } from '#app'
import { useSupabaseClient, useAsyncData } from '#imports'

useSeoMeta({ title: 'Kelola Semester - Admin Magyasaka' })

const client = useSupabaseClient()
const { data: semesters, refresh } = useAsyncData('admin-semesters', async () => {
  const { data, error } = await client.from('semesters').select('*').order('nomor')
  if (error) throw error
  return (data || []) as any[]
}, { lazy: true })

const modalOpen = ref(false)
const editing = ref<any>(null)
const sortBy = ref('nomor-asc')
const filterTipe = ref('semua')
const filterTahun = ref('semua')
const searchQuery = ref('')

const tipeOpts = ['Ganjil', 'Genap']
const sortOpts = [
  { label: 'Nomor Terkecil', value: 'nomor-asc' },
  { label: 'Nomor Terbesar', value: 'nomor-desc' }
]
const tipeFilterOpts = [
  { label: 'Semua Tipe', value: 'semua' },
  ...tipeOpts.map(t => ({ label: t, value: t }))
]
const tahunFilterOpts = computed(() => {
  const years = [...new Set((semesters.value || []).map((s: any) => s.tahun_ajaran).filter(Boolean))]
  return [
    { label: 'Semua Tahun Ajaran', value: 'semua' },
    ...years.sort((a, b) => b.localeCompare(a)).map(y => ({ label: y, value: y }))
  ]
})

const filteredSemesters = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = (semesters.value || []).filter((s: any) => {
    if (filterTipe.value !== 'semua' && s.tipe !== filterTipe.value) return false
    if (filterTahun.value !== 'semua' && s.tahun_ajaran !== filterTahun.value) return false
    // "sem 3", tipe, atau tahun ajaran.
    if (q && ![`Sem ${s.nomor}`, s.tipe, s.tahun_ajaran].some(v => String(v || '').toLowerCase().includes(q))) return false
    return true
  })
  return list.sort((a: any, b: any) => sortBy.value === 'nomor-desc' ? Number(b.nomor) - Number(a.nomor) : Number(a.nomor) - Number(b.nomor))
})

// --- Seleksi semester untuk hapus batch ---
const selectedIds = ref<Record<string, boolean>>({})
const selectedCount = computed(() => Object.keys(selectedIds.value).length)
const pageIds = computed(() => filteredSemesters.value.map((s: any) => s.id))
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
watch([sortBy, filterTipe, filterTahun, searchQuery], () => clearSelection())

const toast = useToast()

const form = ref<{ nomor: number | undefined; tipe: string; tahun_ajaran: string }>({
  nomor: undefined,
  tipe: '',
  tahun_ajaran: ''
})
const loading = ref(false)

const formErrors = ref({ nomor: '', tipe: '', tahun_ajaran: '' })

function clearErrors() {
  formErrors.value = { nomor: '', tipe: '', tahun_ajaran: '' }
}

const nomorOpts = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ label: `Sem ${n}`, value: n }))
const tipeSelectOpts = ['Ganjil', 'Genap'].map(t => ({ label: t, value: t }))
const tahunAjaranOpts = ['2023/2024', '2024/2025', '2025/2026', '2026/2027', '2027/2028'].map(t => ({ label: t, value: t }))

function openCreate() {
  editing.value = null
  form.value = { nomor: undefined, tipe: '', tahun_ajaran: '' }
  clearErrors()
  modalOpen.value = true
}

function openEdit(s: any) {
  editing.value = s
  form.value = { nomor: s.nomor, tipe: s.tipe, tahun_ajaran: s.tahun_ajaran }
  clearErrors()
  modalOpen.value = true
}

async function save() {
  clearErrors()
  let hasError = false

  if (!form.value.nomor) {
    formErrors.value.nomor = 'Nomor semester wajib dipilih'
    hasError = true
  }
  if (!form.value.tipe) {
    formErrors.value.tipe = 'Tipe perkuliahan wajib dipilih'
    hasError = true
  }
  if (!form.value.tahun_ajaran) {
    formErrors.value.tahun_ajaran = 'Tahun ajaran wajib dipilih'
    hasError = true
  }

  if (hasError) {
    toast.add({ title: 'Formulir belum lengkap', description: 'Lengkapi semua field yang wajib diisi sebelum menyimpan.', color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  loading.value = true
  try {
    const payload = {
      nomor: form.value.nomor as number,
      tipe: form.value.tipe,
      tahun_ajaran: form.value.tahun_ajaran
    }
    if (editing.value) {
      const { error } = await client.from('semesters').update(payload).eq('id', editing.value.id)
      if (error) throw error
    } else {
      const { error } = await client.from('semesters').insert(payload)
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

const deleteModalOpen = ref(false)
const deleteTitle = ref('Hapus Semester')
const deleteDesc = ref('Apakah Anda yakin ingin menghapus semester ini? Semester yang masih memiliki jadwal tidak bisa dihapus.')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDelete(s: any) {
  deleteTitle.value = 'Hapus Semester'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus data Semester ${s.nomor} ${s.tipe} (${s.tahun_ajaran})? Semester yang masih memiliki jadwal tidak bisa dihapus.`
  pendingDeleteAction = async () => {
    const { count, error: countError } = await client.from('schedules')
      .select('id', { count: 'exact', head: true })
      .eq('semester_id', s.id)
    if (countError) throw countError
    if (count) {
      toast.add({ title: 'Tidak bisa dihapus', description: `Semester ini masih punya ${count} jadwal. Pindahkan atau hapus jadwalnya dulu.`, color: 'warning', icon: 'i-lucide-triangle-alert' })
      return
    }
    const { error } = await client.from('semesters').delete().eq('id', s.id)
    if (error) throw error
    selectedIds.value = omitKey(selectedIds.value, s.id)
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmBulkDelete() {
  const ids = Object.keys(selectedIds.value)
  if (!ids.length) return
  deleteTitle.value = 'Hapus Semester Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} semester yang dipilih? Semester yang masih memiliki jadwal tidak bisa dihapus.`
  pendingDeleteAction = async () => {
    const { count, error: countError } = await client.from('schedules')
      .select('id', { count: 'exact', head: true })
      .in('semester_id', ids)
    if (countError) throw countError
    if (count) {
      toast.add({ title: 'Tidak bisa dihapus', description: `Masih ada ${count} jadwal pada semester terpilih. Pindahkan atau hapus jadwalnya dulu.`, color: 'warning', icon: 'i-lucide-triangle-alert' })
      return
    }
    const { error } = await client.from('semesters').delete().in('id', ids)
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
        <UIcon name="i-lucide-calendar-days" class="text-primary" />
        Kelola Semester
      </h2>
      <UButton label="Tambah Semester" icon="i-lucide-plus" @click="openCreate" />
    </div>

    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
      <USelect v-model="sortBy" :items="sortOpts" size="sm" class="sm:w-44" aria-label="Urutkan semester" />
      <USelect v-model="filterTipe" :items="tipeFilterOpts" size="sm" class="sm:w-40" aria-label="Filter tipe semester" />
      <USelect v-model="filterTahun" :items="tahunFilterOpts" size="sm" class="sm:w-52" aria-label="Filter tahun ajaran" />
      <UInput v-model="searchQuery" placeholder="Cari tipe atau tahun ajaran..." size="sm" class="sm:w-64" aria-label="Cari semester" />
      <div class="flex items-center gap-2 sm:ml-auto">
        <p class="text-xs text-muted">{{ filteredSemesters.length }} semester</p>
        <template v-if="selectedCount">
          <UButton size="xs" color="error" variant="subtle" icon="i-lucide-trash-2" :label="`Hapus ${selectedCount} Terpilih`" @click="confirmBulkDelete" />
          <UButton size="xs" variant="ghost" label="Batal" @click="clearSelection" />
        </template>
      </div>
    </div>

    <!-- Kartu mobile; tabel hanya desktop -->
    <div class="md:hidden space-y-3 mb-4">
      <UCard v-for="s in filteredSemesters" :key="s.id" :class="isSelected(s.id) ? 'ring-2 ring-primary/40' : ''">
        <div class="flex items-start gap-2">
          <UCheckbox
            class="mt-0.5"
            :model-value="isSelected(s.id)"
            :aria-label="`Pilih semester ${s.nomor} ${s.tipe}`"
            @update:model-value="toggleSelected(s.id)"
          />
          <div class="min-w-0 flex-1">
            <p class="font-medium">Sem {{ s.nomor }} {{ s.tipe }}</p>
            <p class="text-xs text-muted mt-1">{{ s.tahun_ajaran }}</p>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(s)" />
            <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(s)" />
          </div>
        </div>
      </UCard>
      <UCard v-if="!filteredSemesters.length" class="text-center py-6 text-sm text-muted">
        {{ semesters?.length ? 'Tidak ada semester yang cocok dengan filter atau pencarian.' : 'Belum ada semester. Klik Tambah Semester untuk membuatnya.' }}
      </UCard>
    </div>

    <UCard class="hidden md:block">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="w-10 py-2">
                <UCheckbox
                  :model-value="pageSelectState"
                  aria-label="Pilih semua semester"
                  @update:model-value="toggleSelectAllPage"
                />
              </th>
              <th class="text-left py-2">Nomor</th>
              <th class="text-left py-2">Tipe</th>
              <th class="text-left py-2">Tahun Ajaran</th>
              <th class="text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="s in filteredSemesters"
              :key="s.id"
              class="border-b border-default/50"
              :class="isSelected(s.id) ? 'bg-primary/5' : ''"
            >
              <td class="py-2">
                <UCheckbox
                  :model-value="isSelected(s.id)"
                  :aria-label="`Pilih semester ${s.nomor} ${s.tipe}`"
                  @update:model-value="toggleSelected(s.id)"
                />
              </td>
              <td class="py-2">{{ s.nomor }}</td>
              <td class="py-2">{{ s.tipe }}</td>
              <td class="py-2 text-muted">{{ s.tahun_ajaran }}</td>
              <td class="py-2 text-right whitespace-nowrap">
                <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(s)" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(s)" />
              </td>
            </tr>
            <tr v-if="!filteredSemesters.length">
              <td colspan="5" class="py-6 text-center text-sm text-muted">
                {{ semesters?.length ? 'Tidak ada semester yang cocok dengan filter atau pencarian.' : 'Belum ada semester. Klik Tambah Semester untuk membuatnya.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <UModal v-model:open="modalOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-lg' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="editing ? 'i-lucide-calendar-cog' : 'i-lucide-calendar-plus'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Semester</h3>
                <p class="text-xs text-muted">Kelola data periode semester perkuliahan dan tahun ajaran</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nomor Semester <span class="text-error">*</span></label>
                <USelect v-model="form.nomor" :items="nomorOpts" placeholder="Pilih nomor semester" size="md" class="w-full shadow-sm" :color="formErrors.nomor ? 'error' : undefined" @update:model-value="formErrors.nomor = ''" />
                <p v-if="formErrors.nomor" class="text-xs text-error mt-1">{{ formErrors.nomor }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tipe Perkuliahan <span class="text-error">*</span></label>
                <USelect v-model="form.tipe" :items="tipeSelectOpts" placeholder="Pilih tipe perkuliahan" size="md" class="w-full shadow-sm" :color="formErrors.tipe ? 'error' : undefined" @update:model-value="formErrors.tipe = ''" />
                <p v-if="formErrors.tipe" class="text-xs text-error mt-1">{{ formErrors.tipe }}</p>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tahun Ajaran <span class="text-error">*</span></label>
              <USelect v-model="form.tahun_ajaran" :items="tahunAjaranOpts" placeholder="Pilih tahun ajaran" size="md" class="w-full shadow-sm" :color="formErrors.tahun_ajaran ? 'error' : undefined" @update:model-value="formErrors.tahun_ajaran = ''" />
              <p v-if="formErrors.tahun_ajaran" class="text-xs text-error mt-1">{{ formErrors.tahun_ajaran }}</p>
              <p v-else class="text-xs text-muted mt-1.5">Format tahun akademik perkuliahan angkatan</p>
            </div>

            <p class="text-xs text-muted"><span class="text-error font-semibold">*</span> Wajib diisi</p>
          </div>

          <!-- Footer Actions -->
          <div class="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" :label="editing ? 'Simpan Perubahan' : 'Simpan Semester'" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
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
