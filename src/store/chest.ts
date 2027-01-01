// Efsane Sandığı — biriken tilki parasının tekrar tekrar harcanacağı yer.
//
// 250 coin = 1 sandık. İçinden çıkanlar:
//   • nakit (100–450 coin; ortalaması ~200 → hafif negatif beklenen değer, "kumar" değil kumbara)
//   • güçlendirici paketi (2–5 adet, hepsi doluysa paraya çevrilir)
//   • kalıcı özel kozmetikler ("Yıldız Tozu" auraları, "Altın Tilki" taç+aura)
// İlk 2 sandıkta mutlaka bir kalıcı kozmetik çıkar (koleksiyon hemen başlasın).
import { loadWallet, saveWallet, type BuffKind, type Wallet } from './wallet'
import { CHEST_COSMETICS as CHEST_DEFS } from '../domain/accessories'

export const CHEST_PRICE = 250
export const CHEST_OPEN_COUNT = 3

export interface ChestCosmetic {
  id: string
  /** Hangi slota takılır (giydirme ekranından seçilebilir). */
  slot: 'hat' | 'aura'
  /** Mağazada görünen fiyatı olmasa da nadirlik etiketi için "değer". */
  value: number
}

/** Sandığa özel kalıcı kozmetikler. Anahtarlar cüzdandaki `ownedAccessories`te tutulur. */
const COSMETIC_VALUES: Record<string, number> = {
  hatStar: 600,
  hatGoldenFox: 900,
  auraStardust: 650,
  auraGalaxy: 800,
  auraGolden: 1000,
}
export const CHEST_COSMETICS: ChestCosmetic[] = CHEST_DEFS.map((c) => ({
  id: c.id,
  slot: c.slot as 'hat' | 'aura',
  value: COSMETIC_VALUES[c.id] ?? 500,
}))

export const CHEST_COSMETIC_IDS = CHEST_COSMETICS.map((c) => c.id)

export type ChestReward =
  | { kind: 'coins'; amount: number }
  | { kind: 'buff'; id: BuffKind; amount: number }
  | { kind: 'cosmetic'; id: string }

export interface ChestOpenResult {
  reward: ChestReward
  wallet: Wallet
}

const COIN_POOL: { amount: number; weight: number }[] = [
  { amount: 100, weight: 30 },
  { amount: 150, weight: 25 },
  { amount: 200, weight: 20 },
  { amount: 300, weight: 15 },
  { amount: 450, weight: 10 },
]
const BUFF_POOL: { id: BuffKind; amount: number; weight: number }[] = [
  { id: 'shield', amount: 2, weight: 18 },
  { id: 'hint', amount: 2, weight: 16 },
  { id: 'freehint', amount: 2, weight: 14 },
  { id: 'opener', amount: 2, weight: 14 },
  { id: 'timeShield', amount: 1, weight: 12 },
  { id: 'errorAbsorb', amount: 2, weight: 12 },
  { id: 'mult', amount: 2, weight: 10 },
  { id: 'revive', amount: 1, weight: 6 },
]
const COSMETIC_WEIGHT: Record<string, number> = {
  hatStar: 6,
  auraStardust: 6,
  auraGalaxy: 4,
  auraGolden: 3,
  hatGoldenFox: 3,
}

function pickWeighted<T extends { weight: number }>(items: T[], rng: () => number): T {
  const total = items.reduce((t, i) => t + i.weight, 0)
  let r = rng() * total
  for (const it of items) {
    r -= it.weight
    if (r <= 0) return it
  }
  return items[items.length - 1]!
}

function buffValue(id: BuffKind): number {
  switch (id) {
    case 'shield': return 60
    case 'hint': return 40
    case 'freehint': return 80
    case 'opener': return 50
    case 'timeShield': return 140
    case 'errorAbsorb': return 120
    case 'mult': return 100
    case 'revive': return 300
  }
}

/**
 * Bir sandık açar: cüzdanı okur, günceller, kaydeder ve sonucu döner.
 * Harcama `spent` sayacına yazılır → bulut birleşmesinde para geri gelmez.
 */
export function openChest(rng: () => number = Math.random): ChestOpenResult | null {
  let reward: ChestReward | null = null
  const apply = (mutate: (w: Wallet) => Wallet): Wallet => {
    const saved = mutate(loadWallet())
    saveWallet(saved)
    return saved
  }
  const wallet = apply((w) => {
    if (w.coins < CHEST_PRICE) return w
    const next: Wallet = { ...w, coins: w.coins - CHEST_PRICE, spent: w.spent + CHEST_PRICE }
    const opened = next.chestsOpened ?? 0
    next.chestsOpened = opened + 1
    // Elde olmayan kalıcı kozmetikler
    const missing = CHEST_COSMETICS.filter((c) => !next.ownedAccessories[c.id])
    const forceCosmetic = missing.length > 0 && opened < 2
    const cosmeticChance = missing.length > 0 ? 0.28 : 0
    const pickedCosmetic =
      missing.length > 0 && (forceCosmetic || rng() < cosmeticChance)
        ? pickWeighted(
            missing.map((c) => ({ ...c, weight: COSMETIC_WEIGHT[c.id] ?? 2 })),
            rng,
          )
        : null
    if (pickedCosmetic) {
      next.ownedAccessories = { ...next.ownedAccessories, [pickedCosmetic.id]: true }
      reward = { kind: 'cosmetic', id: pickedCosmetic.id }
      return next
    }
    const roll = rng()
    if (roll < 0.5) {
      const c = pickWeighted(COIN_POOL, rng)
      next.coins += c.amount
      reward = { kind: 'coins', amount: c.amount }
      return next
    }
    const b = pickWeighted(BUFF_POOL, rng)
    // Stok doluysa paraya çevir
    const granted = grantBuffOn(next, b.id, b.amount)
    if (granted.added > 0) {
      reward = { kind: 'buff', id: b.id, amount: granted.added }
    } else {
      // Stok doluysa paraya çevrilir; ancak nakit karşılığı asla sandık fiyatını
      // aşmaz. Aksi hâlde (ör. tüm stoklar doluyken İkinci Şans = 300 coin) her
      // açılışta kâr garantili olurdu — sandık kumbara olmalı, kazanç kapısı değil.
      const coins = Math.min(buffValue(b.id) * b.amount, CHEST_PRICE)
      next.coins += coins
      reward = { kind: 'coins', amount: coins }
    }
    return next
  })
  if (!reward) return null
  return { reward, wallet }
}

/** Cüzdan kopyasında güçlendirici ekler (stok sınırına kadar). */
function grantBuffOn(w: Wallet, id: BuffKind, amount: number): { added: number } {
  // grantBuff localStorage'dan okur; burada doğrudan cüzdan kopyasına uygularız.
  // STOCK_KEY eşlemesi wallet.ts ile aynı.
  const key = (
    {
      shield: 'shields',
      hint: 'hints',
      mult: 'mults',
      freehint: 'freeHints',
      opener: 'openers',
      timeShield: 'timeShields',
      errorAbsorb: 'errorAbsorbs',
      revive: 'revives',
    } as const
  )[id]
  let added = 0
  while (added < amount && w[key] < 3) {
    w[key] += 1
    added += 1
  }
  return { added }
}

/** Kullanılmayan kozmetik listesi (giydirme ekranı için). */
export function chestCosmeticById(id: string): ChestCosmetic | undefined {
  return CHEST_COSMETICS.find((c) => c.id === id)
}

