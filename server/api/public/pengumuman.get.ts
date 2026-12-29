import { serverSupabaseClient } from '#supabase/server'
import { fetchBoundedPage, pageOf, safeSearchPattern } from '../../utils/publicLists'

const PER_PAGE = 10
const COLUMNS = 'id, judul, konten, kategori, is_pinned, penulis, created_at, updated_at'

export default defineCachedEventHandler(async (event) => {
  const query = getQuery(event)
  const search = safeSearchPattern(query.q)
  const kategori = String(query.kategori || 'semua').trim().toLowerCase().replace(/[%_\\]/g, '').slice(0, 50)
  const page = pageOf(query.page)

  const client = await serverSupabaseClient(event)
  const build = () => {
    let qb = client
      .from('announcements')
      .select(COLUMNS, { count: 'exact' })
    if (kategori && kategori !== 'semua') qb = qb.ilike('kategori', kategori)
    if (search) qb = qb.or(`judul.ilike.${search},konten.ilike.${search},penulis.ilike.${search}`)
    return qb.order('is_pinned', { ascending: false }).order('created_at', { ascending: false })
  }

  const [pageResult, totalRes] = await Promise.all([
    fetchBoundedPage((from, to) => build().range(from, to), page, PER_PAGE),
    client.from('announcements').select('id', { count: 'exact', head: true })
  ])
  if (pageResult.error || totalRes.error) {
    throw createError({ statusCode: 502, statusMessage: 'Gagal memuat pengumuman' })
  }

  return {
    items: pageResult.items,
    total: pageResult.total,
    page: pageResult.page,
    totalAll: totalRes.count ?? 0
  }
}, { maxAge: 60, swr: true })
