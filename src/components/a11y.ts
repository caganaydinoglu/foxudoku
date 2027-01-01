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

function onEscKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const top = escStack[escStack.length - 1]
  if (!top) return
  e.preventDefault()
  top()
}

export function useEscapeKey(onEscape: () => void, active = true): void {
  const ref = useRef(onEscape)
  ref.current = onEscape
  useEffect(() => {
    if (!active) return
    const handler = () => ref.current()
    escStack.push(handler)
    if (escStack.length === 1) window.addEventListener('keydown', onEscKey)
    return () => {
      const i = escStack.lastIndexOf(handler)
      if (i >= 0) escStack.splice(i, 1)
      if (escStack.length === 0) window.removeEventListener('keydown', onEscKey)
    }
  }, [active])
}
