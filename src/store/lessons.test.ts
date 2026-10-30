import { beforeEach, describe, expect, it } from 'vitest'
import {
  completeLesson,
  completedCount,
  emptyProgress,
  loadProgress,
  mergeProgress,
  parseProgress,
  saveProgress,
  starTotals,
} from './lessons'
import { LESSONS } from '../domain/lessons/positions'

beforeEach(() => {
  localStorage.clear()
})

describe('parseProgress', () => {
  it('boş/bozuk girdide boş ilerleme', () => {
    expect(parseProgress(undefined)).toEqual(emptyProgress())
    expect(parseProgress('bozuk')).toEqual(emptyProgress())
    expect(parseProgress({ results: 'x' })).toEqual(emptyProgress())
  })

  it('bilinmeyen ders kimliklerini yok sayar', () => {
    const p = parseProgress({
      results: { 'boyle-bir-ders-yok': { done: true, stars: 3, at: 5 } },
      unlocked: 2,
    })
    expect(Object.keys(p.results)).toHaveLength(0)
    expect(p.unlocked).toBe(2)
  })

  it('yıldızı 1..3 aralığına kırpar', () => {
    const p = parseProgress({ results: { [LESSONS[0]!.id]: { done: true, stars: 99, at: 1 } } })
    expect(p.results[LESSONS[0]!.id]!.stars).toBe(3)
    const q = parseProgress({ results: { [LESSONS[0]!.id]: { done: true, stars: 0, at: 1 } } })
    expect(q.results[LESSONS[0]!.id]!.stars).toBe(1)
  })

  it('unlocked ders sayısını aşamaz', () => {
    expect(parseProgress({ unlocked: 9999 }).unlocked).toBe(LESSONS.length - 1)
  })
})

describe('completeLesson', () => {
  it('ilk tamamlama kaydeder ve sonraki dersi açar', () => {
    const first = LESSONS[0]!
    const p = completeLesson(first.id, 3, 1000)
    expect(p.results[first.id]).toEqual({ done: true, stars: 3, at: 1000 })
    expect(p.unlocked).toBe(1)
    expect(completedCount(p)).toBe(1)
  })

  it('tekrar oynamak yıldızı DÜŞÜRMEZ, ilk tarih korunur', () => {
    const id = LESSONS[0]!.id
    completeLesson(id, 3, 1000)
    const p = completeLesson(id, 1, 2000)
    expect(p.results[id]!.stars).toBe(3)
    expect(p.results[id]!.at).toBe(1000)
  })

  it('daha iyi yıldız yükseltir', () => {
    const id = LESSONS[0]!.id
    completeLesson(id, 1, 1000)
    const p = completeLesson(id, 3, 2000)
    expect(p.results[id]!.stars).toBe(3)
    expect(p.results[id]!.at).toBe(1000)
  })

  it('bilinmeyen ders yok sayılır', () => {
    const before = loadProgress()
    const after = completeLesson('yok-boyle', 3)
    expect(after).toEqual(before)
  })

  it('kalıcıdır (yeniden okunabilir)', () => {
    completeLesson(LESSONS[0]!.id, 2)
    const reloaded = loadProgress()
    expect(reloaded.results[LESSONS[0]!.id]!.stars).toBe(2)
  })
})

describe('mergeProgress — cihazlar arası', () => {
  it('her dersin en iyi yıldızı ve en ileri kilidi kazanır', () => {
    const a = { ...emptyProgress(), results: { [LESSONS[0]!.id]: { done: true, stars: 3, at: 100 } }, unlocked: 1 }
    const b = { ...emptyProgress(), results: { [LESSONS[1]!.id]: { done: true, stars: 2, at: 200 } }, unlocked: 3 }
    const m = mergeProgress(a, b)
    expect(m.results[LESSONS[0]!.id]!.stars).toBe(3)
    expect(m.results[LESSONS[1]!.id]!.stars).toBe(2)
    expect(m.unlocked).toBe(3)
    expect(completedCount(m)).toBe(2)
  })

  it('aynı dersin yıldızları arasında yüksek olan kazanır, ilk tarih korunur', () => {
    const id = LESSONS[0]!.id
    const a = { ...emptyProgress(), results: { [id]: { done: true, stars: 2, at: 900 } } }
    const b = { ...emptyProgress(), results: { [id]: { done: true, stars: 3, at: 100 } } }
    const m = mergeProgress(a, b)
    expect(m.results[id]!.stars).toBe(3)
    expect(m.results[id]!.at).toBe(100)
  })

  it('taraf değişse de sonuç aynı (değişmeli)', () => {
    const a = { ...emptyProgress(), results: { [LESSONS[0]!.id]: { done: true, stars: 1, at: 50 } }, unlocked: 1 }
    const b = { ...emptyProgress(), results: { [LESSONS[0]!.id]: { done: true, stars: 3, at: 60 } }, unlocked: 2 }
    expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a))
  })
})

describe('starTotals', () => {
  it('toplam yıldız = ders sayısı × 3', () => {
    const t = starTotals(emptyProgress())
    expect(t.total).toBe(LESSONS.length * 3)
    expect(t.earned).toBe(0)
  })

  it('tamamlanan derslerin yıldızını toplar', () => {
    saveProgress({
      ...emptyProgress(),
      results: {
        [LESSONS[0]!.id]: { done: true, stars: 3, at: 1 },
        [LESSONS[1]!.id]: { done: true, stars: 2, at: 1 },
      },
    })
    expect(starTotals(loadProgress()).earned).toBe(5)
  })
})
