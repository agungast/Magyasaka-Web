// Hanya izinkan tautan web biasa; cegah javascript:, data:, file:, dsb.
export function isHttpUrl(value?: string | null): boolean {
  const trimmed = value?.trim()
  if (!trimmed) return false
  try {
    const url = new URL(trimmed)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}
