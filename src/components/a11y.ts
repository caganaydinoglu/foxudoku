// Diyaloglar için erişilebilirlik: odak tuzağı (Tab döngüsü) + açılışta ilk odağa taşıma.
// Tüm `.overlay` diyaloglarını (oyun sonu, günlük ödül, güçlendirici paneli, silme onayı…)
// tek bir küresel dinleyiciyle kapsar; bileşenlere ref eklemek gerekmez.
import { useEffect, useRef } from 'react'

function focusables(root: Element): HTMLElement[] {
  const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  return [...root.querySelectorAll<HTMLElement>(sel)].filter((el) => el.offsetParent !== null || el === document.activeElement)
}

function topOverlay(): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>('.overlay')].filter((o) => o.getClientRects().length > 0)
  return all.length ? all[all.length - 1]! : null
}

export function useDialogA11y(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const overlay = topOverlay()
      if (!overlay) return
      const f = focusables(overlay)
      if (!f.length) return
      e.preventDefault()
      const i = f.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey) {
        ;(i <= 0 ? f[f.length - 1]! : f[i - 1]!).focus()
      } else {
        ;(i === -1 || i === f.length - 1 ? f[0]! : f[i + 1]!).focus()
      }
    }
    document.addEventListener('keydown', onKey, true)

    let lastFocused = new WeakSet<Element>()
    const observer = new MutationObserver((records) => {
      // Sayaç tikleri metin düğümü değiştirir; her metin değişiminde .overlay taraması
      // yapıp zorunlu yerleşim (getClientRects) hesaplamak boşunaydı. Yalnızca
      // gerçekten bir öge eklenip silindiğinde diyalog arayalım.
      let elementChanged = false
      for (const rec of records) {
        for (const n of rec.addedNodes) if (n.nodeType === 1) { elementChanged = true; break }
        if (!elementChanged) for (const n of rec.removedNodes) if (n.nodeType === 1) { elementChanged = true; break }
        if (elementChanged) break
      }
      if (!elementChanged) return
      const overlay = topOverlay()
      if (!overlay || lastFocused.has(overlay)) return
      lastFocused.add(overlay)
      const f = focusables(overlay)
      if (!overlay.contains(document.activeElement)) {
        const target = f[0] ?? overlay
        if (target === overlay && !overlay.hasAttribute('tabindex')) overlay.setAttribute('tabindex', '-1')
        target.focus({ preventScroll: true })
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      document.removeEventListener('keydown', onKey, true)
      observer.disconnect()
    }
  }, [])
}


// ── Escape: açık diyalogları kapatma ────────────────────────────────────────
// Her diyalog kendi kapatma işini (onClose) bu kancaya verir. Birden çok katman
// açıksa yalnızca EN SON açılan (üstteki) kapanır — iOS'taki gibi tek adımda.
// Yıkıcı bir işlem (ör. "sil" onayı) için Escape her zaman güvenli tarafta kalır:
// kapatır, onaylamaz.
const escStack: Array<() => void> = []

/**
 * Telefonun donanım/yazılım GERİ tuşu (Android) ve tarayıcının geri gitmesi
 * için katman yığını — Escape ile aynı mantık: en son açılan katman kapanır,
 * hiç katman yoksa tarayıcı normal geri gider (uygulamadan çıkabilir).
 *
 * Android'de bir TWA içinde geri tuşu = tarayıcı geçmişinde bir adım geri.
 * Uygulama tek sayfa (tek geçmiş girdisi) olduğundan eskiden ilk basışta
 * doğrudan uygulamadan atıyordu. Katman açıldığında (diyalog, menü, ders,
 * oda) geçmişe bir "bekçi" girdisi eklenir; geri tuşu önce o girdiyi tüketip
 * katmanı kapatır, sonraki basış uygulamadan çıkar.
 */
const backStack: Array<() => void> = []
let backGuard = false

function onPopState(): void {
  if (!backGuard) return
  // Bekçi girdisi geri tuşuyla tüketildi → en üstteki katmanı kapat.
  backGuard = false
  const top = backStack[backStack.length - 1]
  if (top) top()
  // Hâlâ açık katman varsa (ör. Ayarlar → Legal'den geri: Ayarlar'da kalınır)
  // yeni bir bekçi ekle; sonraki geri basışı da uygulamadan çıkmasın.
  if (backStack.length > 0) armBackGuard()
}

function armBackGuard(): void {
  if (backGuard) return
  try {
    window.history.pushState({ __foxudokuBack: true }, '')
    backGuard = true
  } catch {
    /* geçmiş API'si kapalıysa yalnızca Esc çalışır */
  }
}

function disarmBackGuard(): void {
  if (!backGuard) return
  backGuard = false
  try {
    window.history.back()
  } catch {
    /* yoksay */
  }
}

let listenersOn = false

function syncListeners(): void {
  const need = escStack.length > 0 || backStack.length > 0
  if (need && !listenersOn) {
    window.addEventListener('keydown', onEscKey)
    window.addEventListener('popstate', onPopState)
    listenersOn = true
  } else if (!need && listenersOn) {
    window.removeEventListener('keydown', onEscKey)
    window.removeEventListener('popstate', onPopState)
    listenersOn = false
  }
}

export function useEscapeKey(onEscape: () => void, active = true): void {
  const ref = useRef(onEscape)
  ref.current = onEscape
  useEffect(() => {
    if (!active) return
    const handler = () => ref.current()
    escStack.push(handler)
    backStack.push(handler)
    syncListeners()
    armBackGuard()
    return () => {
      const i = escStack.lastIndexOf(handler)
      if (i >= 0) escStack.splice(i, 1)
      const j = backStack.lastIndexOf(handler)
      if (j >= 0) backStack.splice(j, 1)
      if (backStack.length === 0) disarmBackGuard()
      syncListeners()
    }
  }, [active])
}

function onEscKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const top = escStack[escStack.length - 1]
  if (!top) return
  e.preventDefault()
  top()
}

/**
 * Ekran (rota) katmanı için geri tuşu: açıkken geçmişe bekçi girdisi ekler,
 * kullanıcı geri tuşuna basınca `onBack` çağrılır (ör. oda → lobi).
 * `useEscapeKey` ile aynı yığını paylaşır: açık bir diyalog varsa önce o kapanır.
 */
export function useBackHandler(onBack: () => void, active = true): void {
  const ref = useRef(onBack)
  ref.current = onBack
  useEffect(() => {
    if (!active) return
    const handler = () => ref.current()
    backStack.push(handler)
    syncListeners()
    armBackGuard()
    return () => {
      const j = backStack.lastIndexOf(handler)
      if (j >= 0) backStack.splice(j, 1)
      if (backStack.length === 0) disarmBackGuard()
      syncListeners()
    }
  }, [active])
}
