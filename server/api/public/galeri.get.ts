import { serverSupabaseClient } from '#supabase/server'
import {
  dateOnly,
  inDateRange,
  matchesText,
  paginate,
  splitFeatured
} from '../../utils/publicLists'

const PER_PAGE = 9
const FEATURED_LIMIT = 4

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const search = String(query.q || '').trim().toLowerCase()
  const from = dateOnly(query.from)
  const to = dateOnly(query.to)
  const page = Number(query.page) || 1
  const hasFilter = !!search || !!from || !!to

  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('albums')
    .select('id, nama, deskripsi, tanggal_kegiatan, cover_url, cover_thumb_url, is_featured, created_at, photos(count)')
    .order('tanggal_kegiatan', { ascending: false })
  if (error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat galeri' })

  const all = data || []
  const filtered = all.filter(album =>
    matchesText(search, [album.nama, album.deskripsi])
    && inDateRange(album.tanggal_kegiatan, from, to)
  )
  const { featured, rest } = splitFeatured(all, album => !!album.is_featured, FEATURED_LIMIT)

  return {
    ...paginate(hasFilter ? filtered : rest, page, PER_PAGE),
    featured: hasFilter ? [] : featured,
    totalAll: all.length
  }
})
