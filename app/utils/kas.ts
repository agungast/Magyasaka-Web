export type KasTipe = 'masuk' | 'keluar'

export type KasTransactionLike = {
  tipe: KasTipe
  nominal: number
}

// Nominal selalu integer rupiah; format manual agar SSR dan browser identik.
export function formatRupiah(value: number): string {
  const n = Math.trunc(Number(value) || 0)
  const sign = n < 0 ? '-' : ''
  return `${sign}Rp ${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}

export function summarizeKas(items: KasTransactionLike[] | null | undefined) {
  let masuk = 0
  let keluar = 0
  for (const item of items || []) {
    const nominal = Number(item.nominal) || 0
    if (item.tipe === 'masuk') masuk += nominal
    else if (item.tipe === 'keluar') keluar += nominal
  }
  return { masuk, keluar, saldo: masuk - keluar }
}

// Input nominal pengguna: hanya digit, bilangan bulat > 0, dibatasi agar aman di BIGINT/JS.
export function parseNominal(value: string | number | null | undefined): number | null {
  const digits = String(value ?? '').trim()
  if (!/^\d+$/.test(digits)) return null
  const n = Number(digits)
  if (!Number.isSafeInteger(n) || n <= 0 || n > 1000000000000) return null
  return n
}
