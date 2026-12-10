import { describe, expect, it } from 'vitest'
import { clampCropOffset, cropImageSize, cropSource } from '../avatarCrop'

describe('avatar crop', () => {
  it('covers the square with the shorter image side', () => {
    const size = cropImageSize(600, 400)
    expect(size.width).toBeCloseTo(1.5)
    expect(size.height).toBeCloseTo(1)
  })

  it('never leaves a gap when panned', () => {
    expect(clampCropOffset(0.9, 1.5)).toBe(0.25)
    expect(clampCropOffset(-0.9, 1.5)).toBe(-0.25)
    expect(clampCropOffset(0.9, 1)).toBe(0)
  })

  it('centers the crop on a wide image', () => {
    expect(cropSource(600, 400, 1, 0, 0)).toEqual({ x: 100, y: 0, size: 400 })
  })

  it('zooms around the center and moves the source opposite to pan', () => {
    expect(cropSource(600, 400, 2, 0, 0)).toEqual({ x: 200, y: 100, size: 200 })
    expect(cropSource(600, 400, 1, 0.25, 0)).toEqual({ x: 0, y: 0, size: 400 })
  })
})
