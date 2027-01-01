import { beforeEach, describe, expect, it } from 'vitest'
import { CHEST_COSMETICS, CHEST_PRICE, openChest } from './chest'
import { loadWallet, parseWallet, saveWallet } from './wallet'

beforeEach(() => {
  localStorage.clear()
})

const seq = (values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]!
}

describe('Efsane Sandığı', () => {
  it('yetersiz parayla açılmaz', () => {
    saveWallet(parseWallet({ coins: CHEST_PRICE - 1 }))
    const res = openChest()
    expect(res).toBeNull()
    expect(loadWallet().coins).toBe(CHEST_PRICE - 1)
  })

  it('açılışta 250 coin düşer, spent artar, açılan sayısı artar', () => {
    saveWallet(parseWallet({ coins: 1000, spent: 0 }))
    const res = openChest(seq([0.9, 0.99]))
    expect(res).not.toBeNull()
    const w = loadWallet()
    expect(w.spent).toBe(CHEST_PRICE)
    expect(w.chestsOpened).toBe(1)
    // nakit ya da buff çıktı; para 250'den fazla azalmamış olmalı (ödül eklendi)
    expect(res!.wallet.coins).toBeGreaterThanOrEqual(1000 - CHEST_PRICE)
  })

  it('ilk iki sandıkta kalıcı kozmetik garanti', () => {
    saveWallet(parseWallet({ coins: 5000 }))
    const r1 = openChest(seq([0.99, 0.99]))
    const r2 = openChest(seq([0.99, 0.99]))
    expect(r1!.reward.kind).toBe('cosmetic')
    expect(r2!.reward.kind).toBe('cosmetic')
    expect(r1!.reward.kind === 'cosmetic' && r2!.reward.kind === 'cosmetic' && r1!.reward.id !== r2!.reward.id).toBe(true)
    expect(Object.keys(loadWallet().ownedAccessories).length).toBe(2)
  })

  it('tüm kozmetikler eldeyse kozmetik yerine nakit/güçlendirici gelir', () => {
    const owned = Object.fromEntries(CHEST_COSMETICS.map((c) => [c.id, true]))
    saveWallet(parseWallet({ coins: 1000, ownedAccessories: owned, chestsOpened: 5 }))
    const r = openChest(seq([0.1, 0.1]))
    expect(r!.reward.kind).toBe('coins')
  })

  it('stok doluyken en pahalı güçlendirici bile sandık fiyatından fazla para vermez', () => {
    const owned = Object.fromEntries(CHEST_COSMETICS.map((c) => [c.id, true]))
    saveWallet(
      parseWallet({
        coins: 1000,
        ownedAccessories: owned,
        chestsOpened: 5,
        shields: 3, hints: 3, mults: 3, freeHints: 3, openers: 3, timeShields: 3, errorAbsorbs: 3, revives: 3,
      }),
    )
    // rng: 0.6 → nakit değil güçlendirici havuzu; 0.99 → İkinci Şans (stok dolu)
    const r = openChest(seq([0.6, 0.99]))
    expect(r!.reward).toEqual({ kind: 'coins', amount: CHEST_PRICE })
    expect(loadWallet().coins).toBe(1000) // 250 ödedi, 250 geri aldı: kâr yok
  })
})
