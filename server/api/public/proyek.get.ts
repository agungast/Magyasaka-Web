import { serverSupabaseClient } from '#supabase/server'
import { projectKategoris } from '../../../app/utils/project'
import {
  dateOnly,
  inDateRange,
  matchesText,
  paginate,
  projectCategories,
  splitFeatured
} from '../../utils/publicLists'

const PER_PAGE = 9
const FEATURED_LIMIT = 4

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const search = String(query.q || '').trim().toLowerCase()
  const kategori = String(query.kategori || 'semua')
  const from = dateOnly(query.from)
  const to = dateOnly(query.to)
  const page = Number(query.page) || 1
  const hasFilter = !!search || kategori !== 'semua' || !!from || !!to

  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('projects')
    .select('id, nama, deskripsi, detail, thumbnail_url, thumb_url, screenshots, repo_url, website_url, demo_url, teknologi, anggota, is_highlighted, kategori, tanggal_selesai, created_at, updated_at')
    .order('is_highlighted', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat proyek' })

  const all = data || []
  const filtered = all.filter(project =>
    (kategori === 'semua' || projectKategoris(project.kategori).includes(kategori))
    && matchesText(search, [
      project.nama,
      project.deskripsi,
      ...(Array.isArray(project.teknologi) ? project.teknologi : []),
      ...(Array.isArray(project.anggota) ? project.anggota : [])
    ])
    && inDateRange(project.tanggal_selesai, from, to)
  )
  const { featured, rest } = splitFeatured(all, project => !!project.is_highlighted, FEATURED_LIMIT)

  return {
    ...paginate(hasFilter ? filtered : rest, page, PER_PAGE),
    featured: hasFilter ? [] : featured,
    kategoris: projectCategories(all),
    totalAll: all.length
  }
})
