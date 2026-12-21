import { describe, expect, it } from 'vitest'
import { formatRupiah, parseNominal, summarizeKas } from '../kas'

describe('summarizeKas', () => {
  it('menghitung total masuk, keluar, dan saldo', () => {
    expect(summarizeKas([
      { tipe: 'masuk', nominal: 500000 },
      { tipe: 'keluar', nominal: 125000 },
      { tipe: 'masuk', nominal: 100000 }
    ])).toEqual({ masuk: 600000, keluar: 125000, saldo: 475000 })
  })

  it('menangani kosong dan saldo negatif', () => {
    expect(summarizeKas(null)).toEqual({ masuk: 0, keluar: 0, saldo: 0 })
    expect(summarizeKas([{ tipe: 'keluar', nominal: 20000 }]).saldo).toBe(-20000)
  })
})

describe('formatRupiah', () => {
  it('memakai titik ribuan dan tanda minus', () => {
    expect(formatRupiah(0)).toBe('Rp 0')
    expect(formatRupiah(1250000)).toBe('Rp 1.250.000')
    expect(formatRupiah(-250000)).toBe('-Rp 250.000')
  })
})

describe('parseNominal', () => {
  it('menerima bilangan bulat positif', () => {
    expect(parseNominal('150000')).toBe(150000)
    expect(parseNominal(' 1 ')).toBe(1)
  })

  it('menolak nol, negatif, pecahan, huruf, dan terlalu besar', () => {
    expect(parseNominal('0')).toBeNull()
    expect(parseNominal('-5')).toBeNull()
    expect(parseNominal('12.5')).toBeNull()
    expect(parseNominal('1e6')).toBeNull()
    expect(parseNominal('abc')).toBeNull()
    expect(parseNominal('')).toBeNull()
    expect(parseNominal('1000000000001')).toBeNull()
  })
})
