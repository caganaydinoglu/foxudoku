import { beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, importBackup } from './backup'
import { loadWallet, parseWallet, saveWallet, claimAchievementRewards } from './wallet'
import { insertStat, loadStats } from './stats'
import { completeLesson, loadProgress, emptyProgress } from './lessons'

beforeEach(() => {
  localStorage.clear()
})

describe('yedek dışa/içe aktarma', () => {
  it('dışa aktarılan yedek geçerli FOXUDOKU JSON dosyasıdır', () => {
    saveWallet(parseWallet({ coins: 500 }))
    const raw = exportBackup()
    const file = JSON.parse(raw)
    expect(file.app).toBe('foxudoku')
    expect(file.v).toBe(1)
    expect(typeof file.data['foxudoku-wallet-v1']).toBe('string')
  })

  it('içe aktarınca oyun geçmişi ve para kayıpsız birleşir', () => {
    // Yedek alınacak cihaz: 300 para, 2 oyun
    saveWallet(parseWallet({ coins: 300 }))
    insertStat({ gridSize: 9, difficulty: 'ORTA', timeTakenSeconds: 100, hintsUsed: 0, score: 700, badge: 'Tamamlandı' })
    insertStat({ gridSize: 6, difficulty: 'KOLAY', timeTakenSeconds: 60, hintsUsed: 0, score: 400, badge: 'Tamamlandı' })
    const backup = exportBackup()

    // Yeni cihaz (temiz): 1 oyun oynanmış, 150 para var
    localStorage.clear()
    saveWallet(parseWallet({ coins: 150 }))
    insertStat({ gridSize: 9, difficulty: 'ZOR', timeTakenSeconds: 300, hintsUsed: 1, score: 1200, badge: 'Tamamlandı' })

    const res = importBackup(backup)
    expect(res.ok).toBe(true)
    // Oyun geçmişi birleşti (1 + 2)
    expect(loadStats()).toHaveLength(3)
    // Para: kazanılan = max(150, 300) = 300 (harcama yoksa max kuralı)
    expect(loadWallet().coins).toBe(300)
  })

  it('bozuk dosya reddedilir', () => {
    expect(importBackup('{bozuk').ok).toBe(false)
    expect(importBackup(JSON.stringify({ app: 'baska' })).ok).toBe(false)
    expect(importBackup(JSON.stringify({ app: 'foxudoku', v: 1, data: {} })).ok).toBe(false)
  })

  it('ders ilerlemesi birleşir (tamamlananlar kaybolmaz)', () => {
    completeLesson('rules', 3)
    const backup = exportBackup()
    localStorage.clear()
    completeLesson('boxes', 2)
    importBackup(backup)
    const p = loadProgress()
    expect(p.results.rules?.done).toBe(true)
    expect(p.results.boxes?.done).toBe(true)
    expect(p.results.rules?.stars).toBe(3)
  })

  it('boş yedekte mevcut ders ilerlemesi korunur', () => {
    localStorage.setItem('foxudoku-lessons-v1', JSON.stringify(emptyProgress()))
    loadProgress()
    const res = importBackup(JSON.stringify({ app: 'foxudoku', v: 1, data: { 'foxudoku-onboarded-v1': '1' } }))
    expect(res.ok).toBe(true)
    expect(res.fields).toBe(1)
  })
})

describe('başarım ödülü', () => {
  it('aynı başarım için ödül yalnızca bir kez verilir', () => {
    saveWallet(parseWallet({ coins: 100 }))
    const rewards: Record<string, number> = { 'first-win': 10, 'wins-100': 30 }
    const first = claimAchievementRewards(['first-win', 'wins-100'], (id) => rewards[id] ?? 0)
    expect(first.coins).toBe(40)
    expect(loadWallet().coins).toBe(140)
    expect(loadWallet().grantedAchievements['first-win']).toBe(true)

    const again = claimAchievementRewards(['first-win', 'wins-100'], (id) => rewards[id] ?? 0)
    expect(again.coins).toBe(0)
    expect(loadWallet().coins).toBe(140)
  })
})
