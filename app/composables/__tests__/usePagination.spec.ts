import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import { usePagination } from '../usePagination'

describe('usePagination', () => {
  it('memotong data 10 per halaman', () => {
    const items = ref(Array.from({ length: 25 }, (_, i) => i))
    const { page, itemsPerPage, total, pagedItems } = usePagination(items)

    expect(total.value).toBe(25)
    expect(itemsPerPage.value).toBe(10)
    expect(pagedItems.value).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])

    page.value = 3
    expect(pagedItems.value).toEqual([20, 21, 22, 23, 24])
  })

  it('reset ke halaman 1 saat ukuran halaman berubah dan clamp saat data menyusut', async () => {
    const items = ref(Array.from({ length: 25 }, (_, i) => i))
    const { page, itemsPerPage, pagedItems } = usePagination(items)

    page.value = 3
    itemsPerPage.value = 20
    await nextTick()
    expect(page.value).toBe(1)

    page.value = 2
    items.value = items.value.slice(0, 5)
    await nextTick()
    expect(page.value).toBe(1)
    expect(pagedItems.value).toEqual([0, 1, 2, 3, 4])
  })
})
