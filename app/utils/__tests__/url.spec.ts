import { describe, expect, it } from 'vitest'
import { isHttpUrl } from '../url'

describe('isHttpUrl', () => {
  it('menerima URL http dan https', () => {
    expect(isHttpUrl('https://github.com/magyasaka')).toBe(true)
    expect(isHttpUrl('http://localhost:3000/proyek')).toBe(true)
    expect(isHttpUrl('  https://example.com  ')).toBe(true)
  })

  it('menolak skema berbahaya dan nilai kosong', () => {
    expect(isHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false)
    expect(isHttpUrl('file:///C:/Windows')).toBe(false)
    expect(isHttpUrl('github.com/magyasaka')).toBe(false)
    expect(isHttpUrl('')).toBe(false)
    expect(isHttpUrl('   ')).toBe(false)
    expect(isHttpUrl(null)).toBe(false)
    expect(isHttpUrl(undefined)).toBe(false)
  })
})
