import { serverSupabaseServiceRole } from '#supabase/server'
import { hasHoneypotFilled, validateProjectSubmission } from '../../utils/submissionValidation'

const MAX_BODY_BYTES = 20_000
const limiter = createRateLimiter(5, 10 * 60 * 1000)

export default defineEventHandler(async (event) => {
  const contentLength = Number(getHeader(event, 'content-length') || 0)
  if (contentLength > MAX_BODY_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Data pengajuan terlalu besar.' })
  }

  enforceRateLimit(event, 'project-submissions', limiter)

  const raw = await readRawBody(event, 'utf8')
  if (raw && new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Data pengajuan terlalu besar.' })
  }
  let body: unknown
  try {
    body = raw ? JSON.parse(raw) : {}
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Data pengajuan tidak valid.' })
  }
  if (hasHoneypotFilled(body)) return { ok: true }

  const validation = validateProjectSubmission(body)
  if (!validation.ok) throw createError({ statusCode: 400, statusMessage: validation.error })

  const client = serverSupabaseServiceRole(event)
  const { error } = await (client.from('project_submissions') as any).insert(validation.payload)
  if (error) {
    console.error('Gagal menyimpan pengajuan proyek:', error.message)
    throw createError({ statusCode: 500, statusMessage: 'Gagal menyimpan pengajuan. Coba lagi.' })
  }
  return { ok: true }
})
