import { describe, expect, it } from 'vitest'
import {
  assignmentCounts,
  inDateRange,
  fetchBoundedPage,
  matchesText,
  pageOf,
  paginate,
  projectCategories,
  safeSearchPattern,
  splitFeatured,
  upcomingExams
} from '../publicLists'

describe('public list helpers', () => {
  it('memotong satu halaman dan meng-clamp nomor halaman', () => {
    const items = Array.from({ length: 25 }, (_, i) => i)
    expect(paginate(items, 1, 10)).toEqual({ items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], total: 25, page: 1 })
    expect(paginate(items, 3, 10)).toEqual({ items: [20, 21, 22, 23, 24], total: 25, page: 3 })
    expect(paginate(items, 99, 10).page).toBe(3)
    expect(paginate([], 2, 9)).toEqual({ items: [], total: 0, page: 1 })
  })

  it('mencari teks tanpa peduli huruf besar dan melewati nilai kosong', () => {
    expect(matchesText('web', ['Proyek Web', null, undefined])).toBe(true)
    expect(matchesText('iot', ['Proyek Web'])).toBe(false)
    expect(matchesText('', ['apa saja'])).toBe(true)
  })

  it('rentang tanggal inklusif dan menolak tanggal kosong', () => {
    expect(inDateRange('2025-12-12', '2025-12-01', '2025-12-31')).toBe(true)
    expect(inDateRange('2025-12-01', '2025-12-01', '2025-12-31')).toBe(true)
    expect(inDateRange('2026-01-01', '2025-12-01', '2025-12-31')).toBe(false)
    expect(inDateRange(null, '2025-12-01', '')).toBe(false)
    expect(inDateRange(null, '', '')).toBe(true)
  })

  it('menghitung status tugas dan pengingat ujian', () => {
    const items = [
      { tipe: 'uts', tanggal_ujian: '2999-01-01' },
      { tipe: 'tugas', deadline: '2999-02-01' },
      { tipe: 'tugas', deadline: '2000-01-01' },
      { tipe: 'tugas', deadline: null, tanggal_ujian: null }
    ]
    expect(assignmentCounts(items)).toEqual({ upcoming: 2, past: 1, nodate: 1, all: 4 })
    expect(upcomingExams(items).map(e => e.tipe)).toEqual(['uts'])
  })

  it('menggabungkan kategori proyek dan memisahkan sorotan', () => {
    const projects = [
      { id: '1', kategori: ['Web', 'IoT'], is_highlighted: true },
      { id: '2', kategori: 'web', is_highlighted: false },
      { id: '3', kategori: ['Akademik'], is_highlighted: true }
    ]
    const categories = projectCategories(projects)
    expect(categories).toEqual([...categories].sort((a, b) => a.localeCompare(b)))
    expect(categories).toHaveLength(4)
    expect(categories).toEqual(expect.arrayContaining(['Akademik', 'IoT', 'Web', 'web']))
    const { featured, rest } = splitFeatured(projects, p => p.is_highlighted, 1)
    expect(featured.map(p => p.id)).toEqual(['1'])
    expect(rest.map(p => p.id)).toEqual(['2', '3'])
  })

  it('membersihkan pola pencarian dan memparse nomor halaman', () => {
    expect(safeSearchPattern('  web, (test)  ')).toBe('%web test%')
    expect(safeSearchPattern('%_*')).toBe('')
    expect(pageOf('3')).toBe(3)
    expect(pageOf(0)).toBe(1)
    expect(pageOf('abc')).toBe(1)
  })

  it('mengambil satu halaman dari query count dan clamp halaman di luar batas', async () => {
    const rows = Array.from({ length: 12 }, (_, i) => i)
    const fetchPage = async (from: number, to: number) => ({
      data: rows.slice(from, to + 1),
      count: rows.length,
      error: null
    })
    const first = await fetchBoundedPage(fetchPage, 1, 5)
    expect(first.items).toEqual([0, 1, 2, 3, 4])
    expect(first.total).toBe(12)
    expect(first.page).toBe(1)

    const clamped = await fetchBoundedPage(fetchPage, 99, 5)
    expect(clamped.items).toEqual([10, 11])
    expect(clamped.page).toBe(3)
  })
})
