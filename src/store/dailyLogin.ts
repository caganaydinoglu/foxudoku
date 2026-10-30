// Günlük giriş ödülü.
//
// Her yerel gün için bir kez 30 tilki parası verilir. Giriş serisi (art arda
// kaç gün geldiğin) 15 / 30 / 60. günlerde mağazadan bir hediye kazandırır.
//
// Neden ayrı dosya? Cüzdan "para/stok" tutar; buradaki durum ise yalnızca
// "hangi gün geldim, hangi eşiği aldım" bilgisidir. Ayrı tutmak, cüzdan
// birleştirmesini (bulut senkronu) karmaşıklaştırmadan ilerlemeyi korur.
import { dayIndexToNoon, todayIndex } from './stats'
import {
  addCoins,
  grantAccessory,
  grantBuff,
  grantTheme,
  type BuffKind,
  type Wallet,
} from './wallet'
import { ACCESSORIES, accessoryById } from '../domain/accessories'

const KEY = 'foxudoku-daily-v1'

/** Günlük giriş başına verilen tilki parası. */
export const DAILY_COINS = 30
/** Hediye veren giriş serisi eşikleri (gün). */
export const MILESTONES = [15, 30, 60] as const
export type Milestone = (typeof MILESTONES)[number]

/** Seriyi kaçırdıktan sonra "dün geleydin" bilgisini göstermek için pencere. */
const FREEZE_LOOKBACK_DAYS = 3

export interface DailyState {
  v: 1
  /** Son ödül alınan yerel gün (YYYY-MM-DD) ya da null. */
  lastClaimDay: string | null
  /** Art arda kaç gün ödül alındı. */
  streak: number
  /** Bu seride hangi eşikler alındı (seri sıfırlanınca temizlenir). */
  claimedMilestones: number[]
  /** Hangi dondurma günleri kullanıcıya zaten söylendi (tekrar söylememek için). */
  reportedFreezeDays: number[]
}

export const emptyState = (): DailyState => ({
  v: 1,
  lastClaimDay: null,
  streak: 0,
  claimedMilestones: [],
  reportedFreezeDays: [],
})

export function loadDailyState(): DailyState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as Partial<DailyState>
    const nums = (x: unknown) =>
      Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number' && Number.isInteger(n)) : []
    return {
      v: 1,
      lastClaimDay: typeof parsed.lastClaimDay === 'string' ? parsed.lastClaimDay : null,
      streak: typeof parsed.streak === 'number' && parsed.streak >= 0 ? Math.floor(parsed.streak) : 0,
      claimedMilestones: nums(parsed.claimedMilestones),
      reportedFreezeDays: nums(parsed.reportedFreezeDays),
    }
  } catch {
    return emptyState()
  }
}

export function saveDailyState(s: DailyState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* depolama kapalıysa ödül bu oturumda yaşar */
  }
}

/**
 * İki günlük giriş durumunu birleştirir (cihazlar arası / alan adları arası).
 *
 * Kural: **hiçbir ödül iki kez alınmaz, hiçbir gün kaybolmaz.**
 *  - `lastClaimDay`: daha ileri tarih kazanır (bugün alındıysa diğer cihaz da alınmış sayar)
 *  - eşit tarihte: daha yüksek seri kazanır
 *  - `claimedMilestones` ve `reportedFreezeDays`: birleşim (tekrar hediye vermemek için)
 * Seri alanı tek bir kaynaktan gelir; birleşimde "hangisi daha ileriyse" mantığı
 * yeterlidir çünkü seri yalnızca art arda günlerde artar.
 */
export function mergeDailyStates(a: DailyState, b: DailyState): DailyState {
  const dayA = a.lastClaimDay ?? ''
  const dayB = b.lastClaimDay ?? ''
  let base: DailyState
  if (dayA > dayB) base = a
  else if (dayB > dayA) base = b
  else base = a.streak >= b.streak ? a : b
  const union = (x: number[], y: number[]) => [...new Set([...x, ...y])].sort((m, n) => m - n)
  return {
    v: 1,
    lastClaimDay: base.lastClaimDay,
    streak: base.streak,
    claimedMilestones: union(a.claimedMilestones, b.claimedMilestones),
    reportedFreezeDays: union(a.reportedFreezeDays, b.reportedFreezeDays).slice(-30),
  }
}

/** Yerel durumu verilen uzak durumla birleştirip kaydeder ve sonucu döner. */
export function mergeDailyIntoLocal(remote: DailyState): DailyState {
  const merged = mergeDailyStates(loadDailyState(), remote)
  saveDailyState(merged)
  return merged
}

/** Yerel takvim günü → YYYY-MM-DD (uygulamanın geri kalanıyla aynı gün sınırı). */
export function isoDay(day: number): string {
  const d = dayIndexToNoon(day)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const dayOfMonth = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${dayOfMonth}`
}

/** Hediye türü: güçlendirici, aksesuar, tema ya da para. */
export type Gift =
  | { kind: 'buff'; id: BuffKind; stock: number }
  | { kind: 'accessory'; id: string }
  | { kind: 'theme'; id: 'gold' | 'rose' }
  | { kind: 'coins'; amount: number }

export interface DailyResult {
  /** Bugün verilen para. */
  coins: number
  /** Ödül sonrası giriş serisi. */
  streak: number
  /** Bu girişte kazanılan hediye (varsa). */
  gift: Gift | null
  /** Hediyenin ait olduğu eşik (15/30/60). */
  giftDay: Milestone | null
  /** Dün gelinmedi mi? (seri koptu) */
  missedYesterday: boolean
  /**
   * Seri dondurmayla kurtarıldı mı? Dün gelinmediği hâlde dondurma
   * harcanmışsa true olur ve kaç dondurma olduğu `freezesUsed`ta gelir.
   */
  freezesUsed: number
  /** Sonraki hediyeye kaç gün kaldı (yoksa null). */
  nextGiftIn: number | null
}

/** 15. gün: rastgele bir güçlendirici (en ucuz kademe). */
const BUFF_POOL: BuffKind[] = ['shield', 'hint', 'freehint', 'opener', 'errorAbsorb', 'timeShield']

const pickRandom = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]!

/** Eşiğe göre hediye seçer; hepsi elde ise paraya düşer. */
export function pickGift(day: Milestone, wallet: Wallet): Gift {
  if (day === 15) {
    const free = BUFF_POOL.filter((k) => stockOf(wallet, k) < 3)
    if (free.length > 0) return { kind: 'buff', id: pickRandom(free), stock: 1 }
    return { kind: 'coins', amount: 120 }
  }
  if (day === 30) {
    // Orta fiyat aralığı: 90–200 arası, henüz sahip olunmayan aksesuarlar.
    const pool = ACCESSORIES.filter((a) => a.price >= 90 && a.price <= 200 && !wallet.ownedAccessories[a.id])
    if (pool.length > 0) return { kind: 'accessory', id: pickRandom(pool).id }
    if (!wallet.goldUnlocked) return { kind: 'theme', id: 'gold' }
    return { kind: 'coins', amount: 260 }
  }
  // 60. gün: en pahalı kademe.
  const pool = ACCESSORIES.filter((a) => a.price >= 260 && !wallet.ownedAccessories[a.id])
  if (pool.length > 0) return { kind: 'accessory', id: pickRandom(pool).id }
  if (!wallet.roseUnlocked) return { kind: 'theme', id: 'rose' }
  if (!wallet.goldUnlocked) return { kind: 'theme', id: 'gold' }
  return { kind: 'coins', amount: 600 }
}

function stockOf(w: Wallet, k: BuffKind): number {
  const map: Record<BuffKind, keyof Wallet> = {
    shield: 'shields',
    hint: 'hints',
    mult: 'mults',
    freehint: 'freeHints',
    opener: 'openers',
    timeShield: 'timeShields',
    errorAbsorb: 'errorAbsorbs',
    revive: 'revives',
  }
  const v = w[map[k]]
  return typeof v === 'number' ? v : 0
}

/**
 * Hediyeyi cüzdana uygular. Hediye zaten elde kaldıysa (ör. stok doldu)
 * sessizce paraya çevirir; böylece kullanıcı boş hediye almaz.
 */
export function applyGift(gift: Gift): Wallet {
  if (gift.kind === 'buff') return grantBuff(gift.id, gift.stock)
  if (gift.kind === 'accessory') return grantAccessory(gift.id)
  if (gift.kind === 'theme') return grantTheme(gift.id)
  return addCoins(gift.amount)
}

/**
 * Bugünün ödülünü alır. Bugün zaten alındıysa `null` döner (tekrar para yok).
 * `wallet` yalnızca hediye seçimi ve dondurma bilgisi için okunur.
 */
export function claimDailyLogin(wallet: Wallet, now: number = Date.now()): DailyResult | null {
  const state = loadDailyState()
  const today = todayIndex(now)
  const todayIso = isoDay(today)
  if (state.lastClaimDay === todayIso) return null

  const yesterdayIso = isoDay(today - 1)
  // Seri yalnızca dün de gelindiyse sürer. (Dün gelinmediyse sıfırdan başlar;
  // seri "oyun" serisi değil "giriş" serisidir, dondurma onu kurtarmaz.)
  const missedYesterday = state.lastClaimDay !== null && state.lastClaimDay !== yesterdayIso
  const streak = state.lastClaimDay === yesterdayIso ? state.streak + 1 : 1

  const claimedMilestones = missedYesterday ? [] : state.claimedMilestones.slice()
  const hit = MILESTONES.find((m) => streak >= m && !claimedMilestones.includes(m)) ?? null

  // Dondurma bilgisi: son günlerde harcanan ve kullanıcıya henüz söylenmemiş günler.
  const recent = new Set<number>()
  for (let i = 0; i <= FREEZE_LOOKBACK_DAYS; i++) recent.add(today - i)
  const reported = new Set(state.reportedFreezeDays)
  const freezeDays = Object.keys(wallet.freezeLog ?? {})
    .map((k) => Number(k))
    .filter((n) => Number.isInteger(n) && recent.has(n))
  const freshFreezes = freezeDays.filter((d) => !reported.has(d))
  // "Dün gelmedin ama dondurma kurtardı" bilgisi yalnızca gösterilecek bir şey varsa.
  const freezesUsed = missedYesterday ? freshFreezes.length : 0

  const nextGiftIn = (() => {
    const next = MILESTONES.find((m) => streak < m)
    return next === undefined ? null : next - streak
  })()

  const gift = hit ? pickGift(hit, wallet) : null
  if (hit) claimedMilestones.push(hit)

  // Ödülü uygula (para + hediye).
  let w = addCoins(DAILY_COINS)
  if (gift) w = applyGift(gift)

  saveDailyState({
    v: 1,
    lastClaimDay: todayIso,
    streak,
    claimedMilestones,
    reportedFreezeDays: [...new Set([...state.reportedFreezeDays, ...freezeDays])].slice(-30),
  })

  return {
    coins: DAILY_COINS,
    streak,
    gift,
    giftDay: hit,
    missedYesterday,
    freezesUsed,
    nextGiftIn,
  }
}

/** Hediye etiketini çeviri anahtarlarıyla tarif eder (arayüz tarafı kullanır). */
export function giftLabel(gift: Gift): { key: string; params?: Record<string, unknown> } {
  if (gift.kind === 'buff') return { key: `shop.items.${gift.id}.name` }
  if (gift.kind === 'accessory') {
    const acc = accessoryById(gift.id)
    return { key: `accessories.${acc?.id ?? gift.id}.name` }
  }
  if (gift.kind === 'theme') return { key: `shop.items.${gift.id}.name` }
  return { key: 'daily.giftCoins', params: { amount: gift.amount } }
}

/** Testler ve teşhis için: gün anahtarı yardımcıları. */
export const __internal = { isoDay, KEY }
