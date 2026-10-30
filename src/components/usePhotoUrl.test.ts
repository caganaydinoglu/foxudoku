import { describe, expect, it } from 'vitest'
import { initialOf } from './usePhotoUrl'

describe('initialOf', () => {
  it('görünen adın ilk harfini büyük harfe çevirir', () => {
    expect(initialOf('çağan')).toBe('Ç')
    expect(initialOf('Cagan Aydinoglu')).toBe('C')
    expect(initialOf('  boşluklu')).toBe('B')
  })

  it('boş / tanımsız adda U döner (kırık ikon yerine okunur bir harf)', () => {
    expect(initialOf(null)).toBe('U')
    expect(initialOf(undefined)).toBe('U')
    expect(initialOf('')).toBe('U')
    expect(initialOf('   ')).toBe('U')
  })
})
