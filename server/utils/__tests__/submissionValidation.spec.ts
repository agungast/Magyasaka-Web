import { describe, expect, it } from 'vitest'
import {
  hasHoneypotFilled,
  validateGaleriSubmission,
  validateProjectSubmission
} from '../submissionValidation'

const validProject = {
  nama: 'Sistem Monitoring',
  kategori: ['IoT'],
  deskripsi: 'Proyek monitoring kebun pintar',
  detail: 'Detail proyek',
  teknologi: ['Vue', 'Supabase'],
  anggota: ['Ani', 'Budi'],
  repo_url: 'https://github.com/contoh/proyek',
  website_url: '',
  demo_url: 'https://contoh.com',
  media_urls: ['https://drive.google.com/file/d/abc/view'],
  tanggal_selesai: '2026-12-01',
  pengaju_nama: 'Ani',
  website: ''
}

describe('validateProjectSubmission', () => {
  it('menerima data valid dan mengosongkan field opsional', () => {
    const result = validateProjectSubmission(validProject)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.payload.website_url).toBeNull()
    expect(result.payload.media_urls).toHaveLength(1)
  })

  it('menolak URL berbahaya dan field wajib yang kosong', () => {
    expect(validateProjectSubmission({ ...validProject, repo_url: 'javascript:alert(1)' }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, media_urls: ['data:text/html,x'] }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, nama: 'ab' }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, deskripsi: 'pendek' }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, tanggal_selesai: 'bukan-tanggal' }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, tanggal_selesai: '2026-02-31' }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, media_urls: Array(11).fill('https://contoh.com') }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, teknologi: ['x'.repeat(61)] }).ok).toBe(false)
    expect(validateProjectSubmission({ ...validProject, anggota: ['x'.repeat(121)] }).ok).toBe(false)
  })

  it('mendeteksi honeypot yang terisi', () => {
    expect(hasHoneypotFilled({ website: 'spam' })).toBe(true)
    expect(hasHoneypotFilled({ website: '   ' })).toBe(false)
    expect(hasHoneypotFilled(null)).toBe(false)
  })
})

describe('validateGaleriSubmission', () => {
  const validGaleri = {
    nama: 'Makrab Magyasaka',
    deskripsi: 'Kegiatan malam keakraban',
    tanggal_kegiatan: '2026-12-01',
    existing_album_id: null,
    media_method: 'drive',
    media_urls: ['https://drive.google.com/drive/folders/abc'],
    pengaju_nama: 'Ani',
    website: ''
  }

  it('menerima pengajuan Drive valid', () => {
    expect(validateGaleriSubmission(validGaleri).ok).toBe(true)
  })

  it('menolak media non-Drive, album id asal, dan whatsapp dengan link', () => {
    expect(validateGaleriSubmission({ ...validGaleri, media_urls: ['https://youtu.be/abc'] }).ok).toBe(false)
    expect(validateGaleriSubmission({ ...validGaleri, existing_album_id: 'bukan-uuid' }).ok).toBe(false)
    expect(validateGaleriSubmission({
      ...validGaleri,
      media_method: 'whatsapp',
      media_urls: ['https://drive.google.com/drive/folders/abc']
    }).ok).toBe(false)
    expect(validateGaleriSubmission({ ...validGaleri, media_method: 'whatsapp', media_urls: [] }).ok).toBe(true)
  })
})
