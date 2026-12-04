// Maintenance mode: semua halaman menampilkan layar pemeliharaan (HTTP 503).
// Aktif lewat env NUXT_PUBLIC_MAINTENANCE=true, lalu redeploy di Vercel.
export default defineNuxtRouteMiddleware(() => {
  const enabled = String(useRuntimeConfig().public.maintenance) === 'true'
  if (enabled) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Website sedang dalam pemeliharaan'
    })
  }
})
