import { beforeEach, describe, expect, it } from 'vitest'
import {
  AMBIENT_FIRE_PRICE,
  FREEZE_PRICE,
  GOLD_PRICE,
  MAX_BUFFS,
  MAX_FREEZES,
  SHIELD_PRICE,
  ERROR_ABSORB_PRICE,
  REVIVE_PRICE,
  TIME_SHIELD_PRICE,
  ERROR_ABSORB_USES,
  buyAccessory,
  buyItem,
  consumeBuffs,
  consumeFreezes,
  earnForGame,
  loadWallet,
  mergeWallets,
  ownsAmbient,
  parseWallet,
  resolveStreak,
  saveWallet,
  selectAmbient,
  setEquipped,
  setNextUse,
  type Wallet,
} from './wallet'
import { todayIndex, type GameStat } from './stats'

const fresh = (p: Partial<Wallet> = {}): Wallet => ({ ...parseWallet({}), ...p })

const stat = (p: Partial<GameStat> = {}): GameStat => ({
  id: 'test',
  gridSize: 9,
  difficulty: 'ORTA',
  timeTakenSeconds: 100,
  hintsUsed: 0,
  score: 500,
  badge: 'Tamamlandı',
  timestamp: Date.now(),
  ...p,
})

beforeEach(() => {
  localStorage.clear()
})

describe('parseWallet', () => {
  it('boş/bozuk girdide sıfır cüzdan üretir', () => {
    expect(parseWallet(undefined)).toEqual(fresh())
    expect(parseWallet(null)).toEqual(fresh())
    expect(parseWallet('nonsense')).toEqual(fresh())
    expect(parseWallet({})).toEqual(fresh())
  })

  it('geçersiz sayıları (eksi, ondalık, NaN, Infinity, metin) temizler', () => {
    const w = parseWallet({
      coins: -50,
      freezes: 2.9,
      hints: Number.NaN,
      mults: 'abc',
      shields: Number.POSITIVE_INFINITY,
    })
    expect(w.coins).toBe(0)
    expect(w.freezes).toBe(2)
    expect(w.hints).toBe(0)
    expect(w.mults).toBe(0)
    expect(w.shields).toBe(0)
  })

  it('boolean olmayan bayrakları false yapar, true olanları korur', () => {
    const w = parseWallet({ goldUnlocked: true, roseUnlocked: 'yes', ambientRain: 1, useShieldNext: true })
    expect(w.goldUnlocked).toBe(true)
    expect(w.useShieldNext).toBe(true)
    expect(w.roseUnlocked).toBe(false)
    expect(w.ambientRain).toBe(false)
  })

  it('freezeLog yalnızca nesne ise kopyalanır', () => {
    expect(parseWallet({ stockUsed: {}, freezeLog: { 5: true } }).freezeLog).toEqual({ 5: true })
    expect(parseWallet({ stockUsed: {}, freezeLog: 'x' }).freezeLog).toEqual({})
    expect(parseWallet({ stockUsed: {}, freezeLog: null }).freezeLog).toEqual({})
  })

  it('eski cüzdan (stockUsed yok) dondurma kaydını temizler', () => {
    // Bulut birleşmesi hatası yüzünden biriken güvenilmez kayıt göçte atılır.
    expect(parseWallet({ freezeLog: { 5: true } }).freezeLog).toEqual({})
    expect(parseWallet({ freezeLog: { 5: true } }).stockUsed).toEqual({})
  })
})

describe('mergeWallets (kural: hiçbir kazanım kaybolmaz)', () => {
  it('para ve stoklarda en yüksek değer kazanır', () => {
    const a = fresh({ coins: 100, freezes: 1, shields: 2, hints: 0 })
    const b = fresh({ coins: 40, freezes: 0, shields: 1, hints: 3 })
    const m = mergeWallets(a, b)
    expect(m.coins).toBe(100)
    expect(m.freezes).toBe(1)
    expect(m.shields).toBe(2)
    expect(m.hints).toBe(3)
  })

  it('stoklar üst sınıra kırpılır', () => {
    const m = mergeWallets(fresh({ shields: 10, hints: 10, freezes: 10 }), fresh())
    expect(m.shields).toBe(MAX_BUFFS)
    expect(m.hints).toBe(MAX_BUFFS)
    expect(m.freezes).toBe(MAX_FREEZES)
  })

  it('kilitler ve "sonraki oyunda kullan" bayrakları OR ile birleşir', () => {
    const a = fresh({ goldUnlocked: true, ambientOcean: true, useMultNext: true, mults: 2 })
    const b = fresh({ roseUnlocked: true, ambientSnow: true, useOpenerNext: true, openers: 1 })
    const m = mergeWallets(a, b)
    expect(m.goldUnlocked).toBe(true)
    expect(m.roseUnlocked).toBe(true)
    expect(m.ambientOcean).toBe(true)
    expect(m.ambientSnow).toBe(true)
    expect(m.useMultNext).toBe(true)
    expect(m.useOpenerNext).toBe(true)
  })

  it('dondurma günlüğü iki cihazın birleşimidir', () => {
    const m = mergeWallets(
      fresh({ freezeLog: { 10: true, 11: true } }),
      fresh({ freezeLog: { 11: true, 12: true } }),
    )
    expect(m.freezeLog).toEqual({ 10: true, 11: true, 12: true })
  })

  it('stoğu kalmayan bayrak temizlenir', () => {
    const m = mergeWallets(fresh({ useShieldNext: true, shields: 0 }), fresh({ useShieldNext: true, shields: 0 }))
    expect(m.useShieldNext).toBe(false)
  })

  it('satın alma bulut birleştirmesinde geri gelmez', () => {
    // Yerelde 300 harcandı; bulutta satın almadan önceki yüksek bakiye duruyor.
    const local = fresh({ coins: 700, spent: 300, goldUnlocked: true })
    const remote = fresh({ coins: 1000 })
    const m = mergeWallets(local, remote)
    expect(m.coins).toBe(700)
    expect(m.spent).toBe(300)
    expect(m.goldUnlocked).toBe(true)
  })

  it('eski cihazın sonradan kazandığı para korunur', () => {
    // Yerel: 1000 kazanıldı, 150 harcandı. Bulut (eski kopya): 1000 + 50 kazanç.
    const local = fresh({ coins: 850, spent: 150 })
    const remote = fresh({ coins: 1050 })
    expect(mergeWallets(local, remote).coins).toBe(900)
  })

  it('tüketilen dondurma bulut birleşmesinde geri gelmez', () => {
    // Bulut: 2 dondurma. Yerel: 1 tanesi harcandı; bulut hâlâ 2 gösteriyor.
    saveWallet(fresh({ freezes: 2 }))
    const local = consumeFreezes([200])
    expect(local.freezes).toBe(1)
    const remote = fresh({ freezes: 2 })
    const m = mergeWallets(local, remote)
    expect(m.freezes).toBe(1)
    expect(m.stockUsed.freezes).toBe(1)
  })

  it('tüketilen güçlendirici bulut birleşmesinde geri gelmez', () => {
    saveWallet(fresh({ shields: 1, useShieldNext: true }))
    const buffs = consumeBuffs()
    expect(buffs.mistakeLimit).toBe(4)
    const local = loadWallet()
    expect(local.shields).toBe(0)
    expect(local.stockUsed.shields).toBe(1)
    const remote = fresh({ shields: 1, useShieldNext: true })
    const m = mergeWallets(local, remote)
    expect(m.shields).toBe(0)
    expect(m.useShieldNext).toBe(false)
  })

  it('harcanan güçlendirici bayrağı buluttaki eski kopyadan geri gelmez', () => {
    saveWallet(fresh({ shields: 2 }))
    setNextUse('shield', true)
    expect(consumeBuffs().mistakeLimit).toBe(4)
    const local = loadWallet()
    expect(local.shields).toBe(1)
    expect(local.useShieldNext).toBe(false)
    // Bulut: bayrağı hâlâ açık gösteren eski kopya (stok da dolu)
    const remote = fresh({ shields: 2, useShieldNext: true })
    const m = mergeWallets(local, remote)
    expect(m.shields).toBe(1)
    expect(m.useShieldNext).toBe(false)
    // Birleşmiş cüzdanla sonraki oyun: kullanıcı yeniden açmadı, kalkan harcanmaz
    saveWallet(m)
    expect(consumeBuffs().mistakeLimit).toBe(3)
  })

  it('bayrak başka cihazda daha yeni açıldıysa korunur', () => {
    const local = fresh({ shields: 1, useShieldNext: false, armedUpdatedAt: 1 })
    const remote = fresh({ shields: 1, useShieldNext: true, armedUpdatedAt: 2 })
    expect(mergeWallets(local, remote).useShieldNext).toBe(true)
    // damgalar eşitse (eski sürüm) OR davranışı sürer
    const oldLocal = fresh({ shields: 1, useShieldNext: false })
    const oldRemote = fresh({ shields: 1, useShieldNext: true })
    expect(mergeWallets(oldLocal, oldRemote).useShieldNext).toBe(true)
  })

  it('boş cüzdanla birleşmek cüzdanı değiştirmez', () => {
    const a = fresh({ coins: 250, shields: 2, goldUnlocked: true, freezeLog: { 3: true } })
    expect(mergeWallets(a, fresh())).toEqual(a)
  })
})

describe('loadWallet / saveWallet', () => {
  it('kayıt yoksa varsayılan cüzdan döner', () => {
    expect(loadWallet()).toEqual(fresh())
  })

  it('kaydedilen cüzdan geri okunur', () => {
    const w = fresh({ coins: 123, hints: 2, roseUnlocked: true, freezeLog: { 9: true } })
    saveWallet(w)
    expect(loadWallet()).toEqual(w)
  })

  it('bozuk kayıtta varsayılana döner', () => {
    localStorage.setItem('foxudoku-wallet-v1', '{bozuk json')
    expect(loadWallet()).toEqual(fresh())
  })
})

describe('earnForGame', () => {
  it('kazanınca 10 + skor/100 para verir', () => {
    saveWallet(fresh())
    expect(earnForGame(true, 1250).coins).toBe(10 + 12)
  })

  it('kaybedince para vermez (modlar arasında tutarlı, çiftçilik kapalı)', () => {
    saveWallet(fresh({ coins: 5 }))
    expect(earnForGame(false, 0).coins).toBe(5)
    expect(earnForGame(false, 1200).coins).toBe(5)
  })
})

describe('buyItem', () => {
  it('yeterli para varsa satın alır', () => {
    saveWallet(fresh({ coins: 100 }))
    const w = buyItem('shield')
    expect(w.shields).toBe(1)
    expect(w.coins).toBe(100 - SHIELD_PRICE)
  })

  it('para yetmezse hiçbir şey değişmez', () => {
    saveWallet(fresh({ coins: SHIELD_PRICE - 1 }))
    const w = buyItem('shield')
    expect(w.shields).toBe(0)
    expect(w.coins).toBe(SHIELD_PRICE - 1)
  })

  it('stok üst sınırdaysa satın almaz', () => {
    saveWallet(fresh({ coins: 10_000, shields: MAX_BUFFS }))
    const w = buyItem('shield')
    expect(w.shields).toBe(MAX_BUFFS)
    expect(w.coins).toBe(10_000)
  })

  it('dondurma üst sınıra kadar alınır', () => {
    saveWallet(fresh({ coins: 10_000, freezes: MAX_FREEZES }))
    expect(buyItem('freeze').freezes).toBe(MAX_FREEZES)
    expect(buyItem('freeze').coins).toBe(10_000)
  })

  it('kalıcı kilitler bir kez açılır', () => {
    saveWallet(fresh({ coins: GOLD_PRICE }))
    const w = buyItem('gold')
    expect(w.goldUnlocked).toBe(true)
    expect(w.coins).toBe(0)
    expect(buyItem('gold').coins).toBe(0)
  })

  it('çevre sesi satın alınca kilit açılır ve ses seçilir', () => {
    saveWallet(fresh({ coins: AMBIENT_FIRE_PRICE }))
    const w = buyItem('ambientFire')
    expect(w.ambientFire).toBe(true)
    expect(w.ambientSelected).toBe('fire')
    expect(w.coins).toBe(0)
    expect(w.spent).toBe(AMBIENT_FIRE_PRICE)
  })

  it('yağmur her zaman ücretsiz ve varsayılan sestir', () => {
    const w = fresh()
    expect(ownsAmbient(w, 'rain')).toBe(true)
    expect(w.ambientSelected).toBe('rain')
    expect(ownsAmbient(w, 'fire')).toBe(false)
  })
})

describe('setNextUse / consumeBuffs', () => {
  it('stok yoksa bayrak açılmaz', () => {
    saveWallet(fresh({ hints: 0 }))
    expect(setNextUse('hint', true).useHintNext).toBe(false)
  })

  it('stok varsa bayrak açılır ve oyun başında tüketilir', () => {
    saveWallet(fresh({ shields: 1, hints: 1, mults: 1, freeHints: 1, openers: 1 }))
    setNextUse('shield', true)
    setNextUse('hint', true)
    setNextUse('mult', true)
    setNextUse('freehint', true)
    setNextUse('opener', true)

    expect(consumeBuffs()).toEqual({
      mistakeLimit: 4,
      hintsStart: 4,
      scoreMult: 1.5,
      freeHints: 1,
      opener: true,
      timeShield: false,
      errorAbsorb: 0,
      revives: 0,
    })

    const w = loadWallet()
    expect(w.shields).toBe(0)
    expect(w.useShieldNext).toBe(false)
    expect(w.hints).toBe(0)
  })

  it('yeni güçlendirmeler bayraklanır ve tur başında tüketilir', () => {
    saveWallet(fresh({ timeShields: 2, errorAbsorbs: 2, revives: 1 }))
    setNextUse('timeShield', true)
    setNextUse('errorAbsorb', true)
    setNextUse('revive', true)
    const b = consumeBuffs()
    expect(b.timeShield).toBe(true)
    expect(b.errorAbsorb).toBe(ERROR_ABSORB_USES)
    expect(b.revives).toBe(1)
    const w = loadWallet()
    expect(w.timeShields).toBe(1)
    expect(w.errorAbsorbs).toBe(1)
    expect(w.revives).toBe(0)
    expect(w.useTimeShieldNext).toBe(false)
    expect(w.useErrorAbsorbNext).toBe(false)
    expect(w.useReviveNext).toBe(false)
  })

  it('consume=false iken hiçbir şey harcanmaz (açılış turu)', () => {
    saveWallet(fresh({ shields: 2, timeShields: 2, revives: 2, useShieldNext: true, useTimeShieldNext: true, useReviveNext: true }))
    const b = consumeBuffs(false)
    expect(b).toEqual({
      mistakeLimit: 3,
      hintsStart: 3,
      scoreMult: 1,
      freeHints: 0,
      opener: false,
      timeShield: false,
      errorAbsorb: 0,
      revives: 0,
    })
    const w = loadWallet()
    expect(w.shields).toBe(2)
    expect(w.timeShields).toBe(2)
    expect(w.revives).toBe(2)
    expect(w.useShieldNext).toBe(true)
    expect(w.useTimeShieldNext).toBe(true)
    expect(w.useReviveNext).toBe(true)
  })

  it('yeni güçlendirmelerin satın alımı: para düşer, stok artar, üst sınır korunur', () => {
    saveWallet(fresh({ coins: 2000 }))
    const a = buyItem('timeShield')
    expect(a.timeShields).toBe(1)
    expect(a.coins).toBe(2000 - TIME_SHIELD_PRICE)
    const b = buyItem('errorAbsorb')
    expect(b.errorAbsorbs).toBe(1)
    expect(b.coins).toBe(2000 - TIME_SHIELD_PRICE - ERROR_ABSORB_PRICE)
    const c = buyItem('revive')
    expect(c.revives).toBe(1)
    expect(c.coins).toBe(2000 - TIME_SHIELD_PRICE - ERROR_ABSORB_PRICE - REVIVE_PRICE)
    // stok üst sınırı aşılmaz
    saveWallet(fresh({ coins: 100000, revives: MAX_BUFFS }))
    expect(buyItem('revive').revives).toBe(MAX_BUFFS)
    // para yetmezse hiçbir şey değişmez
    saveWallet(fresh({ coins: 0 }))
    const broke = buyItem('revive')
    expect(broke.revives).toBe(0)
    expect(broke.coins).toBe(0)
  })

  it('yeni güçlendirmeler bulut birleşmesinde kaybolmaz ve stok üst sınırına kırpılır', () => {
    const a = fresh({ timeShields: 2, errorAbsorbs: 1, revives: 1 })
    const b = fresh({ timeShields: 1, errorAbsorbs: 3, revives: 0 })
    const m = mergeWallets(a, b)
    expect(m.timeShields).toBe(2)
    expect(m.errorAbsorbs).toBe(3)
    expect(m.revives).toBe(1)
    // stok ikisinde de yoksa bayrak temizlenir
    const armedNoStock = fresh({ revives: 0, useReviveNext: true })
    expect(mergeWallets(armedNoStock, fresh()).useReviveNext).toBe(false)
    // stok varsa bayrak korunur (birleşme stoğu max ile alır)
    const armed = fresh({ revives: 1, useReviveNext: true })
    expect(mergeWallets(armed, fresh({ revives: 0 })).useReviveNext).toBe(true)
  })

  it('güçlendirme yoksa varsayılanlar döner', () => {
    saveWallet(fresh())
    expect(consumeBuffs()).toEqual({
      mistakeLimit: 3,
      hintsStart: 3,
      scoreMult: 1,
      freeHints: 0,
      opener: false,
      timeShield: false,
      errorAbsorb: 0,
      revives: 0,
    })
  })
})

describe('resolveStreak (saf hesap)', () => {
  const DAY = 86_400_000
  const daysAgo = (n: number) => {
    const d = new Date()
    d.setHours(12, 0, 0, 0)
    return d.getTime() - n * DAY
  }

  it('boş istatistikte seri 0', () => {
    expect(resolveStreak([], fresh()).streak).toBe(0)
  })

  it('bugün kazanılan oyun seriyi 1 yapar', () => {
    expect(resolveStreak([stat()], fresh()).streak).toBe(1)
  })

  it('kayıp (Başarısız / sıfır skor) seriyi başlatmaz', () => {
    expect(resolveStreak([stat({ badge: 'Başarısız', score: 0 })], fresh()).streak).toBe(0)
  })

  it('kaçırılan günü dondurmayla kapatır ama seri sayısını artırmaz', () => {
    const stats = [stat({ timestamp: daysAgo(3) }), stat({ timestamp: daysAgo(2) })]
    const info = resolveStreak(stats, fresh({ freezes: 1 }))
    // Sadece gerçekten oynanan 2 gün sayılır; dün dondurmayla köprülenir.
    expect(info.streak).toBe(2)
    expect(info.freezes).toBe(0)
    expect(info.pendingFreezeDays).toHaveLength(1)
  })

  it('dondurma yetmezse seri sıfırlanır ve dondurma harcanmaz', () => {
    const stats = [stat({ timestamp: daysAgo(5) }), stat({ timestamp: daysAgo(4) })]
    const info = resolveStreak(stats, fresh({ freezes: 1 }))
    expect(info.streak).toBe(0)
    expect(info.freezes).toBe(1)
    expect(info.pendingFreezeDays).toEqual([])
  })

  it('önceki günlerin dondurma kaydı köprü kurar, sayı artmaz', () => {
    // 2 gün önce ve bugün oynandı; aradaki dün kayıtlı dondurma ile köprülü.
    const stats = [stat({ timestamp: daysAgo(2) }), stat()]
    const wallet = fresh({ freezes: 0, stockUsed: { freezes: 1 }, freezeLog: { [String(todayIndex() - 1)]: true } })
    const info = resolveStreak(stats, wallet)
    expect(info.streak).toBe(2)
    expect(info.freezes).toBe(0)
  })

  it('dondurma yoksa kaçırılan günde seri durur', () => {
    const stats = [stat({ timestamp: daysAgo(3) }), stat({ timestamp: daysAgo(2) })]
    const info = resolveStreak(stats, fresh({ freezes: 0 }))
    expect(info.streak).toBe(0)
    expect(info.pendingFreezeDays).toHaveLength(0)
  })

  it('render sırasında cüzdana YAZMAZ (saf)', () => {
    saveWallet(fresh({ freezes: 1 }))
    const before = localStorage.getItem('foxudoku-wallet-v1')
    const stats = [stat({ timestamp: daysAgo(3) }), stat({ timestamp: daysAgo(2) })]
    resolveStreak(stats, loadWallet())
    expect(localStorage.getItem('foxudoku-wallet-v1')).toBe(before)
    expect(loadWallet().freezes).toBe(1)
  })
})

describe('consumeFreezes', () => {
  it('bildirilen günleri tek seferde düşer ve günlüğe yazar', () => {
    saveWallet(fresh({ freezes: 2 }))
    const next = consumeFreezes([100, 101])
    expect(next.freezes).toBe(0)
    expect(next.freezeLog).toEqual({ 100: true, 101: true })
    expect(loadWallet().freezes).toBe(0)
  })

  it('aynı günü iki kez düşmez (idempotent)', () => {
    saveWallet(fresh({ freezes: 1 }))
    consumeFreezes([200])
    const second = consumeFreezes([200])
    expect(second.freezes).toBe(0)
  })

  it('stok yoksa hiçbir şey değişmez', () => {
    saveWallet(fresh({ freezes: 0 }))
    expect(consumeFreezes([300]).freezeLog).toEqual({})
  })
})

describe('selectAmbient', () => {
  it('sahip olunan sesi seçer', () => {
    saveWallet(fresh({ ambientFire: true }))
    expect(selectAmbient('fire').ambientSelected).toBe('fire')
    expect(loadWallet().ambientSelected).toBe('fire')
  })

  it('sahip olunmayan sesi seçmez', () => {
    saveWallet(fresh())
    expect(selectAmbient('ocean').ambientSelected).toBe('rain')
  })

  it('geçersiz / sahip olunmayan kayıtlı seçim yağmura döner', () => {
    expect(parseWallet({ ambientSelected: 'ocean' }).ambientSelected).toBe('rain')
    expect(parseWallet({ ambientSelected: 'nope' }).ambientSelected).toBe('rain')
    expect(parseWallet({ ambientSelected: 'snow', ambientSnow: true }).ambientSelected).toBe('snow')
  })
})

describe('aksesuarlar: satın alma + giydirme', () => {
  it('yeterli parayla alır ve hemen giydirir', () => {
    saveWallet(fresh({ coins: 200 }))
    const w = buyAccessory('glassesRound') // 100
    expect(w.ownedAccessories.glassesRound).toBe(true)
    expect(w.equipped.glasses).toBe('glassesRound')
    expect(w.coins).toBe(100)
    expect(w.spent).toBe(100)
    expect(w.equippedUpdatedAt).toBeGreaterThan(0)
  })

  it('para yetmezse / zaten alınmışsa / bilinmeyen id ise hiçbir şey değişmez', () => {
    saveWallet(fresh({ coins: 50 }))
    expect(buyAccessory('hatCrown').ownedAccessories.hatCrown).toBeUndefined()

    saveWallet(fresh({ coins: 500, ownedAccessories: { hatCrown: true } }))
    expect(buyAccessory('hatCrown').coins).toBe(500)

    saveWallet(fresh({ coins: 500 }))
    expect(buyAccessory('boyle-bir-sey-yok').coins).toBe(500)
  })

  it('setEquipped takar, çıkarır ve geçersizi reddeder', () => {
    saveWallet(fresh({ coins: 200 }))
    buyAccessory('scarfRed')

    expect(setEquipped('scarf', null).equipped.scarf).toBe(null)
    expect(setEquipped('scarf', 'scarfRed').equipped.scarf).toBe('scarfRed')
    // Elde olunmayan ya da yanlış slottaki aksesuar takılmaz.
    expect(setEquipped('hat', 'hatCrown').equipped.hat).toBe(null)
    expect(setEquipped('hat', 'scarfRed').equipped.hat).toBe(null)
  })

  it('parseWallet bilinmeyen/elde olmayan aksesuarları temizler', () => {
    const w = parseWallet({
      coins: 10,
      ownedAccessories: { hatParty: true, 'boyle-bir-sey-yok': true },
      equipped: { hat: 'hatParty', glasses: 'glassesSun' },
    })
    expect(w.ownedAccessories).toEqual({ hatParty: true })
    expect(w.equipped).toEqual({ hat: 'hatParty', glasses: null, scarf: null, earring: null, aura: null })
  })
})

describe('mergeWallets — aksesuarlar', () => {
  it('sahip olunanlar birleşir: hiçbir kazanım kaybolmaz', () => {
    const m = mergeWallets(fresh({ ownedAccessories: { hatParty: true } }), fresh({ ownedAccessories: { scarfRed: true } }))
    expect(m.ownedAccessories).toEqual({ hatParty: true, scarfRed: true })
  })

  it('giyside son değiştiren kazanır (iki yönde de aynı sonuç)', () => {
    const older = fresh({
      ownedAccessories: { hatParty: true, hatCrown: true },
      equipped: { hat: 'hatParty', glasses: null, scarf: null, earring: null, aura: null },
      equippedUpdatedAt: 100,
    })
    const newer = fresh({
      ownedAccessories: { hatParty: true, hatCrown: true },
      equipped: { hat: 'hatCrown', glasses: null, scarf: null, earring: null, aura: null },
      equippedUpdatedAt: 200,
    })
    expect(mergeWallets(older, newer).equipped.hat).toBe('hatCrown')
    expect(mergeWallets(newer, older).equipped.hat).toBe('hatCrown')
  })

  it('elde olmayan aksesuar birleşme sonrası takılı kalmaz', () => {
    const a = fresh({ equipped: { hat: 'hatCrown', glasses: null, scarf: null, earring: null, aura: null }, equippedUpdatedAt: 500 })
    expect(mergeWallets(a, fresh()).equipped.hat).toBe(null)
  })

  it('boş cüzdanla birleşme aksesuarları değiştirmez', () => {
    const a = fresh({
      coins: 10,
      ownedAccessories: { scarfTeal: true },
      equipped: { hat: null, glasses: null, scarf: 'scarfTeal', earring: null, aura: null },
      equippedUpdatedAt: 42,
    })
    expect(mergeWallets(a, fresh())).toEqual(a)
  })
})

describe('FREEZE_PRICE sabiti', () => {
  it('tanımlı ve pozitif', () => {
    expect(FREEZE_PRICE).toBeGreaterThan(0)
  })
})
