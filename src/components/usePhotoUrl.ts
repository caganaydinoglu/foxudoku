import { useCallback, useEffect, useState } from 'react'

/**
 * Profil fotoğrafı yükleyici.
 *
 * İki sorun birden çözülür:
 *
 *  1. KURUMSAL AĞ: Google fotoğrafları lh3.googleusercontent.com'dan gelir ve
 *     okul/şirket ağları bunu engelleyebiliyor. Fotoğraf bir kez başarıyla
 *     yüklendiyse service worker önbelleğinden (vite.config.ts → runtimeCaching)
 *     sonraki oturumlarda ağ engelliyse bile gösterilir. (Alttaki data URL
 *     yedeği CORS izin veren ortamlarda ayrıca devreye girer.)
 *
 *  2. ESKİ ÖNBELLEK: Firebase oturumu cihazda saklanır; kullanıcı Google
 *     hesabına yeni fotoğraf eklediyse photoURL eski kalır. `refreshAuthProfile`
 *     sunucudan tazeler (bkz. store/firebase.ts).
 *
 * Yükleme başarısızsa ve önbellek yoksa baş harfe düşülür (kırık ikon olmaz).
 */

const URL_CACHE = new Map<string, boolean>()
/** uid -> data URL (kalıcı, engelli ağlarda da çalışır). */
const CACHE_PREFIX = 'foxudoku-photo-'

/** Testler için. */
export function resetPhotoCache(): void {
  URL_CACHE.clear()
}

/**
 * Google hesabında özel fotoğraf yoksa Google'ın **genel silüeti** döner.
 * O görsel yüklenir (kırık değildir) ama kişisel değildir; yerine baş harf
 * göstermek uygulamanın stiliyle daha uyumlu.
 */
export function isDefaultAvatar(url: string): boolean {
  return /(?:default-user|\/a\/default|\/default-?user)/i.test(url)
}

function readCached(uid: string | null): string | null {
  if (!uid) return null
  try {
    return localStorage.getItem(CACHE_PREFIX + uid)
  } catch {
    return null
  }
}

function writeCached(uid: string | null, dataUrl: string): void {
  if (!uid) return
  try {
    localStorage.setItem(CACHE_PREFIX + uid, dataUrl)
  } catch {
    /* kota dolabilir: önbellek olmadan da çalışır */
  }
}

/** Bir görseli data URL'e çevirir (CORS/taint nedeniyle başarısız olabilir). */
async function toDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: 'force-cache', referrerPolicy: 'no-referrer' })
    if (!res.ok) return null
    const blob = await res.blob()
    // Çok büyük görselleri saklamayalım (tipik avatar 5-20 KB).
    if (blob.size > 400_000) return null
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export interface PhotoState {
  /** Gösterilecek adres; yoksa null (baş harfe düşülür). */
  src: string | null
  /** `<img onError>` için: anında baş harfe düş. */
  markFailed: () => void
  /** Fotoğraf cihazda saklandı mı? (engelli ağda da görünür) */
  cached: boolean
}

export function usePhotoUrl(url: string | null | undefined, uid?: string | null): PhotoState {
  const cachedAtStart = readCached(uid ?? null)
  const [failed, setFailed] = useState<boolean>(() =>
    url ? URL_CACHE.get(url) === false || isDefaultAvatar(url) : false,
  )
  // İyimser çizim: elde saklı kopya varsa o, yoksa doğrudan URL gösterilir.
  // Yoklama başarısız olursa zaten `failed` devreye girer.
  const [resolved, setResolved] = useState<string | null>(() =>
    cachedAtStart ?? (url && !isDefaultAvatar(url) ? url : null),
  )
  // Ağ geri geldiğinde veya sayfa ön plana dönünce fotoğrafı yeniden dene
  // (okul gibi engelli ağlardan çıkınca sayfa yenilemeden de düzelir).
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const bump = () => setRetry((n) => n + 1)
    const onVisible = () => {
      if (document.visibilityState === 'visible') bump()
    }
    window.addEventListener('online', bump)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', bump)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    if (!url) {
      // photoURL yok: yine de önbellekte kayıtlı fotoğraf varsa onu göster.
      setResolved(cachedAtStart)
      setFailed(false)
      return
    }

    // Genel silüet: yoklama yapmaya gerek yok.
    if (isDefaultAvatar(url)) {
      setFailed(true)
      setResolved(cachedAtStart)
      return
    }

    let cancelled = false

    // 1) Cihazda saklı kopya varsa hemen göster (ağ beklenmez).
    if (cachedAtStart) {
      setResolved(cachedAtStart)
      setFailed(false)
    }

    // 2) Ağdan yokla; başarılıysa cihaza yaz.
    if (typeof Image === 'undefined') return
    const probe = new Image()
    probe.referrerPolicy = 'no-referrer'
    probe.onload = () => {
      URL_CACHE.set(url, true)
      if (cancelled) return
      setFailed(false)
      setResolved(url)
      // Kalıcı kopya: sonraki oturumlarda engelli ağda da çalışsın.
      if (uid) {
        void toDataUrl(url).then((data) => {
          if (data) {
            writeCached(uid, data)
          }
        })
      }
    }
    probe.onerror = () => {
      URL_CACHE.set(url, false)
      if (cancelled) return
      // Önbellek varsa onu koru; yoksa baş harfe düş.
      if (!cachedAtStart) setFailed(true)
    }
    probe.src = url

    return () => {
      cancelled = true
    }
    // cachedAtStart bilinçli olarak dışarıda: her çizimde yeniden yoklama yapmasın.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, uid, retry])

  const markFailed = useCallback(() => {
    if (!resolved) return
    if (url) URL_CACHE.set(url, false)
    // Elde saklı kopya varsa onu kullan, yoksa baş harfe düş.
    const fallback = readCached(uid ?? null)
    if (fallback && fallback !== resolved) {
      setResolved(fallback)
    } else {
      setFailed(true)
    }
  }, [resolved, url, uid])

  return {
    src: failed && !readCached(uid ?? null) ? null : resolved,
    markFailed,
    cached: !!readCached(uid ?? null),
  }
}

/** Görünen adın ilk harfi (fotoğraf yoksa gösterilir). */
export function initialOf(name: string | null | undefined): string {
  const first = (name ?? '').trim().charAt(0)
  return (first || 'U').toUpperCase()
}

/** Profil fotoğrafı önbelleğini temizler (hesaptan çıkışta). */
export function clearPhotoCache(uid: string | null | undefined): void {
  if (!uid) return
  try {
    localStorage.removeItem(CACHE_PREFIX + uid)
  } catch {
    /* yoksay */
  }
}
