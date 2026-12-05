export default defineAppConfig({
  ui: {
    colors: {
      primary: 'azure',
      neutral: 'ink'
    },
    badge: {
      variants: {
        // Nuxt UI's xs badge is 8px and sm is 10px: unreadable at label size.
        size: {
          xs: {
            base: 'text-[11px]/4 px-1.5 py-0.5 gap-1 rounded-sm'
          },
          sm: {
            base: 'text-[12px]/4 px-2 py-0.5 gap-1 rounded-sm'
          }
        }
      }
    },
    pagination: {
      slots: {
        // Di ponsel tombol pagination berukuran 40px; first/prev + halaman + next/last
        // bisa lebih lebar dari kartu album sehingga tombol ujung terpotong.
        list: 'flex flex-wrap items-center justify-center gap-1',
        // UButton tidak justify-center; tanpa ini isi tombol yang lebih lebar
        // dari kontennya (nomor/ikon) menempel ke kiri.
        item: 'justify-center',
        first: 'justify-center',
        prev: 'justify-center',
        next: 'justify-center',
        last: 'justify-center',
        ellipsis: 'pointer-events-none justify-center'
      }
    }
  }
})
