import { describe, expect, it } from 'vitest'
import { largeThumbUrl, thumb800PathFor, thumbPathFor, thumbSrcSet } from '../image'

describe('image thumbnails', () => {
  it('adds no srcset when no thumbnail exists', () => {
    expect(thumbSrcSet(null)).toBeUndefined()
    expect(thumbSrcSet(undefined)).toBeUndefined()
  })

  it('derives thumbnail object names from originals', () => {
    expect(thumbPathFor('albums/1/foto.webp')).toBe('albums/1/foto-thumb.webp')
    expect(thumbPathFor('albums/1/foto.jpg?x=1')).toBe('albums/1/foto-thumb.webp')
    expect(thumb800PathFor('albums/1/foto.webp')).toBe('albums/1/foto-thumb-800.webp')
  })

  it('builds srcset 400/800 only when thumbnail exists', () => {
    expect(thumbSrcSet(null)).toBeUndefined()
    expect(thumbSrcSet('https://x/a-thumb.webp')).toBe('https://x/a-thumb.webp 400w, https://x/a-thumb-800.webp 800w')
    expect(largeThumbUrl('https://x/a-thumb.webp?v=1')).toBe('https://x/a-thumb-800.webp?v=1')
  })
})
