import { serverSupabaseClient } from '#supabase/server'
import {
  assignmentCounts,
  matchesAssignmentStatus,
  matchesText,
  paginate,
  upcomingExams,
  type AssignmentStatus
} from '../../utils/publicLists'

const PER_PAGE = 10
const STATUSES = ['upcoming', 'past', 'nodate', 'all']

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const status = (STATUSES.includes(String(query.status)) ? String(query.status) : 'upcoming') as AssignmentStatus
  const tipe = String(query.tipe || 'semua')
  const search = String(query.q || '').trim().toLowerCase()
  const page = Number(query.page) || 1

  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('assignments')
    .select('id, judul, deskripsi, mata_kuliah, tipe, deadline, tanggal_ujian, ruangan_ujian, is_completed, created_at')
    .order('deadline', { ascending: true })
  if (error) throw createError({ statusCode: 502, statusMessage: 'Gagal memuat tugas' })

  const all = data || []
  const filtered = all.filter(task =>
    matchesAssignmentStatus(task, status)
    && (tipe === 'semua' || task.tipe === tipe)
    && matchesText(search, [task.judul, task.mata_kuliah, task.deskripsi, task.ruangan_ujian])
  )

  return {
    ...paginate(filtered, page, PER_PAGE),
    counts: assignmentCounts(all),
    upcomingExams: upcomingExams(all),
    totalAll: all.length
  }
})
