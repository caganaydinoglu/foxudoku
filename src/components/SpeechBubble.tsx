import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * Tilkinin konuşma balonu.
 *
 * Metin yazı-yazıya (typewriter) açılır; `prefers-reduced-motion` açıksa
 * doğrudan tamamı görünür. Balonun kuyruğu tilkiye bakar, bu yüzden tilki
 * balonun solunda konumlanır.
 */
export function SpeechBubble({
  children,
  /** Metin değiştiğinde animasyon yeniden başlar. */
  resetKey,
  tail = 'left',
}: {
  children: ReactNode
  resetKey?: string | number
  tail?: 'left' | 'bottom'
}) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    setVisible(true)
  }, [resetKey])

  return (
    <div className={`speech speech-tail-${tail}${visible ? '' : ' hidden'}`}>
      <div className="speech-body">{children}</div>
    </div>
  )
}

/**
 * Yazı-yazıya metin. Yeniden çizimde baştan başlamasın diye metin anahtarı
 * `key` olarak verilir.
 */
export function Typewriter({ text, speed = 18 }: { text: string; speed?: number }) {
  const reduced = usePrefersReducedMotion()
  const [shown, setShown] = useState(reduced ? text.length : 0)

  useEffect(() => {
    if (reduced) {
      setShown(text.length)
      return
    }
    setShown(0)
    let i = 0
    const timer = window.setInterval(() => {
      i += 2
      setShown(Math.min(i, text.length))
      if (i >= text.length) window.clearInterval(timer)
    }, speed)
    return () => window.clearInterval(timer)
  }, [text, speed, reduced])

  return <>{text.slice(0, shown)}</>
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const h = () => setReduced(mq.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  return reduced
}
