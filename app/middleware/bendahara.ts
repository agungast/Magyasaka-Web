// Halaman /admin/kas hanya untuk bendahara; pengurus lain dialihkan ke dashboard.
import { isBendaharaEmail } from '~/utils/pengurus'

export default defineNuxtRouteMiddleware(async () => {
  const user = useSupabaseUser()
  if (!user.value && import.meta.client) {
    const { data } = await useSupabaseClient().auth.getSession()
    if (data.session?.user) user.value = data.session.user
  }
  if (!user.value) return navigateTo('/login')
  if (!isBendaharaEmail(user.value.email)) return navigateTo('/admin')
})
