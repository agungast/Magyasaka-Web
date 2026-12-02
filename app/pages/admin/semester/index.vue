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

const form = ref<{ nomor?: number; tipe: string; tahun_ajaran: string }>({
  nomor: 1,
  tipe: 'Ganjil',
  tahun_ajaran: ''
})
const loading = ref(false)

const nomorOpts = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ label: `Sem ${n}`, value: n }))

// Tahun ajaran: Sem 1 = 2023/2024, Sem 2 = 2024/2025, …  (formulasi: `${2022 + n}/${2023 + n}`)
function defaultTahun(nomor: number): string {
  return `${2022 + nomor}/${2023 + nomor}`
}

function nomorToTip(nomor: number): string {
  return nomor % 2 === 0 ? 'Genap' : 'Ganjil'
}

function openCreate() {
  editing.value = null
  form.value = {
    nomor: 1,
    tipe: nomorToTip(1),
    tahun_ajaran: defaultTahun(1)
  }
  modalOpen.value = true
}

function openEdit(s: any) {
  editing.value = s
  form.value = {
    nomor: s.nomor,
    tipe: s.tipe,
    tahun_ajaran: s.tahun_ajaran
  }
  modalOpen.value = true
}

async function save() {
  if (!form.value.nomor || !form.value.tahun_ajaran) return alert('Semester dan tahun ajaran wajib.')
  loading.value = true
  try {
    const payload = {
      nomor: form.value.nomor,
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
  } catch {
    alert('Gagal menyimpan semester.')
  } finally {
    loading.value = false
  }
}

const deleteModalOpen = ref(false)
const selectedSemester = ref<any>(null)
const deleteLoading = ref(false)

function confirmDelete(s: any) {
  selectedSemester.value = s
  deleteModalOpen.value = true
}

async function executeDelete() {
  if (!selectedSemester.value) return
  deleteLoading.value = true
  try {
    // FK schedules.semester_id memakai ON DELETE SET NULL. Jadwal yang
    // "tersimpan" tanpa semester tidak muncul di filter mana pun, jadi tolak.
    const { count, error: countError } = await client.from('schedules')
      .select('id', { count: 'exact', head: true })
      .eq('semester_id', selectedSemester.value.id)
    if (countError) throw countError
    if (count) {
      alert(`Semester ini masih punya ${count} jadwal. Pindahkan atau hapus jadwalnya dulu.`)
      return
    }
    const { error } = await client.from('semesters').delete().eq('id', selectedSemester.value.id)
    if (error) alert(error.message)
    else {
      deleteModalOpen.value = false
      await refresh()
    }
  } catch (e: any) {
    alert(e.message)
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
      <p class="text-xs text-muted sm:ml-auto">{{ filteredSemesters.length }} semester</p>
    </div>

    <UCard>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="text-left py-2">Nomor</th>
              <th class="text-left py-2">Tipe</th>
              <th class="text-left py-2">Tahun Ajaran</th>
              <th class="text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in filteredSemesters" :key="s.id" class="border-b border-default/50">
              <td class="py-2">{{ s.nomor }}</td>
              <td class="py-2">{{ s.tipe }}</td>
              <td class="py-2 text-muted">{{ s.tahun_ajaran }}</td>
              <td class="py-2 text-right whitespace-nowrap">
                <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(s)" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(s)" />
              </td>
            </tr>
            <tr v-if="!filteredSemesters.length">
              <td colspan="4" class="py-6 text-center text-sm text-muted">
                {{ semesters?.length ? 'Tidak ada semester yang cocok dengan filter atau pencarian.' : 'Belum ada semester. Klik Tambah Semester untuk membuatnya.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <UModal v-model:open="modalOpen">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl">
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
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nomor Semester</label>
                <USelect v-model="form.nomor" :items="nomorOpts" placeholder="Pilih Semester" size="md" class="w-full shadow-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tipe Perkuliahan</label>
                <USelect v-model="form.tipe" :items="tipeOpts" size="md" class="w-full shadow-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tahun Ajaran</label>
              <USelect v-model="form.tahun_ajaran" :items="['2023/2024', '2024/2025', '2025/2026', '2026/2027', '2027/2028']" size="md" class="w-full shadow-sm" />
              <p class="text-xs text-muted mt-1.5">Format tahun akademik perkuliahan angkatan</p>
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" :label="editing ? 'Simpan Perubahan' : 'Simpan Semester'" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Modal Konfirmasi Hapus -->
    <ConfirmModal
      v-model:open="deleteModalOpen"
      title="Hapus Semester"
      :description="`Apakah Anda yakin ingin menghapus data Semester ${selectedSemester?.nomor || ''} ${selectedSemester?.tipe || ''} (${selectedSemester?.tahun_ajaran || ''})? Semester yang masih memiliki jadwal tidak bisa dihapus.`"
      :loading="deleteLoading"
      @confirm="executeDelete"
    />
  </div>
</template>
