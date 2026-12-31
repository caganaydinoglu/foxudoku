import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, evaluateAchievements } from './achievements'
import { dayIndexToNoon, todayIndex, type GameStat } from './stats'

const mk = (p: Partial<GameStat> = {}): GameStat => ({
  id: `s-${Math.random().toString(36).slice(2, 8)}`,
  gridSize: 9,
  difficulty: 'ORTA',
  timeTakenSeconds: 300,
  hintsUsed: 0,
  score: 500,
  badge: 'Tamamlandı',
  timestamp: Date.now(),
  ...p,
})

type Opts = { freezeLog?: Record<string, true>; lessonsDone?: number }
const evaluated = (stats: GameStat[], opts?: Opts) => new Map(evaluateAchievements(stats, opts).map((e) => [e.def.id, e]))
const isUnlocked = (stats: GameStat[], id: string, opts?: Opts): boolean => evaluated(stats, opts).get(id)?.unlocked ?? false
const progressOf = (stats: GameStat[], id: string, opts?: Opts): number => evaluated(stats, opts).get(id)?.progress ?? -1

describe('evaluateAchievements', () => {
  it('her tanım için sonuç üretir ve ilerleme hedefi aşmaz', () => {
    const res = evaluateAchievements([mk()])
    expect(res).toHaveLength(ACHIEVEMENTS.length)
    for (const r of res) {
      expect(r.progress).toBeGreaterThanOrEqual(0)
      expect(r.progress).toBeLessThanOrEqual(r.def.target)
    }
  })

  it('ilk kazanma rozeti', () => {
    expect(isUnlocked([], 'first-win')).toBe(false)
    expect(isUnlocked([mk()], 'first-win')).toBe(true)
  })

  it('kayıplar kazanma sayılmaz ama ilk kayıp rozetini açar', () => {
    const losses = [mk({ badge: 'Başarısız', score: 0 }), mk({ badge: 'Başarısız', score: 0 })]
    expect(isUnlocked(losses, 'first-win')).toBe(false)
    expect(isUnlocked(losses, 'first-loss')).toBe(true)
  })

  it('skoru olmayan "Tamamlandı" kaydı kazanma sayılmaz', () => {
    expect(isUnlocked([mk({ badge: 'Tamamlandı', score: 0 })], 'first-win')).toBe(false)
  })

  it('wins-5 beş kazanmada açılır', () => {
    expect(isUnlocked(Array.from({ length: 4 }, () => mk()), 'wins-5')).toBe(false)
    expect(isUnlocked(Array.from({ length: 5 }, () => mk()), 'wins-5')).toBe(true)
  })

  it('tek oyunda yüksek skor rozetleri', () => {
    expect(isUnlocked([mk({ score: 2499 })], 'single-2500')).toBe(false)
    expect(isUnlocked([mk({ score: 2500 })], 'single-2500')).toBe(true)
    expect(isUnlocked([mk({ score: 2900 })], 'single-2900')).toBe(true)
  })

  it('hız rozetleri süre eşiğine bakar', () => {
    expect(isUnlocked([mk({ timeTakenSeconds: 180 })], 'fast-3')).toBe(false)
    expect(isUnlocked([mk({ timeTakenSeconds: 179 })], 'fast-3')).toBe(true)
    expect(isUnlocked([mk({ timeTakenSeconds: 299 })], 'fast-5')).toBe(true)
    expect(isUnlocked([mk({ gridSize: 6, timeTakenSeconds: 89 })], 'mini-90')).toBe(true)
    expect(isUnlocked([mk({ gridSize: 6, timeTakenSeconds: 90 })], 'mini-90')).toBe(false)
  })

  it('ipucusuz kazanma rozetleri', () => {
    expect(isUnlocked([mk({ hintsUsed: 0 })], 'nohint-1')).toBe(true)
    expect(isUnlocked([mk({ hintsUsed: 1 })], 'nohint-1')).toBe(false)
    expect(isUnlocked([mk({ hintsUsed: 3 })], 'all-hints')).toBe(true)
  })

  it('zorluk ve tahta rozetleri', () => {
    expect(isUnlocked([mk({ difficulty: 'ZOR' })], 'hard-first')).toBe(true)
    expect(isUnlocked([mk({ difficulty: 'KOLAY' })], 'hard-first')).toBe(false)
    expect(progressOf([mk({ difficulty: 'KOLAY' }), mk({ difficulty: 'ORTA' })], 'all-diff')).toBe(2)
    expect(isUnlocked([mk({ gridSize: 6 })], 'board6')).toBe(true)
    expect(isUnlocked([mk({ gridSize: 9 })], 'board9')).toBe(true)
  })

  it('oyun rozeti (b-*) koşulları', () => {
    expect(isUnlocked([mk({ badge: 'Hızlı Zekâ' })], 'b-hizli')).toBe(true)
    expect(isUnlocked([mk({ badge: 'Kusursuz Seçim' })], 'b-kusursuz')).toBe(true)
    expect(isUnlocked([mk({ badge: 'Sudoku Ustası' })], 'b-usta')).toBe(true)
    expect(isUnlocked([mk({ badge: 'Tamamlandı' })], 'b-tamam')).toBe(true)
    expect(isUnlocked([mk({ badge: 'Hızlı Zekâ' })], 'b-kusursuz')).toBe(false)
  })

  it('tam 100 puan rozeti', () => {
    expect(isUnlocked([mk({ score: 100 })], 'exact-100')).toBe(true)
    expect(isUnlocked([mk({ score: 101 })], 'exact-100')).toBe(false)
  })

  it('geri dönüş: kayıptan hemen sonra zafer', () => {
    const t = Date.now()
    const loss = mk({ badge: 'Başarısız', score: 0, timestamp: t })
    const win = mk({ timestamp: t + 1000 })
    expect(isUnlocked([win, loss], 'comeback')).toBe(true) // sıralama timestamp'e göre yapılır
    expect(isUnlocked([win, mk({ timestamp: t + 2000, badge: 'Başarısız', score: 0 })], 'comeback')).toBe(false)
  })

  it('toplam ipucu 100 rozeti', () => {
    const stats = Array.from({ length: 20 }, () => mk({ hintsUsed: 5 })) // 100
    expect(isUnlocked(stats, 'hints-100')).toBe(true)
    expect(isUnlocked(Array.from({ length: 19 }, () => mk({ hintsUsed: 5 })), 'hints-100')).toBe(false)
  })

  it('seri rozetleri ardışık günlerden hesaplanır', () => {
    const today = todayIndex()
    const dayWin = (offset: number) => mk({ timestamp: dayIndexToNoon(today - offset).getTime() })
    const three = [dayWin(0), dayWin(1), dayWin(2)]
    expect(progressOf(three, 'streak-3')).toBe(3)
    expect(isUnlocked(three, 'streak-3')).toBe(true)
    expect(isUnlocked(three, 'streak-7')).toBe(false)

    // Gün atlanınca seri bölünür.
    const gapped = [dayWin(0), dayWin(2)]
    expect(progressOf(gapped, 'streak-2')).toBeLessThan(2)
  })

  it('gece / erken rozetleri yerel saate bakar', () => {
    const at = (hour: number) => {
      const d = new Date()
      d.setHours(hour, 30, 0, 0)
      return mk({ timestamp: d.getTime() })
    }
    expect(isUnlocked([at(2)], 'night')).toBe(true)
    expect(isUnlocked([at(5)], 'night')).toBe(false)
    expect(isUnlocked([at(6)], 'early')).toBe(true)
    expect(isUnlocked([at(9)], 'early')).toBe(false)
  })

  it('hafta sonu / pazartesi rozetleri takvim gününe bakar', () => {
    const monday = mk({ timestamp: new Date(2024, 0, 1, 12, 0, 0).getTime() }) // 1 Ocak 2024 = Pazartesi
    expect(isUnlocked([monday], 'monday')).toBe(true)

    const saturday = mk({ timestamp: new Date(2024, 0, 6, 12, 0, 0).getTime() }) // 6 Ocak 2024 = Cumartesi
    expect(isUnlocked([saturday], 'weekend-5')).toBe(false)
    expect(isUnlocked(Array.from({ length: 5 }, () => saturday), 'weekend-5')).toBe(true)
  })

  it('berabere / hükmen kayıp sayılmaz (gerçek yenilgi yalnızca Başarısız)', () => {
    const draw = mk({ badge: 'Berabere', score: 0, mode: 'duel', duelResult: 'draw' })
    const walkover = mk({ badge: 'Hükmen', score: 0, mode: 'duel', duelResult: 'walkover' })
    expect(isUnlocked([draw], 'first-loss')).toBe(false)
    expect(isUnlocked([walkover], 'first-loss')).toBe(false)
    expect(progressOf([draw, walkover], 'loss-10')).toBe(0)
    const loss = mk({ badge: 'Başarısız', score: -100 })
    expect(isUnlocked([loss], 'first-loss')).toBe(true)
    expect(progressOf([loss, draw, walkover], 'loss-10')).toBe(1)
  })

  it('dondurmayla köprülenen gün seri başarımını açar', () => {
    const today = todayIndex()
    const dayWin = (offset: number) => mk({ timestamp: dayIndexToNoon(today - offset).getTime() })
    const stats = [dayWin(0), dayWin(2)] // dün boş
    expect(isUnlocked(stats, 'streak-2')).toBe(false)
    const freezeLog: Record<string, true> = { [String(today - 1)]: true }
    expect(isUnlocked(stats, 'streak-2', { freezeLog })).toBe(true)
  })

  it('hız rozetleri yalnızca 9×9 tahtada sayılır', () => {
    expect(isUnlocked([mk({ gridSize: 6, timeTakenSeconds: 60 })], 'fast-5')).toBe(false)
    expect(isUnlocked([mk({ gridSize: 9, timeTakenSeconds: 60 })], 'fast-5')).toBe(true)
    expect(isUnlocked([mk({ gridSize: 6, timeTakenSeconds: 60 })], 'fast-2')).toBe(false)
  })

  it('mod başarımları: düello (çözerek) ve ortak çözüm', () => {
    const duelSolved = mk({ mode: 'duel', duelResult: 'solved', score: 800 })
    const duelWalkover = mk({ mode: 'duel', duelResult: 'walkover', badge: 'Hükmen', score: 0 })
    const coopWin = mk({ mode: 'coop', score: 900 })
    expect(isUnlocked([duelSolved], 'duel-1')).toBe(true)
    expect(isUnlocked([duelWalkover], 'duel-1')).toBe(false)
    expect(isUnlocked(Array.from({ length: 10 }, () => duelSolved), 'duel-10')).toBe(true)
    expect(isUnlocked(Array.from({ length: 9 }, () => duelSolved), 'duel-10')).toBe(false)
    expect(isUnlocked([coopWin], 'coop-1')).toBe(true)
    expect(isUnlocked([duelSolved], 'coop-1')).toBe(false)
  })

  it('eğitmen başarımları tamamlanan ders sayısına bakar', () => {
    expect(isUnlocked([], 'lesson-1', { lessonsDone: 0 })).toBe(false)
    expect(isUnlocked([], 'lesson-1', { lessonsDone: 1 })).toBe(true)
    expect(isUnlocked([], 'lesson-10', { lessonsDone: 9 })).toBe(false)
    expect(isUnlocked([], 'lesson-10', { lessonsDone: 10 })).toBe(true)
    expect(isUnlocked([], 'lesson-50', { lessonsDone: 50 })).toBe(true)
  })
})
