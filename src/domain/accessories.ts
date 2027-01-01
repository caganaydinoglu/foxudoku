// Tilki aksesuarları kataloğu (mağazada "giydirme").
//
// Slotlar FoxLogo içindeki katmanlara karşılık gelir:
//   aura    -> tilkinin arkasındaki hale / ışık halkası
//   hat     -> kafanın üstü (iki kulağın arası)
//   glasses -> gözlerin üstü
//   scarf   -> boyun / çene altı
//   earring -> kulakların alt ucu (küpe)
//
// Not: FoxLogo'nun orijinal tilki geometrisi değiştirilmez; aksesuarlar
// yalnızca onun üstüne (aura için arkasına) eklenen katmanlardır
// (bkz. components/AccessoryArt.tsx).
export type AccessorySlot = 'hat' | 'glasses' | 'scarf' | 'earring' | 'aura'

/** Nadirlik yalnızca fiyattan türetilir; ayrı alan tutmak tutarsızlık üretirdi. */
export type Rarity = 'common' | 'rare' | 'epic'

export interface Accessory {
  id: string
  slot: AccessorySlot
  /** Tilki parası cinsinden fiyat. */
  price: number
}

export const ACCESSORY_SLOTS: AccessorySlot[] = ['hat', 'glasses', 'scarf', 'earring', 'aura']

// Mevcut id'ler ve fiyatları KORUNUR: eski cüzdanlarda satın alınmış kayıtlar var.
export const ACCESSORIES: Accessory[] = [
  // Şapkalar
  { id: 'hatParty', slot: 'hat', price: 120 },
  { id: 'hatCap', slot: 'hat', price: 160 },
  { id: 'hatBeanie', slot: 'hat', price: 180 },
  { id: 'hatWizard', slot: 'hat', price: 350 },
  { id: 'hatCrown', slot: 'hat', price: 400 },
  // Gözlükler
  { id: 'glassesRound', slot: 'glasses', price: 100 },
  { id: 'glassesSun', slot: 'glasses', price: 150 },
  { id: 'glassesMonocle', slot: 'glasses', price: 180 },
  { id: 'glassesHeart', slot: 'glasses', price: 200 },
  // Atkılar
  { id: 'scarfRed', slot: 'scarf', price: 130 },
  { id: 'scarfTeal', slot: 'scarf', price: 130 },
  { id: 'scarfStriped', slot: 'scarf', price: 160 },
  { id: 'scarfGold', slot: 'scarf', price: 200 },
  // Küpeler
  { id: 'earringHoop', slot: 'earring', price: 90 },
  { id: 'earringStar', slot: 'earring', price: 140 },
  { id: 'earringDiamond', slot: 'earring', price: 260 },
  // Haleler
  { id: 'auraBubbles', slot: 'aura', price: 250 },
  { id: 'auraLeaf', slot: 'aura', price: 280 },
  { id: 'auraStars', slot: 'aura', price: 300 },
  { id: 'auraFlame', slot: 'aura', price: 350 },
]

export const ACCESSORY_IDS: string[] = ACCESSORIES.map((a) => a.id)

/** Sandıktan çıkan kalıcı kozmetikler (mağazada satılmaz; giydirmede görünür). */
export const CHEST_COSMETICS: { id: string; slot: AccessorySlot }[] = [
  { id: 'hatStar', slot: 'hat' },
  { id: 'hatGoldenFox', slot: 'hat' },
  { id: 'auraStardust', slot: 'aura' },
  { id: 'auraGalaxy', slot: 'aura' },
  { id: 'auraGolden', slot: 'aura' },
]
export const CHEST_COSMETIC_IDS: string[] = CHEST_COSMETICS.map((c) => c.id)
/** Cüzdanda giyilebilir tüm id'ler (mağaza + sandık). */
export const WEARABLE_IDS: string[] = [...ACCESSORY_IDS, ...CHEST_COSMETIC_IDS]

/** Fiyat → nadirlik: 150 altı yaygın, 300 altı nadir, üstü efsanevi. */
export function rarityOf(price: number): Rarity {
  if (price >= 300) return 'epic'
  if (price >= 150) return 'rare'
  return 'common'
}

export function accessoryRarity(a: Accessory): Rarity {
  return rarityOf(a.price)
}

export function accessoryById(id: string): Accessory | undefined {
  return ACCESSORIES.find((a) => a.id === id)
}

export function accessoriesBySlot(slot: AccessorySlot): Accessory[] {
  return ACCESSORIES.filter((a) => a.slot === slot)
}

/** Takılı aksesuarlar: her slot için bir aksesuar id'si ya da null (boş). */
export type Equipped = Record<AccessorySlot, string | null>

export function emptyEquipped(): Equipped {
  return { hat: null, glasses: null, scarf: null, earring: null, aura: null }
}

/**
 * Geçersiz / elde olmayan aksesuarları giysiden temizler.
 * (Slotu uyuşmayan ya da satın alınmamış bir id asla takılı kalmaz.)
 */
export function sanitizeEquipped(
  eq: Partial<Record<AccessorySlot, string | null>> | undefined,
  owned: Record<string, true>,
): Equipped {
  const out = emptyEquipped()
  for (const slot of ACCESSORY_SLOTS) {
    const id = eq?.[slot]
    if (!id) continue
    const acc = accessoryById(id)
    if (acc && acc.slot === slot && owned[id]) out[slot] = id
  }
  return out
}
