// https://nuxt.com/docs/api/configuration/nuxt-config
/// <reference types="nuxt" />

// CSP Report-Only dulu: Nuxt menyuntikkan inline script tema dan inline style.
// Ketatkan setelah laporan pelanggaran bersih.
const connectSrc = "'self' https://unpkg.com https://*.supabase.co wss://*.supabase.co"
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  `connect-src ${connectSrc}`,
  "manifest-src 'self'"
].join('; ')

export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui',
    '@nuxtjs/supabase',
    '@vueuse/nuxt'
  ],

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  fonts: {
    families: [
      { name: 'Outfit', provider: 'google', weights: [400, 500, 600, 700, 800] },
      { name: 'Schibsted Grotesk', provider: 'google', weights: [400, 500, 600, 700] },
      { name: 'Geist Mono', provider: 'google', weights: [400] }
    ]
  },

  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'X-Frame-Options': 'DENY',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        // HSTS hanya berlaku di HTTPS; browser mengabaikannya di dev HTTP.
        'Strict-Transport-Security': 'max-age=31536000',
        'Content-Security-Policy-Report-Only': csp
      }
    },
    // SWR singkat halaman publik; admin/login sengaja tidak dicache.
    '/': { swr: 60 },
    '/jadwal': { swr: 60 },
    '/tugas': { swr: 60 },
    '/anggota': { swr: 60 },
    '/anggota/pengurus': { swr: 60 },
    '/galeri': { swr: 60 },
    '/galeri/**': { swr: 60 },
    '/galeri/ajukan': { swr: false },
    '/proyek': { swr: 60 },
    '/proyek/**': { swr: 60 },
    // Form pengajuan harus selalu segar, jangan disajikan dari cache SWR.
    '/proyek/ajukan': { swr: false },
    '/pengumuman': { swr: 60 },
    // Fitur kas disembunyikan sementara dari publik maupun panel bendahara.
    '/kas': { redirect: '/' },
    '/admin/kas': { redirect: '/admin' }
  },

  runtimeConfig: {
    public: {
      // Aktifkan lewat env NUXT_PUBLIC_MAINTENANCE=true.
      maintenance: false
    }
  },

  supabase: {
    redirect: false,
    clientOptions: {
      auth: {
        persistSession: true,
        detectSessionInUrl: true
      }
    },
    types: '~/types/database.ts'
  },

  app: {
    head: {
      title: 'Portal Magyasaka',
      meta: [
        { name: 'description', content: 'Portal & Dashboard resmi Magyasaka 2023' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ],
      link: [
        { rel: 'icon', type: 'image/png', sizes: '64x64', href: '/favicon-64.png' },
        { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }
      ],
      htmlAttrs: {
        lang: 'id'
      }
    }
  },

  vite: {
    optimizeDeps: {
      // Jangan pre-bundle: worker internal @ffmpeg/ffmpeg di-resolve Vite saat runtime.
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util']
    }
  },

  experimental: {
    typescriptPlugin: true
  },

  compatibilityDate: '2026-06-30',

  eslint: {
    config: {
      // Formatting is handled by the editor/formatter; lint stays on real problems.
      stylistic: false
    }
  },

  hooks: {
    'app:templates'(app) {
      const uiCss = app.templates.find((t: any) => t.filename === 'ui.css')
      if (uiCss && uiCss.getContents) {
        const orig = uiCss.getContents
        uiCss.getContents = async (data: any) => {
          const res = await orig(data)
          return typeof res === 'string'
            ? res.replace(/@source\s+"[A-Za-z]:\/[^"]*\/app\/\*\*\/\*";/g, '@source "../app/**/*";')
            : res
        }
      }
    }
  }
})