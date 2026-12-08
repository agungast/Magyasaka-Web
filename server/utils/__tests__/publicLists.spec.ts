import { describe, expect, it } from 'vitest'
import {
  assignmentCounts,
  inDateRange,
  matchesText,
  paginate,
  projectCategories,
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
})
