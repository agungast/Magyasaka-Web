// Pembatas laju sederhana per proses (per IP).
// shortcut: in-memory per instance; ganti ke Redis/penyimpanan bersama bila deploy multi-instance.
export function createRateLimiter(limit: number, windowMs: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>()

  return {
    check(key: string, now = Date.now()) {
      if (buckets.size > 5000) {
        for (const [k, v] of buckets) {
          if (v.resetAt <= now) buckets.delete(k)
        }
      }
      const entry = buckets.get(key)
      if (!entry || entry.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs })
        return { ok: true, retryAfter: 0 }
      }
      entry.count++
      if (entry.count > limit) {
        return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) }
      }
      return { ok: true, retryAfter: 0 }
    },
    clear() {
      buckets.clear()
    }
  }
}

export function enforceRateLimit(
  event: Parameters<typeof getRequestIP>[0],
  prefix: string,
  limiter: ReturnType<typeof createRateLimiter>
) {
  // Jangan percaya X-Forwarded-For dari klien; pakai IP koneksi/Nitro.
  const ip = getRequestIP(event, { xForwardedFor: false }) || event.node.req.socket.remoteAddress || 'unknown'
  const result = limiter.check(`${prefix}:${ip}`)
  if (!result.ok) {
    setResponseHeader(event, 'Retry-After', result.retryAfter)
    throw createError({
      statusCode: 429,
      statusMessage: 'Terlalu banyak permintaan. Coba lagi nanti.'
    })
  }
}
