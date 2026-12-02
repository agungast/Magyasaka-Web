import { describe, expect, it } from 'vitest'
import {
  isHeicFile,
  isVideoFile,
  isVideoUrl,
  jpegFilename,
  mediaFilename,
  safeFilename,
  videoExt,
  zipPhotos
} from '../useGalleryUpload'

function file(name: string, type = ''): File {
  return new File([''], name, { type })
}

describe('deteksi media', () => {
  it('isHeicFile: lewat MIME atau ekstensi (case-insensitive)', () => {
    expect(isHeicFile(file('IMG_0001.HEIC'))).toBe(true)
    expect(isHeicFile(file('foto.heif'))).toBe(true)
    expect(isHeicFile(file('x', 'image/heic'))).toBe(true)
    expect(isHeicFile(file('foto.jpg', 'image/jpeg'))).toBe(false)
  })

  it('isVideoFile: ekstensi walau MIME kosong', () => {
    expect(isVideoFile(file('clip.MP4'))).toBe(true)
    expect(isVideoFile(file('x', 'video/webm'))).toBe(true)
    expect(isVideoFile(file('foto.png', 'image/png'))).toBe(false)
  })

  it('isVideoUrl: ekstensi di path, bukan query string', () => {
    expect(isVideoUrl('https://x/storage/a.mp4')).toBe(true)
    expect(isVideoUrl('https://x/storage/a.MOV?token=1')).toBe(true)
    expect(isVideoUrl('https://x/storage/a.mp4#t=1')).toBe(true)
    expect(isVideoUrl('https://x/storage/a.webp')).toBe(false)
    expect(isVideoUrl('https://x/storage/a.mp4.jpg')).toBe(false)
  })

  it('videoExt: ekstensi dikenal, fallback MIME, fallback mp4', () => {
    expect(videoExt(file('clip.MOV'))).toBe('mov')
    expect(videoExt(file('clip', 'video/webm'))).toBe('webm')
    expect(videoExt(file('clip.mkv'))).toBe('mp4')
  })
})

describe('mediaFilename', () => {
  it('memakai ekstensi asli dan membersihkan nama dasar', () => {
    expect(mediaFilename('https://x/storage/a.WEBP?token=1', 'Album/Ulang 2024-1'))
      .toBe('Album-Ulang 2024-1.webp')
  })

  it('fallback ke jpg tanpa ekstensi', () => {
    expect(mediaFilename('https://x/storage/file', 'album')).toBe('album.jpg')
  })
})

describe('jpegFilename', () => {
  it('selalu berakhiran .jpg dan membersihkan nama dasar', () => {
    expect(jpegFilename('Album/Ulang 2024-1')).toBe('Album-Ulang 2024-1.jpg')
    expect(jpegFilename('   ')).toBe('media.jpg')
  })
})

describe('safeFilename', () => {
  it('mengganti karakter terlarang dan memakai fallback', () => {
    expect(safeFilename('a:b*c?"d|e')).toBe('a-b-c-d-e')
    expect(safeFilename('')).toBe('media')
  })
})

describe('zipPhotos', () => {
  it('membuat arsip ZIP berisi blob yang diberikan', async () => {
    const zip = await zipPhotos([
      { name: '01-foto.jpg', blob: new Blob([new Uint8Array([1, 2, 3])]) },
      { name: '02-foto.jpg', blob: new Blob([new Uint8Array([4, 5])]) }
    ])
    const bytes = new Uint8Array(await zip.arrayBuffer())
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    expect(zip.size).toBeGreaterThan(5)
  })
})
