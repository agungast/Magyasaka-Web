import { serverSupabaseClient } from '#supabase/server'
import { fetchBoundedPage, pageOf, safeSearchPattern, type AssignmentStatus } from '../../utils/publicLists'

const PER_PAGE = 10
const STATUSES: AssignmentStatus[] = ['upcoming', 'past', 'nodate', 'all']
const COLUMNS = 'id, judul, deskripsi, mata_kuliah, tipe, deadline, tanggal_ujian, ruangan_ujian, is_completed, created_at'

export default defineCachedEventHandler(async (event) => {
  const query = getQuery(event)
  const rawStatus = String(query.status || 'upcoming')
  const status = (STATUSES.includes(rawStatus as AssignmentStatus) ? rawStatus : 'upcoming') as AssignmentStatus
  const tipe = String(query.tipe || 'semua').slice(0, 50)
  const search = safeSearchPattern(query.q)
  const page = pageOf(query.page)
  const nowIso = new Date().toISOString()

  const client = await serverSupabaseClient(event)
  // View assignments_public menyediakan effective_date (COALESCE deadline/tanggal ujian).
  const assignments = () => (client as any).from('assignments_public')

  const applyCommonFilters = (qb: any) => {
    if (tipe && tipe !== 'semua') qb = qb.eq('tipe', tipe)
    if (search) {
      qb = qb.or(`judul.ilike.${search},mata_kuliah.ilike.${search},deskripsi.ilike.${search},ruangan_ujian.ilike.${search}`)
    }
    return qb
  }
  const applyStatus = (qb: any) => {
    if (status === 'upcoming') return qb.not('effective_date', 'is', null).gt('effective_date', nowIso)
    if (status === 'past') return qb.not('effective_date', 'is', null).lte('effective_date', nowIso)
    if (status === 'nodate') return qb.is('effective_date', null)
    return qb
  }
  const buildPage = () => applyStatus(applyCommonFilters(assignments().select(COLUMNS, { count: 'exact' })))
    .order('deadline', { ascending: true })

  const countQuery = (filter?: (qb: any) => any) => {
    let qb = assignments().select('id', { count: 'exact', head: true })
    if (filter) qb = filter(qb)
    return qb
  }

  const [pageResult, upcomingRes, pastRes, nodateRes, allRes, examsRes] = await Promise.all([
    fetchBoundedPage((start, end) => buildPage().range(start, end), page, PER_PAGE),
    countQuery(qb => qb.not('effective_date', 'is', null).gt('effective_date', nowIso)),
    countQuery(qb => qb.not('effective_date', 'is', null).lte('effective_date', nowIso)),
    countQuery(qb => qb.is('effective_date', null)),
    countQuery(),
    assignments()
      .select(COLUMNS)
      .in('tipe', ['uts', 'uas'])
      .not('effective_date', 'is', null)
      .gt('effective_date', nowIso)
      .order('effective_date', { ascending: true })
      .limit(4)
  ])

  if (
    pageResult.error
    || upcomingRes.error
    || pastRes.error
    || nodateRes.error
    || allRes.error
    || examsRes.error
  ) {
    throw createError({ statusCode: 502, statusMessage: 'Gagal memuat tugas' })
  }

  return {
    items: pageResult.items,
    total: pageResult.total,
    page: pageResult.page,
    counts: {
      upcoming: upcomingRes.count ?? 0,
      past: pastRes.count ?? 0,
      nodate: nodateRes.count ?? 0,
      all: allRes.count ?? 0
    },
    upcomingExams: examsRes.data || [],
    totalAll: allRes.count ?? 0
  }
}, { maxAge: 60, swr: true })
