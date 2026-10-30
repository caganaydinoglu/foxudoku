import { beforeEach, describe, expect, it } from 'vitest'
import {
  HANDOFF_KEYS,
  applyHandoff,
  isFallbackHost,
  isPrimaryHost,
  optToStay,
  hasOptedToStay,
} from './domainFallback'
import { loadWallet, saveWallet, parseWallet } from './wallet'
import { loadDailyState, saveDailyState, emptyState } from './dailyLogin'
import type { GameStat } from './stats'

const stat = (id: string, score = 500, ts = Date.now()): GameStat => ({
  id,
  gridSize: 9,
  difficulty: 'ORTA',
  timeTakenSeconds: 100,
  hintsUsed: 0,
  score,
  badge: 'Tamamlandı',
  timestamp: ts,
})

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('alan adı tespiti', () => {
  it('ana ve alternatif alan adlarını ayırır', () => {
    expect(isPrimaryHost('foxudoku.web.app')).toBe(true)
    expect(isPrimaryHost('foxudoku.firebaseapp.com')).toBe(false)
    expect(isFallbackHost('foxudoku.firebaseapp.com')).toBe(true)
    expect(isFallbackHost('foxudoku.web.app')).toBe(false)
    expect(isPrimaryHost('localhost')).toBe(false)
    // benzer ama farklı alan adları yanlış eşleşmemeli
    expect(isPrimaryHost('evil-foxudoku.web.app' )).toBe(false)
    expect(isPrimaryHost('foxudoku.web.app.evil.com')).toBe(false)
  })

  it('"burada kal" tercihi oturum boyunca hatırlanır', () => {
    expect(hasOptedToStay()).toBe(false)
    optToStay()
    expect(hasOptedToStay()).toBe(true)
  })

  it('taşınacak anahtarlar widget token ve oturum verisi içermez', () => {
    expect(HANDOFF_KEYS).not.toContain('foxudoku-widget-token-v1')
    expect(HANDOFF_KEYS).toContain('foxudoku-wallet-v1')
    expect(HANDOFF_KEYS).toContain('foxudoku-stats-v1')
    expect(HANDOFF_KEYS).toContain('foxudoku-daily-v1')
  })
})

describe('applyHandoff — kayıpsız birleştirme', () => {
  it('cüzdanı birleştirir: hiçbir kazanım kaybolmaz, harcama geri gelmez', () => {
    saveWallet(parseWallet({ coins: 100, spent: 50, totalEarned: 150, ownedAccessories: { hatParty: true } }))
    const incoming = JSON.stringify({ coins: 300, spent: 100, ownedAccessories: { scarfRed: true } })
    applyHandoff({ 'foxudoku-wallet-v1': incoming })
    const w = loadWallet()
    // kazanç = max(100+50, 300+100) = 400, harcama = max(50,100) = 100 → 300
    expect(w.coins).toBe(300)
    expect(w.spent).toBe(100)
    expect(Object.keys(w.ownedAccessories).sort()).toEqual(['hatParty', 'scarfRed'])
  })

  it('istatistikleri id\'ye göre birleştirir, tekrarları çoğaltmaz', () => {
    const now = Date.now()
    localStorage.setItem('foxudoku-stats-v1', JSON.stringify([stat('a', 500, now)]))
    applyHandoff({
      'foxudoku-stats-v1': JSON.stringify([stat('a', 500, now), stat('b', 700, now - 1000)]),
    })
    const merged = JSON.parse(localStorage.getItem('foxudoku-stats-v1')!) as GameStat[]
    expect(merged.map((s) => s.id).sort()).toEqual(['a', 'b'])
    // en yeni önce
    expect(merged[0]!.id).toBe('a')
  })

  it('günlük durumda daha ileri tarih kazanır (çift ödül olmaz)', () => {
    saveDailyState({ ...emptyState(), lastClaimDay: '2026-10-29', streak: 5 })
    applyHandoff({
      'foxudoku-daily-v1': JSON.stringify({
        v: 1,
        lastClaimDay: '2026-10-30',
        streak: 6,
        claimedMilestones: [15],
        reportedFreezeDays: [],
      }),
    })
    const s = loadDailyState()
    expect(s.lastClaimDay).toBe('2026-10-30')
    expect(s.streak).toBe(6)
  })

  it('ayarları yalnızca yerelde yoksa alır (üzerine yazmaz)', () => {
    localStorage.setItem('foxudoku-settings-v1', JSON.stringify({ themeMode: 'DARK' }))
    applyHandoff({ 'foxudoku-settings-v1': JSON.stringify({ themeMode: 'LIGHT' }) })
    expect(JSON.parse(localStorage.getItem('foxudoku-settings-v1')!).themeMode).toBe('DARK')

    localStorage.removeItem('foxudoku-lang-v1')
    applyHandoff({ 'foxudoku-lang-v1': 'de' })
    expect(localStorage.getItem('foxudoku-lang-v1')).toBe('de')
  })

  it('bozuk JSON geldiğinde çökmez ve mevcut veriyi bozmaz', () => {
    saveWallet(parseWallet({ coins: 42 }))
    applyHandoff({
      'foxudoku-wallet-v1': '{bozuk',
      'foxudoku-stats-v1': 'bu JSON değil',
      'foxudoku-daily-v1': 'nope',
    })
    expect(loadWallet().coins).toBe(42)
  })

  it('bilinmeyen anahtarları yok sayar', () => {
    applyHandoff({ 'baska-uygulama-verisi': 'x', 'foxudoku-widget-token-v1': 'abc' })
    expect(localStorage.getItem('baska-uygulama-verisi')).toBe(null)
    expect(localStorage.getItem('foxudoku-widget-token-v1')).toBe(null)
  })
})
