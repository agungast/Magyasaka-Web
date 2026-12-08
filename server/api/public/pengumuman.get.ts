import { serverSupabaseClient } from '#supabase/server'
import { matchesText, paginate } from '../../utils/publicLists'

const PER_PAGE = 10

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const search = String(query.q || '').trim().toLowerCase()
  const kategori = String(query.kategori || 'semua')
  const page = Number(query.page) || 1

  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('announcements')
    .select('id, judul, konten, kategori, is_pinned, penulis, created_at, updated_at')
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat pengumuman' })

  const all = data || []
  const filtered = all.filter(announcement =>
    (kategori === 'semua' || (announcement.kategori || '').toLowerCase() === kategori)
    && matchesText(search, [announcement.judul, announcement.konten, announcement.penulis])
  )

  return {
    ...paginate(filtered, page, PER_PAGE),
    totalAll: all.length
  }
})
