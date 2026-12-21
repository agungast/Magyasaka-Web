<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSeoMeta } from '#app'
import { useAsyncData, useSupabaseClient } from '#imports'
import { usePagination } from '~/composables/usePagination'
import { formatDateId } from '~/utils/date'
import { formatRupiah, summarizeKas } from '~/utils/kas'

useSeoMeta({
  title: 'Transparansi Dana Kas - Magyasaka',
  description: 'Laporan pemasukan, pengeluaran, dan saldo kas Magyasaka yang terbuka untuk anggota.'
})

const client = useSupabaseClient()

const { data: items, pending } = useAsyncData('public-kas-transactions', async () => {
  const { data, error } = await client.from('kas_transactions')
    .select('*')
    .order('tanggal', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) {
    // Jangan gagalkan halaman bila migration kas belum dijalankan.
    console.error('Gagal memuat transaksi kas:', error.message)
    return []
  }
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
    if (q && ![t.kategori, t.keterangan].some(v => String(v || '').toLowerCase().includes(q))) return false
    return true
  })
})

const { page, itemsPerPage, total, pagedItems } = usePagination(filteredItems, 10)
watch([filterTipe, searchQuery], () => { page.value = 1 })
</script>

<template>
  <UContainer class="py-8">
    <div class="mx-auto max-w-4xl">
      <div class="mb-6">
        <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <UIcon name="i-lucide-wallet" class="text-primary" />
          Transparansi Dana Kas
        </h1>
        <p class="text-muted mt-2">
          Catatan pemasukan dan pengeluaran kas Magyasaka yang terbuka untuk anggota. Diperbarui oleh bendahara.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <UCard>
          <p class="text-xs font-semibold text-muted uppercase tracking-wider">Total Pemasukan</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-success">{{ formatRupiah(summary.masuk) }}</p>
        </UCard>
        <UCard>
          <p class="text-xs font-semibold text-muted uppercase tracking-wider">Total Pengeluaran</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-error">{{ formatRupiah(summary.keluar) }}</p>
        </UCard>
        <UCard class="ring-1 ring-primary/20">
          <p class="text-xs font-semibold text-muted uppercase tracking-wider">Saldo Saat Ini</p>
          <p class="mt-1 text-2xl font-bold tabular-nums" :class="summary.saldo < 0 ? 'text-error' : 'text-primary'">{{ formatRupiah(summary.saldo) }}</p>
        </UCard>
      </div>

      <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
        <USelect v-model="filterTipe" :items="tipeFilterOpts" size="sm" class="sm:w-44" aria-label="Filter tipe transaksi" />
        <UInput v-model="searchQuery" placeholder="Cari kategori atau keterangan..." size="sm" class="sm:w-72" aria-label="Cari transaksi" />
        <p class="text-xs text-muted sm:ml-auto">{{ filteredItems.length }} transaksi</p>
      </div>

      <UCard>
        <p v-if="pending" class="py-8 text-center text-sm text-muted">Memuat data kas...</p>
        <ul v-else-if="pagedItems.length" class="divide-y divide-default">
          <li v-for="t in pagedItems" :key="t.id" class="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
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
          </li>
        </ul>
        <p v-else class="py-8 text-center text-sm text-muted">
          {{ items?.length ? 'Tidak ada transaksi yang cocok dengan filter atau pencarian.' : 'Belum ada transaksi kas yang dicatat.' }}
        </p>
      </UCard>

      <AdminPagination
        v-model:page="page"
        v-model:items-per-page="itemsPerPage"
        :total="total"
        :page-size-options="[10, 20, 50]"
      />
    </div>
  </UContainer>
</template>
