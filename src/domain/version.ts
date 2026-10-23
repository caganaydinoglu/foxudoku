// Sürüm numarası üreteci — her güncellemede tek artan, tek haneli basamaklar.
//
// Biçim:
//   2.0.0 → 9.9.9            (3 hane, 800 güncelleme)
//   sonra 1.0.0.0 → 9.9.9.9  (4 hane, 9.000 güncelleme)
//   sonra 1.0.0.00 → 9.9.9.99 (4 hane, son hane iki haneli, 90.000 güncelleme)
//
// `updates`, 2.0.0 sürümünden bu yana yapılan güncelleme sayısıdır (ilk sürüm 0).
export function formatVersion(updates: number): string {
  const n = Number.isFinite(updates) ? Math.max(0, Math.floor(updates)) : 0
  // Sayaç, 2.0.0 = 200 kabul edilerek onluk düzen gibi ilerler.
  const serial = 200 + n

  if (serial <= 999) {
    return `${Math.floor(serial / 100)}.${Math.floor(serial / 10) % 10}.${serial % 10}`
  }

  if (serial <= 9999) {
    const w = serial - 1000
    const first = 1 + Math.floor(w / 1000)
    const rest = w % 1000
    return `${first}.${Math.floor(rest / 100)}.${Math.floor(rest / 10) % 10}.${rest % 10}`
  }

  const w = serial - 10000
  const first = 1 + Math.floor(w / 10000)
  const rest = w % 10000
  const last = String(rest % 100).padStart(2, '0')
  return `${first}.${Math.floor(rest / 1000)}.${Math.floor(rest / 100) % 10}.${last}`
}
