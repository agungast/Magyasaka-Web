import { computed, ref, watch, type Ref } from 'vue'

// Paginasi tabel admin: 10 baris default, ukuran halaman bisa diganti.
export function usePagination<T>(items: Ref<T[] | null | undefined>, initialPerPage = 10) {
  const page = ref(1)
  const itemsPerPage = ref(initialPerPage)
  const total = computed(() => items.value?.length ?? 0)
  const pageCount = computed(() => Math.max(1, Math.ceil(total.value / itemsPerPage.value)))
  const pagedItems = computed(() => {
    const start = (page.value - 1) * itemsPerPage.value
    return (items.value || []).slice(start, start + itemsPerPage.value)
  })

  watch(itemsPerPage, () => { page.value = 1 })
  watch(pageCount, (count) => { if (page.value > count) page.value = count })

  return { page, itemsPerPage, total, pagedItems }
}
