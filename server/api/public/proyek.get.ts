import { serverSupabaseClient } from '#supabase/server'
import {
  dateOnly,
  fetchBoundedPage,
  pageOf,
  projectCategories,
  safeSearchPattern
} from '../../utils/publicLists'

const PER_PAGE = 9
const FEATURED_LIMIT = 4
const COLUMNS = 'id, nama, deskripsi, detail, thumbnail_url, thumb_url, screenshots, repo_url, website_url, demo_url, teknologi, anggota, is_highlighted, kategori, tanggal_selesai, created_at, updated_at'

export default defineCachedEventHandler(async (event) => {
  const query = getQuery(event)
  const search = safeSearchPattern(query.q)
  const kategori = String(query.kategori || 'semua').trim().slice(0, 60)
  const from = dateOnly(query.from)
  const to = dateOnly(query.to)
  const page = pageOf(query.page)
  const hasFilter = !!search || (kategori && kategori !== 'semua') || !!from || !!to

  const client = await serverSupabaseClient(event)
  // View projects_public menyediakan kolom search_text untuk pencarian
  // nama/deskripsi/teknologi/anggota di database.
  const projects = () => (client as any).from('projects_public')
  const order = (qb: any) => qb
    .order('is_highlighted', { ascending: false })
    .order('created_at', { ascending: false })

  const buildFiltered = () => {
    let qb = projects().select(COLUMNS, { count: 'exact' })
    if (search) qb = qb.ilike('search_text', search)
    if (kategori && kategori !== 'semua') qb = qb.contains('kategori', [kategori])
    if (from) qb = qb.gte('tanggal_selesai', from)
    if (to) qb = qb.lte('tanggal_selesai', to)
    return order(qb)
  }

  const totalQuery = projects().select('id', { count: 'exact', head: true })
  // shortcut: kategoris membaca satu kolom saja; pindah ke RPC DISTINCT bila proyek membesar.
  const categoriesQuery = projects().select('kategori')

  if (hasFilter) {
    const [pageResult, totalRes, categoriesRes] = await Promise.all([
      fetchBoundedPage((start, end) => buildFiltered().range(start, end), page, PER_PAGE),
      totalQuery,
      categoriesQuery
    ])
    if (pageResult.error || totalRes.error || categoriesRes.error) {
      throw createError({ statusCode: 502, statusMessage: 'Gagal memuat proyek' })
    }
    return {
      items: pageResult.items,
      total: pageResult.total,
      page: pageResult.page,
      featured: [],
      kategoris: projectCategories(categoriesRes.data || []),
      totalAll: totalRes.count ?? 0
    }
  }

  const featuredRes = await projects()
    .select(COLUMNS)
    .eq('is_highlighted', true)
    .order('created_at', { ascending: false })
    .limit(FEATURED_LIMIT)
  if (featuredRes.error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat proyek' })

  const featured = featuredRes.data || []
  const featuredIds = featured.map((project: any) => project.id)
  const buildRest = () => {
    let qb = projects().select(COLUMNS, { count: 'exact' })
    if (featuredIds.length) qb = qb.not('id', 'in', `(${featuredIds.join(',')})`)
    return order(qb)
  }
  const [pageResult, totalRes, categoriesRes] = await Promise.all([
    fetchBoundedPage((start, end) => buildRest().range(start, end), page, PER_PAGE),
    totalQuery,
    categoriesQuery
  ])
  if (pageResult.error || totalRes.error || categoriesRes.error) {
    throw createError({ statusCode: 502, statusMessage: 'Gagal memuat proyek' })
  }

  return {
    items: pageResult.items,
    total: pageResult.total,
    page: pageResult.page,
    featured,
    kategoris: projectCategories(categoriesRes.data || []),
    totalAll: totalRes.count ?? 0
  }
}, { maxAge: 60, swr: true })
