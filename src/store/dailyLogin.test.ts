import { beforeEach, describe, expect, it } from 'vitest'
import {
  DAILY_COINS,
  MILESTONES,
  claimDailyLogin,
  isoDay,
  emptyState,
  loadDailyState,
  mergeDailyStates,
  pickGift,
} from './dailyLogin'
import { loadWallet, parseWallet, saveWallet } from './wallet'
import { todayIndex } from './stats'
import { ACCESSORIES } from '../domain/accessories'

const DAY = 86_400_000
const at = (daysAgo: number) => Date.now() - daysAgo * DAY
const freshWallet = (over = {}) => parseWallet({ coins: 0, ...over })

beforeEach(() => {
  localStorage.clear()
})

describe('günlük giriş ödülü', () => {
  it('ilk giriş 30 para verir ve seri 1 olur', () => {
    saveWallet(freshWallet())
    const r = claimDailyLogin(loadWallet(), at(0))!
    expect(r).not.toBeNull()
    expect(r.coins).toBe(DAILY_COINS)
    expect(DAILY_COINS).toBe(30)
    expect(r.streak).toBe(1)
    expect(r.gift).toBeNull()
    expect(r.missedYesterday).toBe(false)
    expect(loadWallet().coins).toBe(30)
  })

  it('aynı gün ikinci kez para vermez', () => {
    saveWallet(freshWallet())
    expect(claimDailyLogin(loadWallet(), at(0))).not.toBeNull()
    expect(claimDailyLogin(loadWallet(), at(0))).toBeNull()
    expect(loadWallet().coins).toBe(30)
  })

  it('art arda günlerde seri artar', () => {
    saveWallet(freshWallet())
    claimDailyLogin(loadWallet(), at(2))
    const r2 = claimDailyLogin(loadWallet(), at(1))!
    const r3 = claimDailyLogin(loadWallet(), at(0))!
    expect(r2.streak).toBe(2)
    expect(r3.streak).toBe(3)
    expect(loadWallet().coins).toBe(30 * 3)
  })

  it('gün atlanınca seri sıfırlanır ve bilgi döner', () => {
    saveWallet(freshWallet())
    claimDailyLogin(loadWallet(), at(4))
    claimDailyLogin(loadWallet(), at(3))
    const r = claimDailyLogin(loadWallet(), at(0))!
    expect(r.streak).toBe(1)
    expect(r.missedYesterday).toBe(true)
    expect('freezesUsed' in r).toBe(false)
  })

  it('oyun dondurması günlük giriş serisini etkilemez ve mesaj üretmez', () => {
    const today = todayIndex()
    saveWallet(freshWallet())
    // 3 gün önce giriş yapılmış; dün gelinmemiş; oyun dondurma kaydı var.
    claimDailyLogin(loadWallet(), at(3))
    const w = loadWallet()
    w.freezeLog = { [String(today - 1)]: true }
    saveWallet(w)
    const r = claimDailyLogin(loadWallet(), at(0))!
    expect(r.missedYesterday).toBe(true)
    expect(r.streak).toBe(1)
    expect('freezesUsed' in r).toBe(false)
    expect(loadDailyState().reportedFreezeDays).toEqual([])
  })

  it('eşikler: 15/30/60 sabit ve artan', () => {
    expect([...MILESTONES]).toEqual([15, 30, 60])
  })

  it('15. günde güçlendirici hediyesi verir', () => {
    saveWallet(freshWallet())
    // 14 gün geriye doğru art arda giriş
    for (let i = 14; i >= 1; i--) claimDailyLogin(loadWallet(), at(i))
    const r = claimDailyLogin(loadWallet(), at(0))!
    expect(r.streak).toBe(15)
    expect(r.giftDay).toBe(15)
    expect(r.gift?.kind).toBe('buff')
    // 16. gün hediye yok
    const r2 = claimDailyLogin(loadWallet(), at(-1))!
    expect(r2.streak).toBe(16)
    expect(r2.gift).toBeNull()
  })

  it('30. günde orta, 60. günde pahalı hediye', () => {
    saveWallet(freshWallet())
    for (let i = 29; i >= 1; i--) claimDailyLogin(loadWallet(), at(i))
    const r30 = claimDailyLogin(loadWallet(), at(0))!
    expect(r30.giftDay).toBe(30)
    expect(['accessory', 'theme', 'coins']).toContain(r30.gift?.kind)
    if (r30.gift?.kind === 'accessory') {
      const giftId30 = r30.gift.id
      const acc = ACCESSORIES.find((a) => a.id === giftId30)!
      expect(acc.price).toBeGreaterThanOrEqual(90)
      expect(acc.price).toBeLessThanOrEqual(200)
    }
  })

  it('60. gün hediyesi en pahalı kademeden seçilir', () => {
    saveWallet(freshWallet())
    for (let i = 59; i >= 1; i--) claimDailyLogin(loadWallet(), at(i))
    const r = claimDailyLogin(loadWallet(), at(0))!
    expect(r.giftDay).toBe(60)
    if (r.gift?.kind === 'accessory') {
      const giftId = r.gift.id
      const acc = ACCESSORIES.find((a) => a.id === giftId)!
      expect(acc.price).toBeGreaterThanOrEqual(260)
    } else {
      expect(['theme', 'coins']).toContain(r.gift?.kind)
    }
  })

  it('hepsi elde ise hediye paraya dönüşür (boş hediye olmaz)', () => {
    const owned: Record<string, true> = {}
    for (const id of ACCESSORIES.map((a) => a.id)) owned[id] = true
    const w = freshWallet({ ownedAccessories: owned, roseUnlocked: true, goldUnlocked: true })
    const gift = pickGift(60, w)
    expect(gift.kind).toBe('coins')
  })

  it('sonraki hediye günü doğru hesaplanır', () => {
    saveWallet(freshWallet())
    const r = claimDailyLogin(loadWallet(), at(0))!
    expect(r.nextGiftIn).toBe(14)
  })

  it('iki cihazın durumu birleşirken çift ödül oluşmaz', () => {
    const a = { ...emptyState(), lastClaimDay: '2026-10-30', streak: 7, claimedMilestones: [15] }
    const b = { ...emptyState(), lastClaimDay: '2026-10-29', streak: 6, claimedMilestones: [15] }
    const m = mergeDailyStates(a, b)
    // daha ileri tarih kazanır → bugün alınmış sayılır, ikinci kez ödül yok
    expect(m.lastClaimDay).toBe('2026-10-30')
    expect(m.streak).toBe(7)
    // aynı gün ise daha yüksek seri kazanır
    const sameDay = mergeDailyStates(
      { ...emptyState(), lastClaimDay: '2026-10-30', streak: 3 },
      { ...emptyState(), lastClaimDay: '2026-10-30', streak: 9 },
    )
    expect(sameDay.streak).toBe(9)
    // eşikler birleşir: aynı hediye iki kez verilmez
    expect(m.claimedMilestones).toEqual([15])
  })

  it('durum kalıcıdır ve bozuk veriye dayanıklıdır', () => {
    saveWallet(freshWallet())
    claimDailyLogin(loadWallet(), at(0))
    const s = loadDailyState()
    expect(s.lastClaimDay).toBe(isoDay(todayIndex()))
    expect(s.streak).toBe(1)
    localStorage.setItem('foxudoku-daily-v1', '{bozuk')
    expect(loadDailyState().streak).toBe(0)
  })

  it('saat ileri alınıp ödül alındıkça sonra geri alınınca yeniden ödül vermez', () => {
    const now = new Date(2026, 5, 10, 12, 0, 0).getTime()
    expect(claimDailyLogin(freshWallet(), now)?.coins).toBe(30)
    // Saat 5 gün ileri: ödül alınır (son ödül günü 15 Haziran olur)
    const future = new Date(2026, 5, 15, 12, 0, 0).getTime()
    expect(claimDailyLogin(loadWallet(), future)?.coins).toBe(30)
    // Saat geri alındı: aynı "gelecek" gün ve gerideki günler ödül vermez
    expect(claimDailyLogin(loadWallet(), future)).toBeNull()
    expect(claimDailyLogin(loadWallet(), now)).toBeNull()
    // Gerçek zaman o güne gelince o gün de zaten alınmış sayılır
    expect(claimDailyLogin(loadWallet(), future)).toBeNull()
    // Ertesi gün seri kaldığı yerden sürer
    const nextDay = new Date(2026, 5, 16, 12, 0, 0).getTime()
    const res = claimDailyLogin(loadWallet(), nextDay)
    expect(res?.coins).toBe(30)
    expect(res?.missedYesterday).toBe(false)
  })
})
