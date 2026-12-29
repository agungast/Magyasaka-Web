import { serverSupabaseClient } from '#supabase/server'
import { dateOnly, fetchBoundedPage, pageOf, safeSearchPattern } from '../../utils/publicLists'

const PER_PAGE = 9
const FEATURED_LIMIT = 4
const COLUMNS = 'id, nama, deskripsi, tanggal_kegiatan, cover_url, cover_thumb_url, is_featured, created_at, photos(count)'

export default defineCachedEventHandler(async (event) => {
  const query = getQuery(event)
  const search = safeSearchPattern(query.q)
  const from = dateOnly(query.from)
  const to = dateOnly(query.to)
  const page = pageOf(query.page)
  const hasFilter = !!search || !!from || !!to

  const client = await serverSupabaseClient(event)
  const buildFiltered = () => {
    let qb = client.from('albums').select(COLUMNS, { count: 'exact' })
    if (search) qb = qb.or(`nama.ilike.${search},deskripsi.ilike.${search}`)
    if (from) qb = qb.gte('tanggal_kegiatan', from)
    if (to) qb = qb.lte('tanggal_kegiatan', to)
    return qb.order('tanggal_kegiatan', { ascending: false })
  }

  const totalRes = await client.from('albums').select('id', { count: 'exact', head: true })
  if (totalRes.error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat galeri' })

  if (hasFilter) {
    const pageResult = await fetchBoundedPage((start, end) => buildFiltered().range(start, end), page, PER_PAGE)
    if (pageResult.error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat galeri' })
    return {
      items: pageResult.items,
      total: pageResult.total,
      page: pageResult.page,
      featured: [],
      totalAll: totalRes.count ?? 0
    }
  }

  const featuredRes = await client
    .from('albums')
    .select(COLUMNS)
    .eq('is_featured', true)
    .order('tanggal_kegiatan', { ascending: false })
    .limit(FEATURED_LIMIT)
  if (featuredRes.error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat galeri' })

  const featured = featuredRes.data || []
  const featuredIds = featured.map((album: any) => album.id)
  const buildRest = () => {
    let qb = client.from('albums').select(COLUMNS, { count: 'exact' })
    if (featuredIds.length) qb = qb.not('id', 'in', `(${featuredIds.join(',')})`)
    return qb.order('tanggal_kegiatan', { ascending: false })
  }
  const pageResult = await fetchBoundedPage((start, end) => buildRest().range(start, end), page, PER_PAGE)
  if (pageResult.error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat galeri' })

  return {
    items: pageResult.items,
    total: pageResult.total,
    page: pageResult.page,
    featured,
    totalAll: totalRes.count ?? 0
  }
}, { maxAge: 60, swr: true })
