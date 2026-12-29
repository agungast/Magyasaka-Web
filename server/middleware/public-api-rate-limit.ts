import { createRateLimiter, enforceRateLimit } from '../utils/rateLimit'

// Batasi request GET ke endpoint daftar publik per IP.
const limiter = createRateLimiter(120, 60 * 1000)

export default defineEventHandler((event) => {
  if (getMethod(event) !== 'GET') return
  if (!getRequestURL(event).pathname.startsWith('/api/public/')) return
  enforceRateLimit(event, 'public-api', limiter)
})
