import { describe, expect, it } from 'vitest'
import { isGoogleDriveUrl, isHttpUrl } from '../url'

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

describe('isGoogleDriveUrl', () => {
  it('menerima tautan Google Drive', () => {
    expect(isGoogleDriveUrl('https://drive.google.com/file/d/abc/view?usp=sharing')).toBe(true)
    expect(isGoogleDriveUrl('https://drive.google.com/drive/folders/abc')).toBe(true)
    expect(isGoogleDriveUrl('https://www.drive.google.com/open?id=abc')).toBe(true)
  })

  it('menolak layanan lain, tiruan domain, dan nilai kosong', () => {
    expect(isGoogleDriveUrl('https://youtu.be/demo')).toBe(false)
    expect(isGoogleDriveUrl('https://imgur.com/abc')).toBe(false)
    expect(isGoogleDriveUrl('https://drive.google.com.evil.com/file')).toBe(false)
    expect(isGoogleDriveUrl('http://drive.google.com/file/d/abc')).toBe(false)
    expect(isGoogleDriveUrl('javascript:alert(1)')).toBe(false)
    expect(isGoogleDriveUrl('')).toBe(false)
    expect(isGoogleDriveUrl(undefined)).toBe(false)
  })
})
