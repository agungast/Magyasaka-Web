<script setup lang="ts">

import { computed, ref, watch } from 'vue'
import { useSeoMeta, useAsyncData, useSupabaseClient, useToast } from '#imports'
import { usePagination } from '~/composables/usePagination'
import { formatDateTime } from '~/utils/date'

useSeoMeta({ title: 'Kelola Pengumuman - Admin Magyasaka' })

const client = useSupabaseClient()
const { data: items, refresh } = useAsyncData('admin-announcements', async () => {
  const { data, error } = await client.from('announcements').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return (data || []) as any[]
})

const sortBy = ref('newest')
const filterKategori = ref('semua')
const filterPinned = ref('semua')
const searchQuery = ref('')

const kategoriOpts = [
  { label: 'Umum', value: 'umum' },
  { label: 'Akademik', value: 'akademik' },
  { label: 'Kegiatan', value: 'kegiatan' },
  { label: 'Penting', value: 'penting' }
]
const sortOpts = [
  { label: 'Terbaru Ditambahkan', value: 'newest' },
  { label: 'Terlama Ditambahkan', value: 'oldest' }
]
const kategoriFilterOpts = [
  { label: 'Semua Kategori', value: 'semua' },
  ...kategoriOpts
]
const pinnedOpts = [
  { label: 'Semua Status', value: 'semua' },
  { label: 'Pinned: Ya', value: 'ya' },
  { label: 'Pinned: Tidak', value: 'tidak' }
]

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = (items.value || []).filter((a: any) => {
    const kategori = (a.kategori || '').toLowerCase()
    if (filterKategori.value !== 'semua' && kategori !== filterKategori.value) return false
    if (filterPinned.value !== 'semua' && (a.is_pinned ? 'ya' : 'tidak') !== filterPinned.value) return false
    // Judul, isi, dan penulis — yang biasanya diingat saat mencari pengumuman lama.
    if (q && ![a.judul, a.konten, a.penulis].some(v => String(v || '').toLowerCase().includes(q))) return false
    return true
  })
  const time = (a: any) => new Date(a.created_at).getTime()
  return list.sort((a: any, b: any) => sortBy.value === 'oldest' ? time(a) - time(b) : time(b) - time(a))
})

const { page, itemsPerPage, total, pagedItems } = usePagination(filteredItems)
watch([sortBy, filterKategori, filterPinned, searchQuery], () => {
  page.value = 1
  clearSelection()
})

// --- Seleksi pengumuman untuk hapus batch ---
const selectedIds = ref<Record<string, boolean>>({})
const selectedCount = computed(() => Object.keys(selectedIds.value).length)
const pageIds = computed(() => pagedItems.value.map((a: any) => a.id))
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

const toast = useToast()

const PINNED_LIMIT = 3
const detailOpen = ref(false)
const detailItem = ref<any>(null)
const modalOpen = ref(false)
const editing = ref<any>(null)
const form = ref({ judul: '', konten: '', kategori: 'umum', is_pinned: false, penulis: '' })
const loading = ref(false)

const formErrors = ref({ judul: '', konten: '', penulis: '' })

function clearErrors() {
  formErrors.value = { judul: '', konten: '', penulis: '' }
}
const pinnedOthersCount = computed(() =>
  (items.value || []).filter((a: any) => a.is_pinned && a.id !== editing.value?.id).length
)
const pinnedLimitReached = computed(() => pinnedOthersCount.value >= PINNED_LIMIT)

function openCreate() {
  editing.value = null
  form.value = { judul: '', konten: '', kategori: 'umum', is_pinned: false, penulis: '' }
  clearErrors()
  modalOpen.value = true
}

function openDetail(a: any) {
  detailItem.value = a
  detailOpen.value = true
}

function openEdit(a: any) {
  editing.value = a
  form.value = { judul: a.judul, konten: a.konten, kategori: (a.kategori || 'umum').toLowerCase(), is_pinned: a.is_pinned, penulis: a.penulis || '' }
  clearErrors()
  modalOpen.value = true
}

async function save() {
  clearErrors()
  let hasError = false

  if (!form.value.judul.trim()) {
    formErrors.value.judul = 'Judul pengumuman wajib diisi'
    hasError = true
  }
  if (!form.value.konten.trim()) {
    formErrors.value.konten = 'Isi pengumuman wajib diisi'
    hasError = true
  }
  if (!form.value.penulis.trim()) {
    formErrors.value.penulis = 'Penulis / sumber wajib diisi'
    hasError = true
  }

  if (hasError) {
    toast.add({ title: 'Formulir belum lengkap', description: 'Lengkapi semua field yang wajib diisi sebelum menyimpan.', color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  const payload = {
    ...form.value,
    judul: form.value.judul.trim(),
    konten: form.value.konten.trim(),
    penulis: form.value.penulis.trim(),
    kategori: (form.value.kategori || 'umum').toLowerCase()
  }
  if (payload.is_pinned && pinnedLimitReached.value) {
    toast.add({ title: 'Batas pin tercapai', description: `Maksimal ${PINNED_LIMIT} pengumuman yang bisa di-pin. Lepas salah satu sorotan terlebih dahulu.`, color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }
  loading.value = true
  try {
    if (editing.value) {
      const { error } = await client.from('announcements').update(payload).eq('id', editing.value.id)
      if (error) throw error
    } else {
      const { error } = await client.from('announcements').insert(payload)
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
const deleteTitle = ref('Hapus Pengumuman')
const deleteDesc = ref('Apakah Anda yakin ingin menghapus pengumuman ini? Tindakan ini bersifat permanen.')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDelete(a: any) {
  deleteTitle.value = 'Hapus Pengumuman'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus pengumuman '${a.judul}'? Tindakan ini bersifat permanen dan tidak dapat dibatalkan.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('announcements').delete().eq('id', a.id)
    if (error) throw error
    selectedIds.value = omitKey(selectedIds.value, a.id)
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmBulkDelete() {
  const ids = Object.keys(selectedIds.value)
  if (!ids.length) return
  deleteTitle.value = 'Hapus Pengumuman Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} pengumuman yang dipilih? Tindakan ini bersifat permanen dan tidak dapat dibatalkan.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('announcements').delete().in('id', ids)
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
        <UIcon name="i-lucide-megaphone" class="text-primary" />
        Kelola Pengumuman
      </h2>
      <UButton label="Tambah" icon="i-lucide-plus" @click="openCreate" />
    </div>

    <div class="flex flex-col sm:flex-row sm:items-center gap-2 mb-4">
      <USelect v-model="sortBy" :items="sortOpts" size="sm" class="sm:w-56" aria-label="Urutkan pengumuman" />
      <USelect v-model="filterKategori" :items="kategoriFilterOpts" size="sm" class="sm:w-48" aria-label="Filter kategori" />
      <USelect v-model="filterPinned" :items="pinnedOpts" size="sm" class="sm:w-44" aria-label="Filter pinned" />
      <UInput v-model="searchQuery" placeholder="Cari judul, isi, atau penulis..." size="sm" class="sm:w-64" aria-label="Cari pengumuman" />
      <div class="flex items-center gap-2 sm:ml-auto">
        <p class="text-xs text-muted">{{ total }} pengumuman</p>
        <template v-if="selectedCount">
          <UButton
            size="xs"
            color="error"
            variant="subtle"
            icon="i-lucide-trash-2"
            :label="`Hapus ${selectedCount} Terpilih`"
            @click="confirmBulkDelete"
          />
          <UButton size="xs" variant="ghost" label="Batal" @click="clearSelection" />
        </template>
      </div>
    </div>

    <!-- Kartu mobile; tabel hanya desktop -->
    <div class="md:hidden space-y-3 mb-4">
      <UCard v-for="a in pagedItems" :key="a.id" :class="isSelected(a.id) ? 'ring-2 ring-primary/40' : ''">
        <div class="flex items-start gap-2">
          <UCheckbox
            class="mt-0.5"
            :model-value="isSelected(a.id)"
            :aria-label="`Pilih pengumuman ${a.judul}`"
            @update:model-value="toggleSelected(a.id)"
          />
          <div class="min-w-0 flex-1">
            <p class="font-medium">{{ a.judul }}</p>
            <p class="text-xs text-muted mt-1 line-clamp-2">{{ a.konten }}</p>
            <div class="flex flex-wrap items-center gap-2 mt-2">
              <UBadge :label="a.kategori" variant="outline" size="xs" class="capitalize" />
              <UBadge :label="a.is_pinned ? 'Pinned' : 'Tidak pinned'" :color="a.is_pinned ? 'warning' : 'neutral'" variant="subtle" size="xs" />
            </div>
          </div>
        </div>
        <div class="flex items-center justify-end gap-1 pt-3 mt-3 border-t border-default/50">
          <UButton size="xs" variant="ghost" icon="i-lucide-info" aria-label="Detail" @click="openDetail(a)" />
          <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(a)" />
          <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(a)" />
        </div>
      </UCard>
      <UCard v-if="!pagedItems.length" class="text-center py-6 text-sm text-muted">
        {{ items?.length ? 'Tidak ada pengumuman yang cocok dengan filter atau pencarian.' : 'Belum ada pengumuman.' }}
      </UCard>
    </div>

    <UCard class="hidden md:block">
      <div class="overflow-x-auto">
        <table class="w-full min-w-160 table-fixed text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="w-10 py-2">
                <UCheckbox
                  :model-value="pageSelectState"
                  aria-label="Pilih semua pengumuman di halaman ini"
                  @update:model-value="toggleSelectAllPage"
                />
              </th>
              <th class="text-left py-2 pr-8">Judul</th>
              <th class="w-28 text-left py-2 pr-4">Kategori</th>
              <th class="w-24 text-left py-2">Pinned</th>
              <th class="w-24 text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="a in pagedItems"
              :key="a.id"
              class="border-b border-default/50"
              :class="isSelected(a.id) ? 'bg-primary/5' : ''"
            >
              <td class="py-2">
                <UCheckbox
                  :model-value="isSelected(a.id)"
                  :aria-label="`Pilih pengumuman ${a.judul}`"
                  @update:model-value="toggleSelected(a.id)"
                />
              </td>
              <td class="py-2 pr-8">
                <p class="font-medium truncate">{{ a.judul }}</p>
                <p class="text-xs text-muted truncate">{{ a.konten }}</p>
              </td>
              <td class="py-2 pr-4 capitalize truncate">{{ a.kategori }}</td>
              <td class="py-2">{{ a.is_pinned ? 'Ya' : 'Tidak' }}</td>
              <td class="py-2 text-right">
                <UButton size="xs" variant="ghost" icon="i-lucide-info" aria-label="Detail" @click="openDetail(a)" />
                <UButton size="xs" variant="ghost" icon="i-lucide-edit" @click="openEdit(a)" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="confirmDelete(a)" />
              </td>
            </tr>
            <tr v-if="!pagedItems.length">
              <td colspan="5" class="py-6 text-center text-sm text-muted">
                {{ items?.length ? 'Tidak ada pengumuman yang cocok dengan filter atau pencarian.' : 'Belum ada pengumuman.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <AdminPagination
      v-model:page="page"
      v-model:items-per-page="itemsPerPage"
      :total="total"
      :page-size-options="[10, 20, 50, 100]"
    />

    <UModal v-model:open="detailOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-lg' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon name="i-lucide-megaphone" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">Detail Pengumuman</h3>
                <p class="text-xs text-muted">Informasi lengkap pengumuman</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" aria-label="Tutup" @click="detailOpen = false" />
          </div>

          <!-- Body -->
          <div class="space-y-4">
            <div>
              <h4 class="font-bold text-lg text-default leading-snug wrap-break-words">{{ detailItem?.judul }}</h4>
              <div class="flex flex-wrap items-center gap-2 mt-2">
                <UBadge :label="detailItem?.kategori || 'umum'" variant="outline" size="xs" class="capitalize" />
                <UBadge :label="detailItem?.is_pinned ? 'Pinned' : 'Tidak pinned'" :color="detailItem?.is_pinned ? 'warning' : 'neutral'" variant="subtle" size="xs" />
              </div>
            </div>

            <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <dt class="text-xs text-muted">Penulis / sumber</dt>
                <dd class="text-default font-medium wrap-break-words">{{ detailItem?.penulis || '-' }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted">Ditambahkan</dt>
                <dd class="text-default font-medium">{{ formatDateTime(detailItem?.created_at) }}</dd>
              </div>
            </dl>

            <div>
              <p class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Isi Pengumuman</p>
              <p class="text-sm text-default whitespace-pre-wrap wrap-break-words">{{ detailItem?.konten || 'Belum ada isi pengumuman.' }}</p>
            </div>
          </div>

          <!-- Footer -->
          <div class="flex items-center justify-end pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Tutup" size="md" class="rounded-xl px-4" @click="detailOpen = false" />
          </div>
        </div>
      </template>
    </UModal>

    <UModal v-model:open="modalOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-lg' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="editing ? 'i-lucide-megaphone' : 'i-lucide-volume-2'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Pengumuman</h3>
                <p class="text-xs text-muted">Publikasikan informasi penting untuk seluruh mahasiswa kelas</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Judul Pengumuman <span class="text-error">*</span></label>
              <UInput v-model="form.judul" placeholder="Tuliskan judul informasi..." size="md" class="w-full shadow-sm" :color="formErrors.judul ? 'error' : undefined" @input="formErrors.judul = ''" />
              <p v-if="formErrors.judul" class="text-xs text-error mt-1">{{ formErrors.judul }}</p>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Isi Pengumuman <span class="text-error">*</span></label>
              <UTextarea v-model="form.konten" placeholder="Tuliskan isi detail pengumuman..." :rows="4" size="md" class="w-full shadow-sm" :color="formErrors.konten ? 'error' : undefined" @input="formErrors.konten = ''" />
              <p v-if="formErrors.konten" class="text-xs text-error mt-1">{{ formErrors.konten }}</p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Kategori</label>
                <USelect v-model="form.kategori" :items="kategoriOpts" size="md" class="w-full shadow-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Penulis / Sumber <span class="text-error">*</span></label>
                <UInput v-model="form.penulis" placeholder="Contoh: Ketua Kelas / Sekretaris" size="md" class="w-full shadow-sm" :color="formErrors.penulis ? 'error' : undefined" @input="formErrors.penulis = ''" />
                <p v-if="formErrors.penulis" class="text-xs text-error mt-1">{{ formErrors.penulis }}</p>
              </div>
            </div>

            <div class="p-3.5 rounded-xl bg-default/40 border border-default/30">
              <label class="flex items-center gap-3 text-sm cursor-pointer select-none">
                <UCheckbox v-model="form.is_pinned" :disabled="!form.is_pinned && pinnedLimitReached" />
                <div>
                  <p class="font-medium text-default text-xs sm:text-sm">Sematkan di Beranda Utama (Highlight / Pinned)</p>
                  <p class="text-xs text-muted">Pengumuman akan ditampilkan di banner sorotan teratas beranda</p>
                </div>
              </label>
              <p v-if="!form.is_pinned && pinnedLimitReached" class="mt-2 text-xs text-warning flex items-center gap-1.5">
                <UIcon name="i-lucide-triangle-alert" class="shrink-0" />
                Batas {{ PINNED_LIMIT }} sorotan sudah tercapai. Lepas pin dari pengumuman lain terlebih dahulu.
              </p>
            </div>

            <p class="text-xs text-muted"><span class="text-error font-semibold">*</span> Wajib diisi</p>
          </div>

          <!-- Footer Actions -->
          <div class="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" label="Simpan Pengumuman" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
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
