<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSeoMeta } from '#app'
import { useAsyncData, useSupabaseClient, useToast } from '#imports'
import { usePagination } from '~/composables/usePagination'
import { formatDateId } from '~/utils/date'
import { formatRupiah, parseNominal, summarizeKas } from '~/utils/kas'

declare const definePageMeta: (meta: any) => void

definePageMeta({ middleware: 'bendahara' })

useSeoMeta({ title: 'Kelola Kas - Admin Magyasaka' })

const client = useSupabaseClient()
const toast = useToast()

const { data: items, refresh } = useAsyncData('admin-kas-transactions', async () => {
  const { data, error } = await client.from('kas_transactions')
    .select('*')
    .order('tanggal', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data || []) as any[]
})

const summary = computed(() => summarizeKas(items.value))

const filterTipe = ref('semua')
const searchQuery = ref('')
const tipeFilterOpts = [
  { label: 'Semua Tipe', value: 'semua' },
  { label: 'Pemasukan', value: 'masuk' },
  { label: 'Pengeluaran', value: 'keluar' }
]

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (items.value || []).filter((t: any) => {
    if (filterTipe.value !== 'semua' && t.tipe !== filterTipe.value) return false
    if (q && ![t.kategori, t.keterangan, t.tanggal].some(v => String(v || '').toLowerCase().includes(q))) return false
    return true
  })
})

const { page, itemsPerPage, total, pagedItems } = usePagination(filteredItems, 10)
watch([filterTipe, searchQuery], () => { page.value = 1 })

type KasForm = {
  tanggal: string
  tipe: 'masuk' | 'keluar'
  kategori: string
  keterangan: string
  nominal: string
}

const emptyForm = (): KasForm => ({ tanggal: '', tipe: 'masuk', kategori: '', keterangan: '', nominal: '' })

const modalOpen = ref(false)
const editing = ref<any>(null)
const form = ref<KasForm>(emptyForm())
const loading = ref(false)
const formErrors = ref({ tanggal: '', kategori: '', keterangan: '', nominal: '' })

const tipeOpts = [
  { label: 'Pemasukan', value: 'masuk' },
  { label: 'Pengeluaran', value: 'keluar' }
]

function clearErrors() {
  formErrors.value = { tanggal: '', kategori: '', keterangan: '', nominal: '' }
}

function openCreate() {
  editing.value = null
  form.value = emptyForm()
  clearErrors()
  modalOpen.value = true
}

function openEdit(t: any) {
  editing.value = t
  form.value = {
    tanggal: t.tanggal || '',
    tipe: t.tipe === 'keluar' ? 'keluar' : 'masuk',
    kategori: t.kategori || '',
    keterangan: t.keterangan || '',
    nominal: String(t.nominal ?? '')
  }
  clearErrors()
  modalOpen.value = true
}

const nominalPreview = computed(() => {
  const n = parseNominal(form.value.nominal)
  return n === null ? '' : formatRupiah(n)
})

async function save() {
  clearErrors()

  const nominal = parseNominal(form.value.nominal)
  if (!form.value.tanggal) formErrors.value.tanggal = 'Tanggal wajib dipilih'
  if (!form.value.kategori.trim()) formErrors.value.kategori = 'Kategori wajib diisi'
  if (!form.value.keterangan.trim()) formErrors.value.keterangan = 'Keterangan wajib diisi'
  if (nominal === null) formErrors.value.nominal = 'Nominal harus bilangan bulat rupiah lebih dari 0'

  if (Object.values(formErrors.value).some(Boolean)) {
    toast.add({ title: 'Formulir belum lengkap', description: 'Lengkapi field yang ditandai sebelum menyimpan.', color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  loading.value = true
  try {
    const payload = {
      tanggal: form.value.tanggal,
      tipe: form.value.tipe,
      kategori: form.value.kategori.trim(),
      keterangan: form.value.keterangan.trim(),
      nominal: nominal as number
    }
    if (editing.value) {
      const { error } = await client.from('kas_transactions').update(payload).eq('id', editing.value.id)
      if (error) throw error
    } else {
      const { error } = await client.from('kas_transactions').insert(payload)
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
const deleteTitle = ref('Hapus Transaksi Kas')
const deleteDesc = ref('')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDelete(t: any) {
  deleteTitle.value = 'Hapus Transaksi Kas'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${t.tipe === 'masuk' ? 'pemasukan' : 'pengeluaran'} "${t.keterangan}" sebesar ${formatRupiah(t.nominal)}? Tindakan ini bersifat permanen.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('kas_transactions').delete().eq('id', t.id)
    if (error) throw error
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
    <div class="flex items-center justify-between gap-3 mb-4">
      <h2 class="text-lg font-semibold flex items-center gap-2">
        <UIcon name="i-lucide-wallet" class="text-primary" />
        Kelola Kas
      </h2>
      <UButton label="Tambah Transaksi" icon="i-lucide-plus" @click="openCreate" />
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
      <UCard>
        <p class="text-xs font-semibold text-muted uppercase tracking-wider">Total Masuk</p>
        <p class="mt-1 text-xl font-bold tabular-nums text-success">{{ formatRupiah(summary.masuk) }}</p>
      </UCard>
      <UCard>
        <p class="text-xs font-semibold text-muted uppercase tracking-wider">Total Keluar</p>
        <p class="mt-1 text-xl font-bold tabular-nums text-error">{{ formatRupiah(summary.keluar) }}</p>
      </UCard>
      <UCard>
        <p class="text-xs font-semibold text-muted uppercase tracking-wider">Saldo</p>
        <p class="mt-1 text-xl font-bold tabular-nums" :class="summary.saldo < 0 ? 'text-error' : 'text-primary'">{{ formatRupiah(summary.saldo) }}</p>
      </UCard>
    </div>

    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
      <USelect v-model="filterTipe" :items="tipeFilterOpts" size="sm" class="sm:w-44" aria-label="Filter tipe transaksi" />
      <UInput v-model="searchQuery" placeholder="Cari kategori atau keterangan..." size="sm" class="sm:w-72" aria-label="Cari transaksi" />
      <p class="text-xs text-muted sm:ml-auto">{{ filteredItems.length }} transaksi</p>
    </div>

    <UCard>
      <div class="divide-y divide-default">
        <div v-for="t in pagedItems" :key="t.id" class="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <p class="font-medium text-sm wrap-anywhere">{{ t.keterangan }}</p>
              <UBadge
                :label="t.tipe === 'masuk' ? 'Masuk' : 'Keluar'"
                :color="t.tipe === 'masuk' ? 'success' : 'error'"
                variant="subtle"
                size="xs"
              />
              <UBadge :label="t.kategori" color="neutral" variant="soft" size="xs" />
            </div>
            <p class="text-xs text-muted mt-1">{{ formatDateId(t.tanggal) }}</p>
          </div>
          <p class="font-semibold tabular-nums text-sm whitespace-nowrap" :class="t.tipe === 'masuk' ? 'text-success' : 'text-error'">
            {{ t.tipe === 'masuk' ? '+' : '−' }} {{ formatRupiah(t.nominal) }}
          </p>
          <div class="flex items-center gap-1 shrink-0">
            <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit transaksi" @click="openEdit(t)" />
            <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus transaksi" @click="confirmDelete(t)" />
          </div>
        </div>
        <p v-if="!pagedItems.length" class="py-8 text-center text-sm text-muted">
          {{ items?.length ? 'Tidak ada transaksi yang cocok dengan filter atau pencarian.' : 'Belum ada transaksi kas. Klik Tambah Transaksi untuk mencatat.' }}
        </p>
      </div>
    </UCard>

    <AdminPagination
      v-model:page="page"
      v-model:items-per-page="itemsPerPage"
      :total="total"
      :page-size-options="[10, 20, 50]"
    />

    <UModal v-model:open="modalOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-lg' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="editing ? 'i-lucide-pencil' : 'i-lucide-wallet'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Transaksi Kas</h3>
                <p class="text-xs text-muted">Tercatat di halaman transparansi kas publik</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <div class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tanggal <span class="text-error">*</span></label>
                <DateTimeField v-model="form.tanggal" date-only side="top" placeholder="Pilih tanggal" :aria-label="'Tanggal transaksi'" />
                <p v-if="formErrors.tanggal" class="text-xs text-error mt-1">{{ formErrors.tanggal }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tipe <span class="text-error">*</span></label>
                <USelect v-model="form.tipe" :items="tipeOpts" size="md" class="w-full shadow-sm" aria-label="Tipe transaksi" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Kategori <span class="text-error">*</span></label>
              <UInput v-model="form.kategori" placeholder="Contoh: Iuran, Konsumsi, Perlengkapan" size="md" class="w-full shadow-sm" maxlength="50" :color="formErrors.kategori ? 'error' : undefined" @input="formErrors.kategori = ''" />
              <p v-if="formErrors.kategori" class="text-xs text-error mt-1">{{ formErrors.kategori }}</p>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nominal (Rp) <span class="text-error">*</span></label>
              <UInput v-model="form.nominal" type="text" inputmode="numeric" placeholder="Contoh: 150000" size="md" class="w-full shadow-sm" maxlength="13" :color="formErrors.nominal ? 'error' : undefined" @input="formErrors.nominal = ''" />
              <p v-if="formErrors.nominal" class="text-xs text-error mt-1">{{ formErrors.nominal }}</p>
              <p v-else-if="nominalPreview" class="text-xs text-muted mt-1">{{ nominalPreview }}</p>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Keterangan <span class="text-error">*</span></label>
              <UTextarea v-model="form.keterangan" placeholder="Tuliskan detail transaksi..." :rows="3" size="md" class="w-full shadow-sm" maxlength="500" :color="formErrors.keterangan ? 'error' : undefined" @input="formErrors.keterangan = ''" />
              <p v-if="formErrors.keterangan" class="text-xs text-error mt-1">{{ formErrors.keterangan }}</p>
            </div>

            <p class="text-xs text-muted"><span class="text-error font-semibold">*</span> Wajib diisi</p>
          </div>

          <div class="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" :label="editing ? 'Simpan Perubahan' : 'Simpan Transaksi'" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
          </div>
        </div>
      </template>
    </UModal>

    <ConfirmModal
      v-model:open="deleteModalOpen"
      :title="deleteTitle"
      :description="deleteDesc"
      :loading="deleteLoading"
      @confirm="executeDelete"
    />
  </div>
</template>
