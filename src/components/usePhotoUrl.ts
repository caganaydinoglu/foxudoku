import { useCallback, useEffect, useState } from 'react'

/**
 * Google profil fotoğrafı Google'ın CDN'inden (lh3.googleusercontent.com) gelir.
 * Kurumsal/okul ağları bu CDN'i engelleyebiliyor; o zaman tarayıcı kırık görsel
 * ikonu gösteriyordu.
 *
 * Davranış:
 *  - İlk çizim **iyimserdir**: fotoğraf varsa doğrudan gösterilir (yavaş ağda
 *    gereksiz "baş harf → fotoğraf" sıçraması olmasın).
 *  - Arka planda sessizce yoklanır; yüklenemezse oturum boyunca baş harfe düşülür.
 *  - Sonuç modül düzeyinde önbelleklenir: aynı URL için tekrar denenmez.
 *
 * Arka plan yoklaması, arka plan görseli (`background-image`) kullanan yerler
 * için de gereklidir; orada `onError` yakalanamaz. Bu yüzden kanca bir
 * `markFailed` geri çağrısı da döner — `<img>` kullanan yerler anında düşsün.
 */
const cache = new Map<string, boolean>()

/**
 * Google hesabında profil fotoğrafı yoksa Firebase, Google'ın **genel silüet**
 * görselini döndürür. O görsel yüklenir (kırık değildir) ama kişisel değildir;
 * uygulamanın kendi stilinde baş harf göstermek daha iyi durur.
 */
export function isDefaultAvatar(url: string): boolean {
  return /(?:\/a\/default|default-user|\/default-?user)/i.test(url)
}

/** Testler için: önbelleği temizler. */
export function resetPhotoCache(): void {
  cache.clear()
}

export interface PhotoState {
  /** Gösterilecek URL; yüklenemediği biliniyorsa null. */
  src: string | null
  /** `<img onError>` için: anında baş harfe düş. */
  markFailed: () => void
}

export function usePhotoUrl(url: string | null | undefined): PhotoState {
  const [failed, setFailed] = useState<boolean>(() =>
    url ? cache.get(url) === false || isDefaultAvatar(url) : false,
  )

  useEffect(() => {
    if (!url) {
      setFailed(false)
      return
    }
    // Genel silüet: yoklama yapmaya gerek yok, doğrudan baş harfe düş.
    if (isDefaultAvatar(url)) {
      setFailed(true)
      return
    }
    const cached = cache.get(url)
    if (cached !== undefined) {
      setFailed(cached === false)
      return
    }
    // İyimser çizim: yoklama bitene kadar fotoğraf gösterilmeye devam eder.
    setFailed(false)
    if (typeof Image === 'undefined') return
    let cancelled = false
    const probe = new Image()
    // Yönlendirici bilgisi göndermeyelim: bazı ağlar Referer başlığını da kesiyor.
    probe.referrerPolicy = 'no-referrer'
    probe.onload = () => {
      cache.set(url, true)
    }
    probe.onerror = () => {
      cache.set(url, false)
      if (!cancelled) setFailed(true)
    }
    probe.src = url
    return () => {
      cancelled = true
    }
  }, [url])

  const markFailed = useCallback(() => {
    if (!url) return
    cache.set(url, false)
    setFailed(true)
  }, [url])

  return { src: url && !failed ? url : null, markFailed }
}

/** Görünen adın ilk harfi (fotoğraf yoksa gösterilir). */
export function initialOf(name: string | null | undefined): string {
  const first = (name ?? '').trim().charAt(0)
  return (first || 'U').toUpperCase()
}
