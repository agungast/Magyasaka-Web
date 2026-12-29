// Filter & pagination untuk endpoint daftar publik.
// Filter dan .range() dijalankan di Supabase; helper di sini hanya parsing
// halaman, pola pencarian yang aman, dan clamp halaman setelah count.
import { effectiveDate, isPastDue } from '../../app/utils/date'
import { projectKategoris } from '../../app/utils/project'

export type AssignmentStatus = 'upcoming' | 'past' | 'nodate' | 'all'

export function paginate<T>(items: T[], page: number, perPage: number) {
  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / perPage))
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount)
  const start = (current - 1) * perPage
  return { items: items.slice(start, start + perPage), total, page: current }
}

export const dateOnly = (value: unknown) => (value ? String(value).slice(0, 10) : '')

export function matchesText(query: string, values: unknown[]): boolean {
  if (!query) return true
  return values.some(value => String(value ?? '').toLowerCase().includes(query))
}

export function inDateRange(value: unknown, from: string, to: string): boolean {
  if (!from && !to) return true
  const date = dateOnly(value)
  if (!date) return false
  return (!from || date >= from) && (!to || date <= to)
}

export function matchesAssignmentStatus(task: any, status: AssignmentStatus): boolean {
  if (status === 'all') return true
  const hasDate = !!effectiveDate(task)
  if (status === 'upcoming') return hasDate && !isPastDue(task)
  if (status === 'past') return hasDate && isPastDue(task)
  return !hasDate
}

export function assignmentCounts(items: any[]) {
  return {
    upcoming: items.filter(task => matchesAssignmentStatus(task, 'upcoming')).length,
    past: items.filter(task => matchesAssignmentStatus(task, 'past')).length,
    nodate: items.filter(task => matchesAssignmentStatus(task, 'nodate')).length,
    all: items.length
  }
}

export function upcomingExams(items: any[], limit = 4) {
  return items
    .filter(task => ['uts', 'uas'].includes(task.tipe) && !!effectiveDate(task) && !isPastDue(task))
    .sort((a, b) => new Date(effectiveDate(a) || 0).getTime() - new Date(effectiveDate(b) || 0).getTime())
    .slice(0, limit)
}

export function projectCategories(items: any[]) {
  const names = Array.from(new Set(items.flatMap(project => projectKategoris(project.kategori)))) as string[]
  return names.sort((a, b) => a.localeCompare(b))
}

export function splitFeatured<T extends { id: string }>(items: T[], isFeatured: (item: T) => boolean, limit: number) {
  const featured = items.filter(isFeatured).slice(0, limit)
  const shown = new Set(featured.map(item => item.id))
  return { featured, rest: items.filter(item => !shown.has(item.id)) }
}

export function pageOf(value: unknown): number {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) && n > 0 ? n : 1
}

// Pola ILIKE untuk query PostgREST; buang karakter pemisah filter agar tidak bisa mengubah query.
export function safeSearchPattern(value: unknown): string {
  const q = String(value ?? '').trim().slice(0, 100).replace(/[\\%*_",()]/g, ' ').replace(/\s+/g, ' ').trim()
  return q ? `%${q}%` : ''
}

type PageResponse<T> = {
  data: T[] | null
  count?: number | null
  error: unknown
}

export async function fetchBoundedPage<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResponse<T>>,
  page: unknown,
  perPage: number
) {
  let current = pageOf(page)
  const first = await fetchPage((current - 1) * perPage, current * perPage - 1)
  if (first.error) return { items: [] as T[], total: 0, page: current, error: first.error }

  const total = first.count ?? 0
  const maxPage = Math.max(1, Math.ceil(total / perPage))
  if (current > maxPage) {
    current = maxPage
    const retry = await fetchPage((current - 1) * perPage, current * perPage - 1)
    if (retry.error) return { items: [] as T[], total, page: current, error: retry.error }
    return { items: retry.data ?? [], total, page: current, error: null }
  }
  return { items: first.data ?? [], total, page: current, error: null }
}
