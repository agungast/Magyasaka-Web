import { describe, expect, it } from 'vitest'
import { isBendaharaEmail, isPengurusEmail } from '../pengurus'

describe('isBendaharaEmail', () => {
  it('menerima akun bendahara tanpa peduli huruf besar/spasi', () => {
    expect(isBendaharaEmail('bendahara1@magyasaka.co.id')).toBe(true)
    expect(isBendaharaEmail('  BENDAHARA2@magyasaka.co.id ')).toBe(true)
  })

  it('menolak pengurus non-bendahara dan nilai kosong', () => {
    expect(isBendaharaEmail('ketua@magyasaka.co.id')).toBe(false)
    expect(isBendaharaEmail('admin1@magyasaka.co.id')).toBe(false)
    expect(isBendaharaEmail('')).toBe(false)
    expect(isBendaharaEmail(null)).toBe(false)
    expect(isBendaharaEmail(undefined)).toBe(false)
  })
})

describe('isPengurusEmail', () => {
  it('mencakup bendahara dan menolak akun asing', () => {
    expect(isPengurusEmail('bendahara1@magyasaka.co.id')).toBe(true)
    expect(isPengurusEmail('orang@luar.com')).toBe(false)
    expect(isPengurusEmail(null)).toBe(false)
  })
})
