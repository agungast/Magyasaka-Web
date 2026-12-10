// Matematika crop avatar 1:1. Offset memakai satuan kotak crop (1 = sisi kotak),
// bukan piksel, jadi ukuran modal tidak memengaruhi hasil.

export interface CropImageSize {
  width: number
  height: number
  scale: number
}

/** Ukuran gambar relatif terhadap kotak crop saat menutupi seluruh kotak. */
export function cropImageSize(width: number, height: number, zoom = 1): CropImageSize {
  const scale = Math.max(1 / width, 1 / height) * zoom
  return { width: width * scale, height: height * scale, scale }
}

/** Batas geser agar gambar tidak menyisakan ruang kosong di kotak crop. */
export function clampCropOffset(offset: number, renderedSize: number): number {
  const max = Math.max(0, (renderedSize - 1) / 2)
  return Math.min(max, Math.max(-max, offset))
}

/** Kotak sumber dalam piksel gambar yang terlihat di kotak crop. */
export function cropSource(width: number, height: number, zoom: number, offsetX: number, offsetY: number) {
  const { scale } = cropImageSize(width, height, zoom)
  const size = 1 / scale
  return {
    x: width / 2 - (0.5 + offsetX) * size,
    y: height / 2 - (0.5 + offsetY) * size,
    size
  }
}
