// Label tampilan kategori proyek. Nilai di database tetap "akademik".
const labels: Record<string, string> = {
  akademik: 'Akademik'
}

export function projectKategoriLabel(value?: string | null) {
  if (!value) return ''
  return labels[value] ?? labels[value.toLowerCase()] ?? value
}

// Data lama menyimpan kategori sebagai string; data baru sebagai array.
export function projectKategoris(value?: string | string[] | null): string[] {
  if (!value) return []
  return Array.isArray(value) ? value.filter(Boolean) : [value]
}
