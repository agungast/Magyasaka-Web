import { describe, expect, it } from 'vitest'
import { createRateLimiter } from '../rateLimit'

describe('createRateLimiter', () => {
  it('menolak request setelah batas dalam jendela waktu yang sama', () => {
    const limiter = createRateLimiter(2, 60_000)
    expect(limiter.check('ip-a', 1000)).toEqual({ ok: true, retryAfter: 0 })
    expect(limiter.check('ip-a', 1001)).toEqual({ ok: true, retryAfter: 0 })
    const blocked = limiter.check('ip-a', 1002)
    expect(blocked.ok).toBe(false)
    expect(blocked.retryAfter).toBe(60)
    expect(limiter.check('ip-b', 1003)).toEqual({ ok: true, retryAfter: 0 })
  })

  it('mengizinkan lagi setelah jendela waktu berakhir', () => {
    const limiter = createRateLimiter(1, 1000)
    expect(limiter.check('ip-a', 1000).ok).toBe(true)
    expect(limiter.check('ip-a', 1500).ok).toBe(false)
    expect(limiter.check('ip-a', 2000).ok).toBe(true)
  })
})
