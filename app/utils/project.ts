// Label tampilan kategori proyek. Nilai di database tetap "akademik".
const labels: Record<string, string> = {
  akademik: 'Akademik'
}

// Satu sumber untuk form admin dan form pengajuan publik.
export const projectKategoriOptions = [
  { label: 'Akademik', value: 'akademik' },
  { label: 'IoT', value: 'IoT' },
  { label: 'Mobile App', value: 'Mobile App' },
  { label: 'Web', value: 'Web' },
  { label: 'Security', value: 'Security' },
  { label: 'AI', value: 'AI' }
]

export function projectKategoriLabel(value?: string | null) {
  if (!value) return ''
  return labels[value] ?? labels[value.toLowerCase()] ?? value
}

// Data lama menyimpan kategori sebagai string; data baru sebagai array.
export function projectKategoris(value?: string | string[] | null): string[] {
  if (!value) return []
  return Array.isArray(value) ? value.filter(Boolean) : [value]
}
