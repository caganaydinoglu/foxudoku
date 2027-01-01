import confetti from 'canvas-confetti'

/**
 * Kutlama animasyonu — solo zafer, düello ve ortak çözüm sonuç ekranları paylaşır.
 *
 * Katmanlar:
 *   1. Merkezden yayılan yıldızlı patlama (tema rengi + altın + beyaz)
 *   2. İki yandan çapraz toplar
 *   3. Yukarıdan yavaş yağan yıldızlar (1,4 sn boyunca)
 */
export function celebrate(color?: string) {
  try {
    const primary =
      color ||
      getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() ||
      '#ff8c00'
    const gold = '#FFD54A'
    const colors = [primary, gold, '#ffffff', '#FFE9A3']
    const star = confetti.shapeFromText ? confetti.shapeFromText({ text: '★', scalar: 1.6 }) : undefined
    const shapes: any[] = star ? ['star', 'circle', 'square'] : ['circle', 'square']

    // 1) Merkez patlama — yıldızlar
    void confetti({
      particleCount: 90,
      spread: 100,
      startVelocity: 48,
      origin: { y: 0.55 },
      colors,
      shapes,
      scalar: 1.05,
      ticks: 220,
      disableForReducedMotion: true,
    })

    // 2) Yan toplar
    window.setTimeout(
      () =>
        void confetti({
          particleCount: 55,
          angle: 60,
          spread: 65,
          startVelocity: 52,
          origin: { x: 0, y: 0.72 },
          colors,
          shapes,
          scalar: 0.95,
          disableForReducedMotion: true,
        }),
      180,
    )
    window.setTimeout(
      () =>
        void confetti({
          particleCount: 55,
          angle: 120,
          spread: 65,
          startVelocity: 52,
          origin: { x: 1, y: 0.72 },
          colors,
          shapes,
          scalar: 0.95,
          disableForReducedMotion: true,
        }),
      320,
    )

    // 3) Yukarıdan yavaş yağmur (yıldız + daire karışık, ~1,4 sn)
    const end = Date.now() + 1400
    const rain = () => {
      void confetti({
        particleCount: 4,
        angle: 90,
        spread: 140,
        startVelocity: 12,
        gravity: 0.55,
        drift: (Math.random() - 0.5) * 0.6,
        ticks: 260,
        origin: { x: Math.random(), y: -0.05 },
        colors,
        shapes: star ? ['star', 'circle'] : ['circle'],
        scalar: 0.85 + Math.random() * 0.5,
        disableForReducedMotion: true,
      })
      if (Date.now() < end) window.setTimeout(rain, 55)
    }
    rain()
  } catch {
    /* yoksay */
  }
}
