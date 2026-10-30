// Eğitmen dersi ilerlemesi — yerel depo + kayıpsız birleştirme.
//
// Dersler para kazandırmaz (ekonomiye dokunmaz), bu yüzden giriş yapmamış
// oyuncular da ilerleyebilir. Giriş yapılırsa buluta yazılır ve cihazlar arası
// birleştirilir: hiçbir tamamlanmış ders kaybolmaz, hiçbir yıldız düşmez.
import type { LessonProgress, LessonResult } from '../domain/lessons/types'
import { LESSONS } from '../domain/lessons/positions'

const KEY = 'foxudoku-lessons-v1'

export function emptyProgress(): LessonProgress {
  return { v: 1, results: {}, unlocked: 0, updatedAt: 0 }
}

function parseResult(raw: unknown): LessonResult | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<LessonResult>
  // Aralık dışı değer 1'e düşürülmez, kırpılır (bozuk bulut verisi başarıyı silmesin).
  const stars =
    typeof r.stars === 'number' && Number.isFinite(r.stars)
      ? Math.min(3, Math.max(1, Math.floor(r.stars)))
      : 1
  return {
    done: r.done === true,
    stars,
    at: typeof r.at === 'number' && Number.isFinite(r.at) ? Math.floor(r.at) : 0,
  }
}

export function parseProgress(raw: unknown): LessonProgress {
  const empty = emptyProgress()
  if (!raw || typeof raw !== 'object') return empty
  const v = raw as Partial<LessonProgress>
  const results: Record<string, LessonResult> = {}
  if (v.results && typeof v.results === 'object') {
    for (const [id, res] of Object.entries(v.results)) {
      // Bilinmeyen ders kimlikleri (ileride kaldırılmış ders) yok sayılır.
      if (!LESSONS.some((l) => l.id === id)) continue
      const parsed = parseResult(res)
      if (parsed) results[id] = parsed
    }
  }
  const unlocked =
    typeof v.unlocked === 'number' && Number.isFinite(v.unlocked) && v.unlocked >= 0
      ? Math.min(Math.floor(v.unlocked), LESSONS.length - 1)
      : 0
  return { v: 1, results, unlocked, updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : 0 }
}

export function loadProgress(): LessonProgress {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptyProgress()
    return parseProgress(JSON.parse(raw))
  } catch {
    return emptyProgress()
  }
}

export function saveProgress(p: LessonProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...p, updatedAt: Date.now() }))
  } catch {
    /* depolama kapalıysa ilerleme bu oturumda yaşar */
  }
}

/**
 * Bir dersi tamamlar. Daha önce tamamlandıysa **yalnızca yıldız yükselirse**
 * güncellenir (tekrar oynamak eski başarıyı bozmaz).
 * Dönüş: güncel ilerleme.
 */
export function completeLesson(id: string, stars: number, now = Date.now()): LessonProgress {
  const p = loadProgress()
  const index = LESSONS.findIndex((l) => l.id === id)
  if (index < 0) return p
  const prev = p.results[id]
  const nextStars = Math.max(prev?.stars ?? 0, Math.min(3, Math.max(1, Math.floor(stars))))
  p.results[id] = {
    done: true,
    stars: nextStars,
    // İlk tamamlama zamanı korunur (rozet/istatistik anlamlı kalsın).
    at: prev?.at && prev.at > 0 ? prev.at : now,
  }
  p.unlocked = Math.min(LESSONS.length - 1, Math.max(p.unlocked, index + 1))
  saveProgress(p)
  return p
}

/** Tamamlanmış ders sayısı. */
export function completedCount(p: LessonProgress): number {
  return Object.values(p.results).filter((r) => r.done).length
}

/** Toplanan yıldız / toplam yıldız. */
export function starTotals(p: LessonProgress): { earned: number; total: number } {
  const earned = Object.values(p.results).reduce((sum, r) => sum + (r.done ? r.stars : 0), 0)
  return { earned, total: LESSONS.length * 3 }
}

/** İki cihazın ilerlemesini birleştirir: ders başına en iyi yıldız, en ileri kilit. */
export function mergeProgress(a: LessonProgress, b: LessonProgress): LessonProgress {
  const results: Record<string, LessonResult> = { ...a.results }
  for (const [id, rb] of Object.entries(b.results)) {
    const ra = results[id]
    if (!ra) {
      results[id] = rb
      continue
    }
    results[id] = {
      done: ra.done || rb.done,
      stars: Math.max(ra.stars, rb.stars),
      at: ra.at > 0 ? (rb.at > 0 ? Math.min(ra.at, rb.at) : ra.at) : rb.at,
    }
  }
  return {
    v: 1,
    results,
    unlocked: Math.max(a.unlocked, b.unlocked),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  }
}
