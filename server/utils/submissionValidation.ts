import { isGoogleDriveUrl, isHttpUrl } from '../../app/utils/url'

type ValidationResult<T> = { ok: true; payload: T } | { ok: false; error: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const hasHoneypotFilled = (body: unknown) =>
  isRecord(body) && typeof body.website === 'string' && body.website.trim().length > 0

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const stringList = (value: unknown) =>
  Array.isArray(value)
    ? value.map(item => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
    : []

const isIsoDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)

export type ProjectSubmissionPayload = {
  nama: string
  kategori: string[]
  deskripsi: string
  detail: string | null
  teknologi: string[]
  anggota: string[]
  repo_url: string | null
  website_url: string | null
  demo_url: string | null
  media_urls: string[]
  tanggal_selesai: string | null
  pengaju_nama: string
}

export function validateProjectSubmission(body: unknown): ValidationResult<ProjectSubmissionPayload> {
  if (!isRecord(body)) return { ok: false, error: 'Data pengajuan tidak valid.' }

  const nama = text(body.nama)
  const kategori = stringList(body.kategori)
  const deskripsi = text(body.deskripsi)
  const detail = text(body.detail)
  const teknologi = stringList(body.teknologi)
  const anggota = stringList(body.anggota)
  const pengaju_nama = text(body.pengaju_nama)
  const tanggal_selesai = text(body.tanggal_selesai)

  if (nama.length < 3 || nama.length > 120) return { ok: false, error: 'Nama proyek harus 3-120 karakter.' }
  if (!kategori.length || kategori.length > 10 || kategori.some(v => v.length > 60)) {
    return { ok: false, error: 'Kategori proyek tidak valid.' }
  }
  if (deskripsi.length < 10 || deskripsi.length > 600) {
    return { ok: false, error: 'Deskripsi singkat harus 10-600 karakter.' }
  }
  if (detail.length > 5000) return { ok: false, error: 'Deskripsi lengkap maksimal 5000 karakter.' }
  if (!teknologi.length || teknologi.length > 30 || teknologi.some(v => v.length > 60)) {
    return { ok: false, error: 'Teknologi wajib diisi (maksimal 30, tiap item 60 karakter).' }
  }
  if (!anggota.length || anggota.length > 30 || anggota.some(v => v.length > 120)) {
    return { ok: false, error: 'Anggota tim wajib diisi (maksimal 30, tiap item 120 karakter).' }
  }
  if (pengaju_nama.length < 2 || pengaju_nama.length > 120) {
    return { ok: false, error: 'Nama pengaju harus 2-120 karakter.' }
  }
  if (tanggal_selesai && !isIsoDate(tanggal_selesai)) return { ok: false, error: 'Tanggal selesai tidak valid.' }

  const optionalUrl = (value: unknown, max = 500) => {
    const url = text(value)
    if (!url) return { ok: true as const, value: null }
    if (url.length > max || !isHttpUrl(url)) return { ok: false as const }
    return { ok: true as const, value: url }
  }

  const repo = optionalUrl(body.repo_url)
  const website = optionalUrl(body.website_url)
  const demo = optionalUrl(body.demo_url)
  if (!repo.ok || !website.ok || !demo.ok) {
    return { ok: false, error: 'Link harus berupa URL http/https yang valid.' }
  }

  const media_urls = stringList(body.media_urls)
  if (media_urls.length > 10) return { ok: false, error: 'Link media maksimal 10.' }
  if (media_urls.some(url => url.length > 1000 || !isHttpUrl(url))) {
    return { ok: false, error: 'Link media harus berupa URL http/https yang valid.' }
  }

  return {
    ok: true,
    payload: {
      nama,
      kategori,
      deskripsi,
      detail: detail || null,
      teknologi,
      anggota,
      repo_url: repo.value,
      website_url: website.value,
      demo_url: demo.value,
      media_urls,
      tanggal_selesai: tanggal_selesai || null,
      pengaju_nama
    }
  }
}

export type GaleriSubmissionPayload = {
  nama: string
  deskripsi: string | null
  tanggal_kegiatan: string | null
  existing_album_id: string | null
  media_method: 'drive' | 'whatsapp'
  media_urls: string[]
  pengaju_nama: string
}

export function validateGaleriSubmission(body: unknown): ValidationResult<GaleriSubmissionPayload> {
  if (!isRecord(body)) return { ok: false, error: 'Data pengajuan tidak valid.' }

  const nama = text(body.nama)
  const deskripsi = text(body.deskripsi)
  const tanggal_kegiatan = text(body.tanggal_kegiatan)
  const existing_album_id = text(body.existing_album_id)
  const media_method = text(body.media_method)
  const media_urls = stringList(body.media_urls)
  const pengaju_nama = text(body.pengaju_nama)

  if (nama.length < 3 || nama.length > 120) return { ok: false, error: 'Nama album harus 3-120 karakter.' }
  if (deskripsi.length > 600) return { ok: false, error: 'Deskripsi album maksimal 600 karakter.' }
  if (tanggal_kegiatan && !isIsoDate(tanggal_kegiatan)) return { ok: false, error: 'Tanggal kegiatan tidak valid.' }
  if (existing_album_id && !isUuid(existing_album_id)) return { ok: false, error: 'Album tujuan tidak valid.' }
  if (pengaju_nama.length < 2 || pengaju_nama.length > 120) {
    return { ok: false, error: 'Nama pengaju harus 2-120 karakter.' }
  }
  if (media_method !== 'drive' && media_method !== 'whatsapp') {
    return { ok: false, error: 'Cara kirim media tidak valid.' }
  }
  if (media_method === 'whatsapp') {
    if (media_urls.length) return { ok: false, error: 'Pengajuan WhatsApp tidak boleh berisi link media.' }
  } else {
    if (!media_urls.length || media_urls.length > 10) return { ok: false, error: 'Link media harus 1-10.' }
    if (media_urls.some(url => url.length > 1000 || !isGoogleDriveUrl(url))) {
      return { ok: false, error: 'Link media harus berupa link Google Drive.' }
    }
  }

  return {
    ok: true,
    payload: {
      nama,
      deskripsi: deskripsi || null,
      tanggal_kegiatan: tanggal_kegiatan || null,
      existing_album_id: existing_album_id || null,
      media_method,
      media_urls: media_method === 'whatsapp' ? [] : media_urls,
      pengaju_nama
    }
  }
}
