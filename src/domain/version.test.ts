import { describe, expect, it } from 'vitest'
import { formatVersion } from './version'

describe('formatVersion', () => {
  it('ilk sürüm 2.0.0', () => {
    expect(formatVersion(0)).toBe('2.0.0')
  })

  it('tek haneli basamaklarla artar', () => {
    expect(formatVersion(1)).toBe('2.0.1')
    expect(formatVersion(9)).toBe('2.0.9')
    expect(formatVersion(10)).toBe('2.1.0')
    expect(formatVersion(60)).toBe('2.6.0')
  })

  it('2.9.9 → 3.0.0 geçişi', () => {
    expect(formatVersion(99)).toBe('2.9.9')
    expect(formatVersion(100)).toBe('3.0.0')
  })

  it('9.9.9 dolunca dört haneye geçer', () => {
    expect(formatVersion(799)).toBe('9.9.9')
    expect(formatVersion(800)).toBe('1.0.0.0')
    expect(formatVersion(801)).toBe('1.0.0.1')
    expect(formatVersion(9799)).toBe('9.9.9.9')
  })

  it('9.9.9.9 dolunca son hane iki haneli olur', () => {
    expect(formatVersion(9800)).toBe('1.0.0.00')
    expect(formatVersion(9801)).toBe('1.0.0.01')
  })

  it('negatif ve geçersiz değerlerde 2.0.0', () => {
    expect(formatVersion(-5)).toBe('2.0.0')
    expect(formatVersion(Number.NaN)).toBe('2.0.0')
  })
})
