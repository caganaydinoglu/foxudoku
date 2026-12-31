// Günün bulmacası — tarihten türetilen sabit tohum.
// Aynı gün herkes aynı tahta ve zorluğu oynar; ertesi gün her şey değişir.
import type { Difficulty } from './sudoku'

export function dailyKey(now: number = Date.now()): string {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Deterministik karma (string → 32 bit pozitif sayı). */
export function hashString(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export interface DailySetup {
  key: string
  seed: number
  gridSize: number
  difficulty: Difficulty
}

/** Günün kurulumu: boyut ve zorluk da tarihten gelir (aynı gün herkes için aynı). */
export function dailySetup(now: number = Date.now()): DailySetup {
  const key = dailyKey(now)
  const h = hashString(`foxudoku-daily:${key}`)
  const gridSize = h % 2 === 0 ? 9 : 6
  const difficulty = (['KOLAY', 'ORTA', 'ZOR'] as Difficulty[])[h % 3]!
  const seed = 1 + (h % 2147483646)
  return { key, seed, gridSize, difficulty }
}
