import { describe, expect, it } from 'vitest'
import { initialOf, isDefaultAvatar } from './usePhotoUrl'

describe('isDefaultAvatar', () => {
  it('Google genel silüetini tanır (kişisel fotoğraf değil)', () => {
    expect(isDefaultAvatar('https://lh3.googleusercontent.com/a/default-user=s96-c')).toBe(true)
    expect(isDefaultAvatar('https://lh3.googleusercontent.com/a/default-user')).toBe(true)
    expect(isDefaultAvatar('https://lh3.googleusercontent.com/a/AAcHTtdabc=s96-c')).toBe(false)
  })
})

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
