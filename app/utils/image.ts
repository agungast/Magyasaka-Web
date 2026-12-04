// Thumbnail helpers untuk gambar publik. Video tidak pernah diubah.
// Thumbnail 400/800 WebP dibuat saat upload (lihat useGalleryUpload.makeThumbnail);
// helper ini murni string sehingga aman dipakai di SSR dan mudah diuji.

/** Nama object thumbnail 400px yang dibuat saat upload (`.webp`). */
export function thumbPathFor(path: string): string {
  const clean = stripQueryHash(path)
  const dot = clean.lastIndexOf('.')
  const base = dot === -1 ? clean : clean.slice(0, dot)
  return `${base}-thumb.webp`
}

/** Nama object thumbnail 800px yang dibuat saat upload (`.webp`). */
export function thumb800PathFor(path: string): string {
  const clean = stripQueryHash(path)
  const dot = clean.lastIndexOf('.')
  const base = dot === -1 ? clean : clean.slice(0, dot)
  return `${base}-thumb-800.webp`
}

/** URL 800px dari URL thumbnail 400px yang kami generate. */
export function largeThumbUrl(thumb: string): string {
  return thumb.replace(/-thumb\.webp(?=$|[?#])/i, '-thumb-800.webp')
}

/** srcset 400/800. Hanya untuk thumbnail milik pipeline kita; undefined jika tidak ada. */
export function thumbSrcSet(thumb: string | null | undefined): string | undefined {
  if (!thumb) return undefined
  return `${thumb} 400w, ${largeThumbUrl(thumb)} 800w`
}

function stripQueryHash(url: string): string {
  return url.split('?')[0]!.split('#')[0]!
}
