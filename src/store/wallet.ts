// Tilki Parası cüzdanı + mağaza + seri dondurma.
// Skorlar aynen durur; harcama ayrı cüzdandan yapılır.
import type { GameStat } from './stats'
import { dayIndex, todayIndex } from './stats'
import {
  WEARABLE_IDS,
  CHEST_COSMETIC_IDS,
  accessoryById,
  emptyEquipped,
  sanitizeEquipped,
  type AccessorySlot,
  type Equipped,
} from '../domain/accessories'
import { AMBIENT_KINDS, type AmbientKind } from './ambient'

export type { AmbientKind }
export { AMBIENT_KINDS }

/** Ortam sesi türü → cüzdandaki "sahip olundu" alanı. */
const AMBIENT_OWNED_KEY: Record<AmbientKind, keyof Wallet> = {
  rain: 'ambientRain',
  fire: 'ambientFire',
  cafe: 'ambientCafe',
  storm: 'ambientStorm',
  ocean: 'ambientOcean',
  forest: 'ambientForest',
  library: 'ambientLibrary',
  snow: 'ambientSnow',
}

/** Tüketilebilir stok alanları. */
export type StockKey = 'freezes' | 'shields' | 'hints' | 'mults' | 'freeHints' | 'openers' | 'timeShields' | 'errorAbsorbs' | 'revives'
const STOCK_KEYS: StockKey[] = ['freezes', 'shields', 'hints', 'mults', 'freeHints', 'openers', 'timeShields', 'errorAbsorbs', 'revives']

/** Yağmur varsayılan sestir; satın alınmadan da kullanılabilir. */
export function ownsAmbient(w: Wallet, kind: AmbientKind): boolean {
  if (kind === 'rain') return true
  return w[AMBIENT_OWNED_KEY[kind]] === true
}

export interface Wallet {
  coins: number
  /**
   * Bugüne kadar mağazada harcanan toplam tilki parası. Yalnızca artar.
   * Bulut birleştirmesinde `coins`'in "en yüksek olan kazanır" kuralı yüzünden
   * satın almalar geri geliyordu; kazanç/harcama ayrı tutularak engellenir.
   */
  spent: number
  freezes: number
  shields: number
  hints: number
  mults: number
  freeHints: number
  openers: number
  /** Zaman kalkanı: turun ilk 60 saniyesi skor cezasından muaf. */
  timeShields: number
  /** Hata emniyeti: tur içinde ilk 2 yanlış giriş hata sayılmaz. */
  errorAbsorbs: number
  /** İkinci şans: bir kez kaybedince oyun devam eder. */
  revives: number
  useShieldNext: boolean
  useHintNext: boolean
  useMultNext: boolean
  useFreeHintNext: boolean
  useOpenerNext: boolean
  useTimeShieldNext: boolean
  useErrorAbsorbNext: boolean
  useReviveNext: boolean
  goldUnlocked: boolean
  roseUnlocked: boolean
  ambientRain: boolean
  ambientFire: boolean
  ambientCafe: boolean
  ambientStorm: boolean
  ambientOcean: boolean
  ambientForest: boolean
  ambientLibrary: boolean
  ambientSnow: boolean
  /** Oyun sırasında çalınacak ortam sesi (varsayılan: yağmur, ücretsiz). */
  ambientSelected: AmbientKind
  /**
   * Bugüne kadar tüketilen stokların toplamı (yalnızca artar). Bulut birleşmesinde
   * harcanan güçlendirme/dondurmanın geri gelmesini engeller: elde = stok + tüketilen.
   */
  stockUsed: Partial<Record<StockKey, number>>
  freezeLog: Record<string, true>
  /** Satın alınmış tilki aksesuarları (id -> true). */
  ownedAccessories: Record<string, true>
  /** Takılı aksesuarlar (slot -> id | null). */
  equipped: Equipped
  /** Giysinin son değiştiği an; bulut birleştirmesinde "son değiştiren kazanır". */
  equippedUpdatedAt: number
  /**
   * Güçlendirici "sonraki oyunda kullan" bayraklarının son değiştiği an.
   * Bulut birleştirmesinde "son değiştiren kazanır": bayrak harcanınca (false)
   * buluttaki eski `true` kopya geri gelemez ve istemeden ikinci bir güçlendirici
   * harcanmaz. (Aynı damgadaysa — eski sürümler — bayraklar OR ile birleşir.)
   */
  armedUpdatedAt: number
  /** Parası bir kez ödenmiş başarımlar (aynı başarım için ödül iki kez verilmez). */
  grantedAchievements: Record<string, true>
  /** Açılan Efsane Sandığı sayısı (ilk sandıklarda kozmetik garantisi için). */
  chestsOpened: number
}

export const FREEZE_PRICE = 150
export const SHIELD_PRICE = 60
export const HINT_PRICE = 40
export const MULT_PRICE = 100
export const FREEHINT_PRICE = 80
export const OPENER_PRICE = 50
export const GOLD_PRICE = 300
export const ROSE_PRICE = 300
export const AMBIENT_FIRE_PRICE = 150
export const AMBIENT_CAFE_PRICE = 200
export const AMBIENT_STORM_PRICE = 150
export const AMBIENT_OCEAN_PRICE = 150
export const AMBIENT_FOREST_PRICE = 150
export const AMBIENT_LIBRARY_PRICE = 100
export const AMBIENT_SNOW_PRICE = 150
export const TIME_SHIELD_PRICE = 140
export const ERROR_ABSORB_PRICE = 120
export const REVIVE_PRICE = 300

export const MAX_FREEZES = 2
export const MAX_BUFFS = 3

/** Otomatik Açma'nın tur başına açtığı hücre sayısı. */
export const OPENER_CELLS = 2
/** Hata Emniyeti'nin tur başına yuttuğu yanlış giriş sayısı. */
export const ERROR_ABSORB_USES = 2
/** Zaman Kalkanı'nın skor cezasından muaf tuttuğu süre (saniye). */
export const TIME_SHIELD_SECONDS = 60

const KEY = 'foxudoku-wallet-v1'
const UPDATED_KEY = 'foxudoku-wallet-updated-v1'

const DEFAULTS: Wallet = {
  coins: 0,
  spent: 0,
  freezes: 0,
  shields: 0,
  hints: 0,
  mults: 0,
  freeHints: 0,
  openers: 0,
  timeShields: 0,
  errorAbsorbs: 0,
  revives: 0,
  useShieldNext: false,
  useHintNext: false,
  useMultNext: false,
  useFreeHintNext: false,
  useOpenerNext: false,
  useTimeShieldNext: false,
  useErrorAbsorbNext: false,
  useReviveNext: false,
  goldUnlocked: false,
  roseUnlocked: false,
  ambientRain: false,
  ambientFire: false,
  ambientCafe: false,
  ambientStorm: false,
  ambientOcean: false,
  ambientForest: false,
  ambientLibrary: false,
  ambientSnow: false,
  ambientSelected: 'rain',
  stockUsed: {},
  freezeLog: {},
  ownedAccessories: {},
  equipped: emptyEquipped(),
  equippedUpdatedAt: 0,
  armedUpdatedAt: 0,
  grantedAchievements: {},
  chestsOpened: 0,
}

export function loadWallet(): Wallet {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULTS, equipped: emptyEquipped() }
    // parseWallet ile normalize edilir: eski sürümlerden kalan artık alanlar
    // ve bozuk değerler temizlenir (ayarlardaki yaklaşımın aynısı).
    return parseWallet(JSON.parse(raw))
  } catch {
    return { ...DEFAULTS, equipped: emptyEquipped() }
  }
}

export function saveWallet(w: Wallet) {
  try {
    localStorage.setItem(KEY, JSON.stringify(w))
    // Birleştirme kuralları alan bazlı olduğu için damga yalnızca teşhis amaçlı tutulur.
    localStorage.setItem(UPDATED_KEY, String(Date.now()))
  } catch {
    /* yoksay */
  }
}

// Elde olan aksesuarları güvenli biçimde okur (yalnızca katalogdaki id'ler, yalnızca true).
export function parseOwnedAccessories(raw: unknown): Record<string, true> {
  const out: Record<string, true> = {}
  if (raw && typeof raw === 'object') {
    for (const id of WEARABLE_IDS) {
      if ((raw as Record<string, unknown>)[id] === true) out[id] = true
    }
  }
  return out
}

function parseStockUsed(raw: unknown): Partial<Record<StockKey, number>> {
  const out: Partial<Record<StockKey, number>> = {}
  if (!raw || typeof raw !== 'object') return out
  const r = raw as Record<string, unknown>
  for (const k of STOCK_KEYS) {
    const n = r[k]
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[k] = Math.floor(n)
  }
  return out
}

// Buluttan gelen ham veriyi güvenli bir Wallet'a çevirir (eksik/bozuk alanlara dayanıklı).
export function parseWallet(raw: unknown): Wallet {
  const v = (raw ?? {}) as Partial<Wallet>
  const s = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0)
  const b = (x: unknown) => x === true
  const owned = parseOwnedAccessories(v.ownedAccessories)
  // Eski (stockUsed alanı olmayan) cüzdanlar: dondurma kaydı bulut birleşmesi
  // hatası yüzünden güvenilmez durumdaydı; göçte temizlenir.
  const legacy = v.stockUsed === undefined
  const wallet: Wallet = {
    coins: s(v.coins),
    spent: s(v.spent),
    stockUsed: parseStockUsed(v.stockUsed),
    freezes: s(v.freezes),
    shields: s(v.shields),
    hints: s(v.hints),
    mults: s(v.mults),
    freeHints: s(v.freeHints),
    openers: s(v.openers),
    timeShields: s(v.timeShields),
    errorAbsorbs: s(v.errorAbsorbs),
    revives: s(v.revives),
    useShieldNext: b(v.useShieldNext),
    useHintNext: b(v.useHintNext),
    useMultNext: b(v.useMultNext),
    useFreeHintNext: b(v.useFreeHintNext),
    useOpenerNext: b(v.useOpenerNext),
    useTimeShieldNext: b(v.useTimeShieldNext),
    useErrorAbsorbNext: b(v.useErrorAbsorbNext),
    useReviveNext: b(v.useReviveNext),
    goldUnlocked: b(v.goldUnlocked),
    roseUnlocked: b(v.roseUnlocked),
    ambientRain: b(v.ambientRain),
    ambientFire: b(v.ambientFire),
    ambientCafe: b(v.ambientCafe),
    ambientStorm: b(v.ambientStorm),
    ambientOcean: b(v.ambientOcean),
    ambientForest: b(v.ambientForest),
    ambientLibrary: b(v.ambientLibrary),
    ambientSnow: b(v.ambientSnow),
    ambientSelected: 'rain',
    freezeLog: !legacy && typeof v.freezeLog === 'object' && v.freezeLog ? { ...(v.freezeLog as Record<string, true>) } : {},
    ownedAccessories: owned,
    equipped: sanitizeEquipped(v.equipped as Partial<Record<AccessorySlot, string | null>> | undefined, owned),
    equippedUpdatedAt: s(v.equippedUpdatedAt),
    armedUpdatedAt: s(v.armedUpdatedAt),
    grantedAchievements:
      v.grantedAchievements && typeof v.grantedAchievements === 'object'
        ? Object.fromEntries(Object.entries(v.grantedAchievements).filter(([, x]) => x === true)) as Record<string, true>
        : {},
    chestsOpened: s(v.chestsOpened),
  }
  // Seçili ses yalnızca gerçekten sahip olunan bir ses olabilir.
  const selected = v.ambientSelected
  wallet.ambientSelected =
    typeof selected === 'string' && AMBIENT_KINDS.includes(selected as AmbientKind) && ownsAmbient(wallet, selected as AmbientKind)
      ? (selected as AmbientKind)
      : 'rain'
  return wallet
}

// İki cihazın cüzdanını birleştirir. Kural: hiçbir kazanım kaybolmaz, hiçbir
// harcama geri gelmez.
//   - para: kazanılan (coins + spent) ve harcanan (spent) ayrı ayrı monoton
//     olduğu için ikisi de max ile birleşir → coins = kazanılan - harcanan
//   - stoklar: en yüksek değer kazanır (max)
//   - kilitler: biri açtıysa açık kalır (OR)
//   - dondurma kaydı: iki günlüğün birleşimi
//   - aksesuarlar: iki cihazın sahip oldukları birleşimi (OR) — hiçbiri kaybolmaz
//   - giysi: "son değiştiren kazanır" (equippedUpdatedAt damgası; ayarlardaki gibi)
export function mergeWallets(a: Wallet, b: Wallet): Wallet {
  const max = (x: number, y: number) => Math.max(x, y)
  // Harcamalar geri gelmesin: kazanç da harcama da yalnızca artan sayaçlardır.
  const spent = max(a.spent, b.spent)
  const earned = max(a.coins + a.spent, b.coins + b.spent)
  const coins = Math.max(0, earned - spent)
  // Stoklar için de aynı kural: elde edilen = stok + tüketilen (ikisi de monoton).
  // Aksi hâlde tüketilen dondurma/güçlendirici eski bulut kopyasından geri geliyordu.
  const stockUsed: Partial<Record<StockKey, number>> = {}
  const mergeStock = (key: StockKey, cap: number): number => {
    const usedA = a.stockUsed?.[key] ?? 0
    const usedB = b.stockUsed?.[key] ?? 0
    const used = max(usedA, usedB)
    if (used > 0) stockUsed[key] = used
    const earnedStock = max(a[key] + usedA, b[key] + usedB)
    return Math.min(Math.max(0, earnedStock - used), cap)
  }
  const ownedAccessories = { ...a.ownedAccessories, ...b.ownedAccessories }
  const newerEquipped = b.equippedUpdatedAt > a.equippedUpdatedAt ? b : a
  // Silahlanma bayrakları: damgası yeni olan kazanır; damgalar eşitse (eski
  // sürüm cüzdanları) geriye dönük uyum için OR.
  const armedSource = b.armedUpdatedAt > a.armedUpdatedAt ? b : b.armedUpdatedAt < a.armedUpdatedAt ? a : null
  const armed = (key: 'useShieldNext' | 'useHintNext' | 'useMultNext' | 'useFreeHintNext' | 'useOpenerNext' | 'useTimeShieldNext' | 'useErrorAbsorbNext' | 'useReviveNext'): boolean =>
    armedSource ? armedSource[key] : a[key] || b[key]
  const merged: Wallet = {
    coins,
    spent,
    stockUsed,
    freezes: mergeStock('freezes', MAX_FREEZES),
    shields: mergeStock('shields', MAX_BUFFS),
    hints: mergeStock('hints', MAX_BUFFS),
    mults: mergeStock('mults', MAX_BUFFS),
    freeHints: mergeStock('freeHints', MAX_BUFFS),
    openers: mergeStock('openers', MAX_BUFFS),
    timeShields: mergeStock('timeShields', MAX_BUFFS),
    errorAbsorbs: mergeStock('errorAbsorbs', MAX_BUFFS),
    revives: mergeStock('revives', MAX_BUFFS),
    useShieldNext: armed('useShieldNext'),
    useHintNext: armed('useHintNext'),
    useMultNext: armed('useMultNext'),
    useFreeHintNext: armed('useFreeHintNext'),
    useOpenerNext: armed('useOpenerNext'),
    useTimeShieldNext: armed('useTimeShieldNext'),
    useErrorAbsorbNext: armed('useErrorAbsorbNext'),
    useReviveNext: armed('useReviveNext'),
    goldUnlocked: a.goldUnlocked || b.goldUnlocked,
    roseUnlocked: a.roseUnlocked || b.roseUnlocked,
    ambientRain: a.ambientRain || b.ambientRain,
    ambientFire: a.ambientFire || b.ambientFire,
    ambientCafe: a.ambientCafe || b.ambientCafe,
    ambientStorm: a.ambientStorm || b.ambientStorm,
    ambientOcean: a.ambientOcean || b.ambientOcean,
    ambientForest: a.ambientForest || b.ambientForest,
    ambientLibrary: a.ambientLibrary || b.ambientLibrary,
    ambientSnow: a.ambientSnow || b.ambientSnow,
    // Seçim: bu cihazınki geçerliyse o, değilse diğeri, o da değilse yağmur.
    ambientSelected: 'rain',
    freezeLog: { ...a.freezeLog, ...b.freezeLog },
    ownedAccessories,
    equipped: sanitizeEquipped(newerEquipped.equipped, ownedAccessories),
    equippedUpdatedAt: newerEquipped.equippedUpdatedAt,
    armedUpdatedAt: armedSource ? armedSource.armedUpdatedAt : Math.max(a.armedUpdatedAt, b.armedUpdatedAt),
    grantedAchievements: { ...a.grantedAchievements, ...b.grantedAchievements },
    chestsOpened: Math.max(a.chestsOpened ?? 0, b.chestsOpened ?? 0),
  }
  // Stoğu kalmayan "sonraki oyunda kullan" bayrağını temizle
  if (merged.shields === 0) merged.useShieldNext = false
  if (merged.hints === 0) merged.useHintNext = false
  if (merged.mults === 0) merged.useMultNext = false
  if (merged.freeHints === 0) merged.useFreeHintNext = false
  if (merged.openers === 0) merged.useOpenerNext = false
  if (merged.timeShields === 0) merged.useTimeShieldNext = false
  if (merged.errorAbsorbs === 0) merged.useErrorAbsorbNext = false
  if (merged.revives === 0) merged.useReviveNext = false
  merged.ambientSelected = ownsAmbient(a, a.ambientSelected)
    ? a.ambientSelected
    : ownsAmbient(b, b.ambientSelected)
      ? b.ambientSelected
      : 'rain'
  return merged
}

// Oyun bitiminde para kazandır (skora dokunmaz).
// Yalnızca ÇÖZEREK kazanılan oyun para verir (10 + skor/100). Kayıp, beraberlik
// ve hükmen sonuçlar 0'dır: solo ile düello/ortak çözüm aynı kuralı paylaşır ve
// hızlı kaybedip para biriktirme (çiftçilik) kapalıdır.
export function earnForGame(won: boolean, score: number): Wallet {
  const w = loadWallet()
  if (won) w.coins += 10 + Math.floor(score / 100)
  saveWallet(w)
  return w
}

/**
 * Para ekle (günlük giriş ödülü gibi kazançlar). `spent` değişmez:
 * bulut birleşmesinde kazanç = coins + spent olduğundan para doğru birleşir.
 */
export function addCoins(amount: number): Wallet {
  const w = loadWallet()
  const n = Math.floor(amount)
  if (!Number.isFinite(n) || n <= 0) return w
  w.coins += n
  saveWallet(w)
  return w
}

/**
 * Hediye olarak güçlendirici verir — para harcamaz, stok üst sınırını aşmaz.
 * `spent` artmadığı için bulut birleşmesinde "satın alınmış" sayılmaz; doğru.
 */
export function grantBuff(kind: BuffKind, amount = 1): Wallet {
  const w = loadWallet()
  let left = Math.max(0, Math.floor(amount))
  while (left > 0 && w[STOCK_KEY[kind]] < MAX_BUFFS) {
    w[STOCK_KEY[kind]] += 1
    left -= 1
  }
  saveWallet(w)
  return w
}

/** Hediye olarak aksesuar verir (satın alınmış sayılır, giydirilmez). */
export function grantAccessory(id: string): Wallet {
  const w = loadWallet()
  const acc = accessoryById(id) ?? (CHEST_COSMETIC_IDS.includes(id) ? { id, slot: 'aura' as const, price: 0 } : undefined)
  if (!acc || w.ownedAccessories[id]) return w
  w.ownedAccessories = { ...w.ownedAccessories, [id]: true }
  saveWallet(w)
  return w
}

/** Hediye olarak tema verir. */
export function grantTheme(kind: 'gold' | 'rose'): Wallet {
  const w = loadWallet()
  if (kind === 'gold') w.goldUnlocked = true
  else w.roseUnlocked = true
  saveWallet(w)
  return w
}

export type ShopItem = 'freeze' | 'shield' | 'hint' | 'mult' | 'freehint' | 'opener' | 'timeShield' | 'errorAbsorb' | 'revive' | 'gold' | 'rose' | 'ambientFire' | 'ambientCafe' | 'ambientStorm' | 'ambientOcean' | 'ambientForest' | 'ambientLibrary' | 'ambientSnow'

export function buyItem(item: ShopItem): Wallet {
  const w = loadWallet()
  const beforeCoins = w.coins
  if (item === 'freeze' && w.coins >= FREEZE_PRICE && w.freezes < MAX_FREEZES) {
    w.coins -= FREEZE_PRICE
    w.freezes += 1
  } else if (item === 'shield' && w.coins >= SHIELD_PRICE && w.shields < MAX_BUFFS) {
    w.coins -= SHIELD_PRICE
    w.shields += 1
  } else if (item === 'hint' && w.coins >= HINT_PRICE && w.hints < MAX_BUFFS) {
    w.coins -= HINT_PRICE
    w.hints += 1
  } else if (item === 'mult' && w.coins >= MULT_PRICE && w.mults < MAX_BUFFS) {
    w.coins -= MULT_PRICE
    w.mults += 1
  } else if (item === 'freehint' && w.coins >= FREEHINT_PRICE && w.freeHints < MAX_BUFFS) {
    w.coins -= FREEHINT_PRICE
    w.freeHints += 1
  } else if (item === 'opener' && w.coins >= OPENER_PRICE && w.openers < MAX_BUFFS) {
    w.coins -= OPENER_PRICE
    w.openers += 1
  } else if (item === 'timeShield' && w.coins >= TIME_SHIELD_PRICE && w.timeShields < MAX_BUFFS) {
    w.coins -= TIME_SHIELD_PRICE
    w.timeShields += 1
  } else if (item === 'errorAbsorb' && w.coins >= ERROR_ABSORB_PRICE && w.errorAbsorbs < MAX_BUFFS) {
    w.coins -= ERROR_ABSORB_PRICE
    w.errorAbsorbs += 1
  } else if (item === 'revive' && w.coins >= REVIVE_PRICE && w.revives < MAX_BUFFS) {
    w.coins -= REVIVE_PRICE
    w.revives += 1
  } else if (item === 'gold' && w.coins >= GOLD_PRICE && !w.goldUnlocked) {
    w.coins -= GOLD_PRICE
    w.goldUnlocked = true
  } else if (item === 'rose' && w.coins >= ROSE_PRICE && !w.roseUnlocked) {
    w.coins -= ROSE_PRICE
    w.roseUnlocked = true
  } else if (item === 'ambientFire' && w.coins >= AMBIENT_FIRE_PRICE && !w.ambientFire) {
    w.coins -= AMBIENT_FIRE_PRICE
    w.ambientFire = true
    w.ambientSelected = 'fire'
  } else if (item === 'ambientCafe' && w.coins >= AMBIENT_CAFE_PRICE && !w.ambientCafe) {
    w.coins -= AMBIENT_CAFE_PRICE
    w.ambientCafe = true
    w.ambientSelected = 'cafe'
  } else if (item === 'ambientStorm' && w.coins >= AMBIENT_STORM_PRICE && !w.ambientStorm) {
    w.coins -= AMBIENT_STORM_PRICE
    w.ambientStorm = true
    w.ambientSelected = 'storm'
  } else if (item === 'ambientOcean' && w.coins >= AMBIENT_OCEAN_PRICE && !w.ambientOcean) {
    w.coins -= AMBIENT_OCEAN_PRICE
    w.ambientOcean = true
    w.ambientSelected = 'ocean'
  } else if (item === 'ambientForest' && w.coins >= AMBIENT_FOREST_PRICE && !w.ambientForest) {
    w.coins -= AMBIENT_FOREST_PRICE
    w.ambientForest = true
    w.ambientSelected = 'forest'
  } else if (item === 'ambientLibrary' && w.coins >= AMBIENT_LIBRARY_PRICE && !w.ambientLibrary) {
    w.coins -= AMBIENT_LIBRARY_PRICE
    w.ambientLibrary = true
    w.ambientSelected = 'library'
  } else if (item === 'ambientSnow' && w.coins >= AMBIENT_SNOW_PRICE && !w.ambientSnow) {
    w.coins -= AMBIENT_SNOW_PRICE
    w.ambientSnow = true
    w.ambientSelected = 'snow'
  }
  // Harcama toplamı: bulut birleştirmesinde paranın geri gelmesini engeller.
  if (w.coins < beforeCoins) w.spent += beforeCoins - w.coins
  saveWallet(w)
  return w
}

// ── Tilki aksesuarları (giydirme) ──────────────────────────────────────────

export function ownsAccessory(w: Wallet, id: string): boolean {
  return w.ownedAccessories[id] === true
}

/** Aksesuar satın alır. Yeterli para yoksa / zaten alınmışsa hiçbir şey değişmez.
 *  Satın alınca aksesuar hemen giydirilir (kullanıcı niyeti bu yönde). */
export function buyAccessory(id: string): Wallet {
  const w = loadWallet()
  const acc = accessoryById(id)
  if (!acc || w.ownedAccessories[id] || w.coins < acc.price) return w
  w.coins -= acc.price
  w.spent += acc.price
  w.ownedAccessories = { ...w.ownedAccessories, [id]: true }
  w.equipped = { ...w.equipped, [acc.slot]: id }
  w.equippedUpdatedAt = Date.now()
  saveWallet(w)
  return w
}

/** Bir slota aksesuar takar (id = null ise çıkarır). Elde olmayan/geçersiz id yok sayılır. */
export function setEquipped(slot: AccessorySlot, id: string | null): Wallet {
  const w = loadWallet()
  if (id !== null) {
    const acc = accessoryById(id)
    if (!acc || acc.slot !== slot || !w.ownedAccessories[id]) return w
  }
  if (w.equipped[slot] === id) return w
  w.equipped = { ...w.equipped, [slot]: id }
  w.equippedUpdatedAt = Date.now()
  saveWallet(w)
  return w
}

export type BuffKind = 'shield' | 'hint' | 'mult' | 'freehint' | 'opener' | 'timeShield' | 'errorAbsorb' | 'revive'

const NEXT_KEY: Record<BuffKind, 'useShieldNext' | 'useHintNext' | 'useMultNext' | 'useFreeHintNext' | 'useOpenerNext' | 'useTimeShieldNext' | 'useErrorAbsorbNext' | 'useReviveNext'> = {
  shield: 'useShieldNext',
  hint: 'useHintNext',
  mult: 'useMultNext',
  freehint: 'useFreeHintNext',
  opener: 'useOpenerNext',
  timeShield: 'useTimeShieldNext',
  errorAbsorb: 'useErrorAbsorbNext',
  revive: 'useReviveNext',
}

const STOCK_KEY: Record<BuffKind, 'shields' | 'hints' | 'mults' | 'freeHints' | 'openers' | 'timeShields' | 'errorAbsorbs' | 'revives'> = {
  shield: 'shields',
  hint: 'hints',
  mult: 'mults',
  freehint: 'freeHints',
  opener: 'openers',
  timeShield: 'timeShields',
  errorAbsorb: 'errorAbsorbs',
  revive: 'revives',
}

export function setNextUse(kind: BuffKind, value: boolean): Wallet {
  const w = loadWallet()
  w[NEXT_KEY[kind]] = value && w[STOCK_KEY[kind]] > 0
  w.armedUpdatedAt = Date.now()
  saveWallet(w)
  return w
}

// Sonraki oyun için kuşanmış güçlendirmeleri harca
export interface RoundBuffs {
  mistakeLimit: number
  hintsStart: number
  scoreMult: number
  freeHints: number
  opener: boolean
  /** Turun ilk 60 saniyesi skor cezasından muaf mı? */
  timeShield: boolean
  /** Bu turda hata sayılmayacak yanlış giriş sayısı. */
  errorAbsorb: number
  /** Bu turda kaç kez "ikinci şans" var. */
  revives: number
}

/**
 * Tur başına güçlendirmeleri harcar.
 * `consume = false` iken hiçbir şey harcamaz, yalnızca varsayılanları döner
 * (uygulama açılışında kendi kendine kurulan tur için kullanılır).
 */
export function consumeBuffs(consume = true): RoundBuffs {
  if (!consume) {
    return { mistakeLimit: 3, hintsStart: 3, scoreMult: 1, freeHints: 0, opener: false, timeShield: false, errorAbsorb: 0, revives: 0 }
  }
  const w = loadWallet()
  let mistakeLimit = 3
  let hintsStart = 3
  let scoreMult = 1
  let freeHints = 0
  let opener = false
  let timeShield = false
  let errorAbsorb = 0
  let revives = 0
  let changed = false
  const take = (kind: BuffKind) => {
    if (w[NEXT_KEY[kind]] && w[STOCK_KEY[kind]] > 0) {
      const stockKey = STOCK_KEY[kind]
      w[stockKey] -= 1
      w.stockUsed = { ...w.stockUsed, [stockKey]: (w.stockUsed?.[stockKey] ?? 0) + 1 }
      w[NEXT_KEY[kind]] = false
      // Bayrağın kapandığı an: buluttaki eski `true` kopya birleşmede geri gelmesin.
      w.armedUpdatedAt = Date.now()
      changed = true
      return true
    }
    return false
  }
  if (take('shield')) mistakeLimit = 4
  if (take('hint')) hintsStart = 4
  if (take('mult')) scoreMult = 1.5
  if (take('freehint')) freeHints = 1
  if (take('opener')) opener = true
  if (take('timeShield')) timeShield = true
  if (take('errorAbsorb')) errorAbsorb = ERROR_ABSORB_USES
  if (take('revive')) revives = 1
  if (changed) saveWallet(w)
  return { mistakeLimit, hintsStart, scoreMult, freeHints, opener, timeShield, errorAbsorb, revives }
}

function successfulDays(stats: GameStat[]): Set<number> {
  return new Set(
    stats
      .filter((s) => s.badge !== 'Başarısız' && s.score > 0)
      .map((s) => dayIndex(s.timestamp)),
  )
}

export interface StreakInfo {
  streak: number
  /** Dondurma tüketimi düşüldükten sonra kalan dondurma sayısı. */
  freezes: number
  /**
   * Seriyi kurtarmak için harcanması gereken günler (en yeniden eskiye).
   * Bu fonksiyon saf olduğu için cüzdana yazmaz; çağıran taraf
   * `consumeFreezes()` ile tek seferde uygular.
   */
  pendingFreezeDays: number[]
}

/**
 * Dondurma kullanan seri hesabı — SAF fonksiyon.
 * Verilen istatistik ve cüzdana göre seriyi hesaplar; hiçbir yere yazmaz.
 * Aynı girdi her zaman aynı sonucu verir (render sırasında güvenle çağrılabilir).
 */
export function resolveStreak(stats: GameStat[], wallet: Wallet): StreakInfo {
  const w = wallet
  const days = successfulDays(stats)
  if (days.size === 0) return { streak: 0, freezes: w.freezes, pendingFreezeDays: [] }
  const today = todayIndex()
  const log = w.freezeLog
  // Seri yalnızca gerçekten oynanan (başarılı) günlerden sayılır. Dondurulan günler
  // sayıyı artırmaz; sadece aradaki boşluğu köprüleyip serinin sıfırlanmasını önler.
  const played = [...days].filter((d) => d <= today).sort((a, b) => b - a)
  if (played.length === 0) return { streak: 0, freezes: w.freezes, pendingFreezeDays: [] }

  let freezes = w.freezes
  const pending: number[] = []

  // [from..to] aralığındaki oynanmamış günleri kayıtlı/kullanılabilir dondurmalarla
  // köprülemeye çalışır. Yetmezse hiçbir şey harcamaz ve false döner.
  const bridge = (from: number, to: number): boolean => {
    if (from > to) return true
    const need: number[] = []
    for (let d = to; d >= from; d--) {
      if (!log[d]) need.push(d)
    }
    if (need.length > freezes) return false
    freezes -= need.length
    pending.push(...need)
    return true
  }

  const latest = played[0]!
  // Bugün henüz oynanmadıysa seri dünden devam ediyor sayılır; bugünü kapatmak gerekmez.
  // En son oynanan günden düne kadar olan boşluk köprülenemiyorsa seri bitmiştir.
  const anchor = today - 1
  if (latest < anchor && !bridge(latest + 1, anchor)) {
    return { streak: 0, freezes: w.freezes, pendingFreezeDays: [] }
  }

  let streak = 1
  let prev = latest
  for (let i = 1; i < played.length; i++) {
    const d = played[i]!
    if (!bridge(d + 1, prev - 1)) break
    streak++
    prev = d
  }
  return { streak, freezes, pendingFreezeDays: pending }
}

/**
 * `resolveStreak`in bildirdiği günleri dondurma stoğundan düşer ve kaydeder.
 * Aynı gün iki kez düşülmez (freezeLog) — yeniden çalıştırmak güvenlidir.
 */
export function consumeFreezes(days: number[]): Wallet {
  const w = loadWallet()
  if (days.length === 0) return w
  const log = { ...w.freezeLog }
  let freezes = w.freezes
  let used = w.stockUsed?.freezes ?? 0
  let changed = false
  for (const d of days) {
    if (log[d] || freezes <= 0) continue
    freezes--
    used++
    log[d] = true
    changed = true
  }
  if (!changed) return w
  const next: Wallet = { ...w, freezes, freezeLog: log, stockUsed: { ...w.stockUsed, freezes: used } }
  saveWallet(next)
  return next
}

/** Oyun sırasında çalınacak ortam sesini seçer (yalnızca sahip olunan sesler). */
export function selectAmbient(kind: AmbientKind): Wallet {
  const w = loadWallet()
  if (!ownsAmbient(w, kind) || w.ambientSelected === kind) return w
  const next: Wallet = { ...w, ambientSelected: kind }
  saveWallet(next)
  return next
}

/**
 * Başarım ödülü: verilen id'lerden daha önce ödenmemiş olanlar için para ekler.
 * Yeni ödenen toplamı döner (0 ise cüzdan değişmez).
 */
export function claimAchievementRewards(
  ids: string[],
  rewardOf: (id: string) => number,
): { wallet: Wallet; coins: number } {
  const w = loadWallet()
  let coins = 0
  const granted = { ...w.grantedAchievements }
  for (const id of ids) {
    if (granted[id]) continue
    const n = Math.max(0, Math.floor(rewardOf(id)))
    if (n <= 0) continue
    granted[id] = true
    coins += n
  }
  if (coins <= 0) return { wallet: w, coins: 0 }
  const next: Wallet = { ...w, coins: w.coins + coins, grantedAchievements: granted }
  saveWallet(next)
  return { wallet: next, coins }
}
