<script setup lang="ts">

useSeoMeta({ title: 'Kelola Pengurus - Admin Magyasaka' })

const client = useSupabaseClient()
const { data: officers, refresh } = useAsyncData('admin-officers', async () => {
  const { data, error } = await client.from('class_officers').select('*, member:members(*)').order('urutan')
  if (error) throw error
  return (data || []) as any[]
})

const { data: members } = useAsyncData('admin-members-list', async () => {
  const { data } = await client.from('members').select('*').order('nim')
  return (data || []) as any[]
})

const toast = useToast()

const modalOpen = ref(false)
const editing = ref<any>(null)
const form = ref({ member_id: '', jabatan: '', mata_kuliah: '', periode: '', urutan: 0 })
const loading = ref(false)

const formErrors = ref({ member_id: '', jabatan: '', mata_kuliah: '', periode: '', urutan: '' })

function clearErrors() {
  formErrors.value = { member_id: '', jabatan: '', mata_kuliah: '', periode: '', urutan: '' }
}

// Jabatan PJ butuh keterangan mata kuliah yang diampu.
const isPj = computed(() => /\bpj\b|penanggung\s*jawab/i.test(form.value.jabatan || ''))

// Jabatan hanya boleh salah satu dari empat posisi struktur kelas.
const JABATAN_ALLOWED = ['Ketua Kelas', 'Sekretaris', 'Bendahara', 'PJ']
const jabatanFilterOpts = [
  { label: 'Semua Jabatan', value: 'semua' },
  ...JABATAN_ALLOWED.map(j => ({ label: j, value: j }))
]
const sortJabatan = ref('tertinggi')
const filterJabatan = ref('semua')
const searchQuery = ref('')
const jabatanKey = (value: string) =>
  /^pj\b|penanggung\s*jawab/i.test((value || '').trim()) ? 'pj' : (value || '').trim().toLowerCase()
const filteredOfficers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = (officers.value || []).filter((o: any) =>
    (filterJabatan.value === 'semua' || jabatanKey(o.jabatan) === jabatanKey(filterJabatan.value))
    // Nama anggota, jabatan, mata kuliah PJ, dan periode.
    && (!q || [o.member?.nama, o.jabatan, o.mata_kuliah, o.periode].some(v => String(v || '').toLowerCase().includes(q)))
  )
  // urutan 1 = Ketua (tertinggi); 0/kosong diletakkan paling bawah.
  const order = (o: any) => {
    const n = Number(o.urutan)
    return n > 0 ? n : Number.POSITIVE_INFINITY
  }
  return list.sort((a: any, b: any) => {
    const oa = order(a)
    const ob = order(b)
    if (oa === ob) return 0
    if (oa === Number.POSITIVE_INFINITY) return 1
    if (ob === Number.POSITIVE_INFINITY) return -1
    return sortJabatan.value === 'terendah' ? ob - oa : oa - ob
  })
})

// --- Seleksi pengurus untuk hapus batch ---
const selectedIds = ref<Record<string, boolean>>({})
const selectedCount = computed(() => Object.keys(selectedIds.value).length)
const pageIds = computed(() => filteredOfficers.value.map((o: any) => o.id))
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
watch([searchQuery, sortJabatan, filterJabatan], () => clearSelection())
const jabatanError = computed(() => {
  const value = form.value.jabatan.trim()
  if (!value) return ''
  const allowed = JABATAN_ALLOWED.some(j => j.toLowerCase() === value.toLowerCase())
  return allowed ? '' : 'Jabatan harus salah satu dari: Ketua Kelas, Sekretaris, Bendahara, atau PJ.'
})

// Satu anggota hanya boleh menjabat sekali; ganti role lewat Edit.
const memberTaken = computed(() => {
  if (!form.value.member_id) return false
  return (officers.value || []).some(
    (o: any) => o.member_id === form.value.member_id && o.id !== editing.value?.id
  )
})
const memberError = computed(() =>
  memberTaken.value
    ? 'Anggota ini sudah terdaftar sebagai pengurus. Ganti role lewat tombol Edit pada pengurus tersebut.'
    : ''
)

// Urutan 1 adalah slot Ketua dan hanya boleh dipakai satu pengurus.
const ketuaTaken = computed(() => {
  const ketua = (officers.value || []).find((o: any) => Number(o.urutan) === 1)
  return !!ketua && ketua.id !== editing.value?.id
})
const urutanError = computed(() => {
  const n = Number(form.value.urutan)
  if (n > 4) return 'Urutan maksimal 4 (PJ Mata Kuliah).'
  if (n === 1 && ketuaTaken.value) return 'Urutan 1 sudah dipakai Ketua. Gunakan 2 atau lebih.'
  return ''
})

function openCreate() {
  editing.value = null
  const next = Math.min(4, Math.max(0, ...(officers.value || []).map((o: any) => Number(o.urutan) || 0)) + 1)
  form.value = { member_id: '', jabatan: '', mata_kuliah: '', periode: '', urutan: next }
  clearErrors()
  modalOpen.value = true
}

function openEdit(o: any) {
  editing.value = o
  form.value = { member_id: o.member_id, jabatan: o.jabatan, mata_kuliah: o.mata_kuliah || '', periode: o.periode, urutan: o.urutan }
  clearErrors()
  modalOpen.value = true
}

async function save() {
  clearErrors()
  let hasError = false

  if (!form.value.member_id) {
    formErrors.value.member_id = 'Anggota mahasiswa wajib dipilih'
    hasError = true
  } else if (memberError.value) {
    formErrors.value.member_id = memberError.value
    hasError = true
  }
  if (!form.value.jabatan.trim()) {
    formErrors.value.jabatan = 'Jabatan wajib diisi'
    hasError = true
  } else if (jabatanError.value) {
    formErrors.value.jabatan = jabatanError.value
    hasError = true
  }
  if (isPj.value && !form.value.mata_kuliah.trim()) {
    formErrors.value.mata_kuliah = 'Mata kuliah yang di-PJ-kan wajib diisi'
    hasError = true
  }
  if (!form.value.periode.trim()) {
    formErrors.value.periode = 'Periode kepengurusan wajib diisi'
    hasError = true
  }
  if (urutanError.value) {
    formErrors.value.urutan = urutanError.value
    hasError = true
  }

  if (hasError) {
    toast.add({ title: 'Formulir belum lengkap', description: 'Lengkapi semua field yang wajib diisi sebelum menyimpan.', color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  // Simpan label jabatan dalam bentuk baku (mis. "ketua kelas" → "Ketua Kelas").
  form.value.jabatan = JABATAN_ALLOWED.find(j => j.toLowerCase() === form.value.jabatan.trim().toLowerCase()) || form.value.jabatan.trim()
  loading.value = true
  try {
    const payload = {
      member_id: form.value.member_id,
      jabatan: form.value.jabatan || '',
      mata_kuliah: isPj.value ? (form.value.mata_kuliah.trim() || null) : null,
      periode: form.value.periode || '',
      urutan: form.value.urutan || 0
    }
    if (editing.value) {
      const { error } = await client.from('class_officers').update(payload).eq('id', editing.value.id)
      if (error) throw error
    } else {
      const { error } = await client.from('class_officers').insert(payload)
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
const deleteTitle = ref('Hapus Pengurus Kelas')
const deleteDesc = ref('Apakah Anda yakin ingin menghapus data pengurus ini? Tindakan ini bersifat permanen.')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDelete(o: any) {
  deleteTitle.value = 'Hapus Pengurus Kelas'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus '${o.member?.nama || ''}' dari jabatan ${o.jabatan}? Tindakan ini bersifat permanen.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('class_officers').delete().eq('id', o.id)
    if (error) throw error
    selectedIds.value = omitKey(selectedIds.value, o.id)
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmBulkDelete() {
  const ids = Object.keys(selectedIds.value)
  if (!ids.length) return
  deleteTitle.value = 'Hapus Pengurus Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} pengurus yang dipilih? Tindakan ini bersifat permanen.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('class_officers').delete().in('id', ids)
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

const memberOpts = computed(() => members.value?.map(m => ({
  label: `${m.nama} (${m.nim})`,
  value: m.id,
  disabled: (officers.value || []).some((o: any) => o.member_id === m.id && o.id !== editing.value?.id)
})) || [])
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-lg font-semibold flex items-center gap-2">
        <UIcon name="i-lucide-shield" class="text-primary" />
        Kelola Pengurus
      </h2>
      <UButton label="Tambah" icon="i-lucide-plus" @click="openCreate" />
    </div>

    <div class="flex flex-col sm:flex-row sm:items-center gap-2 mb-4">
      <UButton
        :icon="sortJabatan === 'tertinggi' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'"
        :label="sortJabatan === 'tertinggi' ? 'Jabatan Tertinggi' : 'Jabatan Terendah'"
        size="sm"
        variant="outline"
        color="neutral"
        title="Klik untuk membalik urutan jabatan"
        @click="sortJabatan = sortJabatan === 'tertinggi' ? 'terendah' : 'tertinggi'"
      />
      <USelect v-model="filterJabatan" :items="jabatanFilterOpts" size="sm" class="sm:w-48" aria-label="Filter jabatan" />
      <UInput v-model="searchQuery" placeholder="Cari nama atau jabatan..." size="sm" class="sm:w-60" aria-label="Cari pengurus" />
      <div class="flex items-center gap-2 sm:ml-auto">
        <p class="text-xs text-muted">{{ filteredOfficers.length }} pengurus</p>
        <template v-if="selectedCount">
          <UButton size="xs" color="error" variant="subtle" icon="i-lucide-trash-2" :label="`Hapus ${selectedCount} Terpilih`" @click="confirmBulkDelete" />
          <UButton size="xs" variant="ghost" label="Batal" @click="clearSelection" />
        </template>
      </div>
    </div>

    <UCard>
      <!-- Mobile: kartu per pengurus -->
      <div class="space-y-3 md:hidden">
        <div v-for="o in filteredOfficers" :key="o.id" class="rounded-lg border border-default p-3" :class="isSelected(o.id) ? 'bg-primary/5' : ''">
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-start gap-2">
              <UCheckbox
                class="mt-0.5"
                :model-value="isSelected(o.id)"
                :aria-label="`Pilih pengurus ${o.member?.nama || ''}`"
                @update:model-value="toggleSelected(o.id)"
              />
              <div class="min-w-0">
                <p class="font-medium wrap-break-words">{{ o.member?.nama }}</p>
                <p class="text-xs text-muted wrap-break-words">
                  {{ o.jabatan }}<span v-if="o.mata_kuliah"> · {{ o.mata_kuliah }}</span>
                </p>
              </div>
            </div>
            <div class="flex shrink-0">
              <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(o)" />
              <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(o)" />
            </div>
          </div>
          <dl class="mt-2 space-y-1 text-xs">
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Urutan</dt>
              <dd class="text-right">{{ o.urutan }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Periode</dt>
              <dd class="text-right wrap-break-words">{{ o.periode }}</dd>
            </div>
          </dl>
        </div>
        <p v-if="!filteredOfficers.length" class="py-6 text-center text-sm text-muted">
          {{ officers?.length ? 'Tidak ada pengurus yang cocok dengan filter atau pencarian.' : 'Belum ada pengurus.' }}
        </p>
      </div>

      <!-- Desktop: tabel -->
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full table-fixed text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="w-10 py-2">
                <UCheckbox
                  :model-value="pageSelectState"
                  aria-label="Pilih semua pengurus"
                  @update:model-value="toggleSelectAllPage"
                />
              </th>
              <th class="w-20 text-left py-2">Urutan</th>
              <th class="text-left py-2">Nama</th>
              <th class="w-64 text-left py-2 pr-2">Jabatan</th>
              <th class="w-32 text-left py-2">Periode</th>
              <th class="w-24 text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="o in filteredOfficers"
              :key="o.id"
              class="border-b border-default/50"
              :class="isSelected(o.id) ? 'bg-primary/5' : ''"
            >
              <td class="py-2">
                <UCheckbox
                  :model-value="isSelected(o.id)"
                  :aria-label="`Pilih pengurus ${o.member?.nama || ''}`"
                  @update:model-value="toggleSelected(o.id)"
                />
              </td>
              <td class="py-2">{{ o.urutan }}</td>
              <td class="py-2 pr-8">
                <p class="truncate" :title="o.member?.nama">{{ o.member?.nama }}</p>
              </td>
              <td class="py-2 pr-2">
                <p class="truncate" :title="o.mata_kuliah ? `${o.jabatan} · ${o.mata_kuliah}` : o.jabatan">
                  {{ o.jabatan }}<span v-if="o.mata_kuliah" class="text-muted"> · {{ o.mata_kuliah }}</span>
                </p>
              </td>
              <td class="py-2 whitespace-nowrap">{{ o.periode }}</td>
              <td class="py-2 text-right whitespace-nowrap">
                <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(o)" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(o)" />
              </td>
            </tr>
            <tr v-if="!filteredOfficers.length">
              <td colspan="6" class="py-6 text-center text-sm text-muted">
                {{ officers?.length ? 'Tidak ada pengurus yang cocok dengan filter atau pencarian.' : 'Belum ada pengurus.' }}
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
                <UIcon :name="editing ? 'i-lucide-shield-alert' : 'i-lucide-shield-plus'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Pengurus Kelas</h3>
                <p class="text-xs text-muted">Tetapkan struktur organisasi dan posisi kepengurusan kelas</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Anggota Mahasiswa <span class="text-error">*</span></label>
              <USelect v-model="form.member_id" :items="memberOpts" placeholder="Pilih Anggota Mahasiswa" size="md" class="w-full shadow-sm" :color="formErrors.member_id ? 'error' : undefined" @update:model-value="formErrors.member_id = ''" />
              <p v-if="formErrors.member_id" class="text-xs text-error mt-1">{{ formErrors.member_id }}</p>
              <p v-else class="text-xs text-muted mt-1">Anggota yang sudah menjadi pengurus ditandai nonaktif — ubah role lewat Edit.</p>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Jabatan / Posisi <span class="text-error">*</span></label>
              <UInput v-model="form.jabatan" placeholder="Contoh: Ketua Kelas / Sekretaris / Bendahara / PJ" size="md" class="w-full shadow-sm" :color="formErrors.jabatan ? 'error' : undefined" @input="formErrors.jabatan = ''" />
              <p v-if="formErrors.jabatan" class="text-xs text-error mt-1">{{ formErrors.jabatan }}</p>
              <p v-else class="text-xs text-muted mt-1">Hanya: Ketua Kelas, Sekretaris, Bendahara, atau PJ.</p>
            </div>

            <div v-if="isPj">
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Mata Kuliah yang Di-PJ-kan <span class="text-error">*</span></label>
              <UInput v-model="form.mata_kuliah" placeholder="Contoh: Jaringan Komputer" size="md" class="w-full shadow-sm" :color="formErrors.mata_kuliah ? 'error' : undefined" @input="formErrors.mata_kuliah = ''" />
              <p v-if="formErrors.mata_kuliah" class="text-xs text-error mt-1">{{ formErrors.mata_kuliah }}</p>
              <p v-else class="text-xs text-muted mt-1">Tampil di halaman publik di bawah jabatan PJ.</p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Periode Kepengurusan <span class="text-error">*</span></label>
                <UInput v-model="form.periode" placeholder="Contoh: 2023/2024" size="md" class="w-full shadow-sm" :color="formErrors.periode ? 'error' : undefined" @input="formErrors.periode = ''" />
                <p v-if="formErrors.periode" class="text-xs text-error mt-1">{{ formErrors.periode }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Urutan Tampilan <span class="text-error">*</span></label>
                <UInputNumber v-model="form.urutan" :min="ketuaTaken ? 2 : 1" :max="4" size="md" class="w-full shadow-sm" :color="formErrors.urutan ? 'error' : undefined" />
                <p v-if="formErrors.urutan" class="text-xs text-error mt-1">{{ formErrors.urutan }}</p>
                <p v-else class="text-xs text-muted mt-1">
                  1 = Ketua{{ ketuaTaken ? ' (sudah terisi)' : '' }}, 2 = Sekretaris, 3 = Bendahara, 4 = PJ Mata Kuliah
                </p>
              </div>
            </div>

            <p class="text-[11px] text-muted"><span class="text-error font-semibold">*</span> Wajib diisi</p>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" label="Simpan Pengurus" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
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
