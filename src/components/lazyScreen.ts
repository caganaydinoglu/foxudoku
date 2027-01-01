// Tembel yüklenen ekranlar: boşta önden yüklenir + eski parça hatasında toparlanır.
//
// Neden React.lazy değil? İki sorun vardı:
//  1) Sayfa geçişleri: parça zaten bellege alınmış olsa bile ilk açılışta
//     React.lazy + Suspense ekranı ~300 ms gecikmeyle gösteriyordu (önce
//     "yükleniyor" çarkı, sonra ekran). Burada parça önceden indirildiyse
//     bileşen SENKRON çizilir; gecikme yoktur.
//  2) Yeni sürüm yayınlandıktan sonra eski sekmede bir kod parçası istenirse
//     sunucuda artık bulunmayabilir (dosya adları hash'lidir). Bu durumda
//     sayfa bir kez otomatik tazelenir; olmazsa hata ErrorBoundary'ye gider.
import { createElement, type ComponentType, type ReactElement } from 'react'

const RELOAD_KEY = 'foxudoku-chunk-reload-at'
const RELOAD_WINDOW_MS = 15_000

/** Eski parça hatasında sayfayı en fazla 15 saniyede bir kez tazeler. */
export function reloadForStaleChunk(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < RELOAD_WINDOW_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
    window.location.reload()
    return true
  } catch {
    return false
  }
}

export interface LazyScreen<P> {
  (props: P): ReactElement
  /** Parçayı arka planda (boşta) yükler; hata olsa da sessizdir. */
  preload: () => void
}

export function lazyScreen<P>(loader: () => Promise<ComponentType<P>>): LazyScreen<P> {
  let Comp: ComponentType<P> | null = null
  let pending: Promise<void> | null = null

  const start = (): Promise<void> => {
    if (pending) return pending
    pending = loader()
      .then((m) => {
        Comp = m
      })
      .catch((err: unknown) => {
        pending = null
        if (reloadForStaleChunk()) {
          // Sayfa yenilenene kadar askıda kal (hata ekranı bir an görünmesin).
          return new Promise<void>(() => {})
        }
        throw err
      })
    return pending
  }

  const Lazy = (props: P): ReactElement => {
    if (Comp) {
      // createElement'in aşırı yüklemeleri generic props'u kabul etmiyor; tip zaten çağrı yerinde denetlendi.
      const AnyComp = Comp as unknown as ComponentType<Record<string, unknown>>
      return createElement(AnyComp, props as unknown as Record<string, unknown>)
    }
    // Henüz yüklenmedi: Suspense'in yakalaması için sözü fırlat.
    throw start()
  }
  Lazy.preload = () => {
    void start().catch(() => undefined)
  }
  return Lazy as LazyScreen<P>
}
