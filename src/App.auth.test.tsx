// REGRESYON: oturum aboneliği render başına yeniden kurulmamalı.
//
// Bir dönem subscribeAuth effect'i `resetAccountData`ya bağlıydı; o da her
// render'da yeniden üretilen `game` nesnesine bağlıydı. Sonuç: girişli
// kullanıcıda her render aboneliği tazeliyor, abonelik yeni bir kullanıcı
// nesnesiyle setUser çağırıyor, o da yeni render tetikliyordu → sonsuz döngü
// (Safari'de CPU %100, bellek GB'lara çıkıyordu; girişsizken tetiklenmiyordu).
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

let subscribeCalls = 0
/** syncMeta mock'unun döndüreceği sonuç (senkron testleri için ayarlanır). */
let metaResult: unknown = null

vi.mock('./store/firebase', () => ({
  isFirebaseConfigured: false,
  getFirestoreDb: async () => null,
  signInWithGoogle: async () => {
    throw new Error('test')
  },
  signOutUser: async () => {},
  // Gerçek subscribeAuth gibi: her abonelikte YENİ bir kullanıcı nesnesiyle
  // (onAuthStateChanged + refreshAuthProfile) geri çağırır.
  subscribeAuth: (cb: (u: unknown) => void) => {
    subscribeCalls++
    const id = window.setTimeout(
      () => cb({ uid: 'u1', displayName: 'Sına', email: 'sina@example.com', photoUrl: null }),
      0,
    )
    return () => window.clearTimeout(id)
  },
  syncMeta: async () => {
    if (!metaResult) throw new Error('test')
    return metaResult
  },
  syncWithCloud: async () => ({ merged: [], uploaded: 0, downloaded: 0 }),
  uploadStat: async () => {},
}))

// PWA güncelleme kancası (yalnızca tarayıcıda/service worker kaydı) testte gerekmez.
vi.mock('./store/pwaUpdate', () => ({
  initPwaUpdate: () => {},
  isUpdateReady: () => false,
  subscribeUpdate: () => () => {},
  applyUpdate: () => {},
}))

import App from './App'
import { parseWallet } from './store/wallet'
import { defaultSettings, loadSettings } from './store/settings'

beforeAll(() => {
  if (!window.matchMedia) {
    // jsdom'da matchMedia yok; App tema için kullanıyor.
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (q: string) => ({
        matches: false,
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
    })
  }
})

afterAll(() => {
  vi.restoreAllMocks()
})

describe('App oturum aboneliği', () => {
  it('girişli kullanıcıda bile render başına yeniden abone olmaz (sonsuz döngü yok)', async () => {
    localStorage.clear()
    localStorage.setItem('foxudoku-onboarded-v1', '1')
    subscribeCalls = 0
    const host = document.createElement('div')
    document.body.appendChild(host)

    await act(async () => {
      createRoot(host).render(<App />)
    })
    // Abonelik callback'leri ve etkileri oturana kadar birkaç tur bekle.
    for (let i = 0; i < 10; i++) {
      await act(async () => {
        await new Promise((r) => window.setTimeout(r, 20))
      })
    }

    // Eski hatada bu sayı onlarca/yüzlerce olurdu (her render bir abonelik).
    expect(subscribeCalls).toBe(1)
    host.remove()
  })

  it('buluttaki ayarlar yeniyse bu cihaza UYGULANIR; yerel değişiklik damgası ilerlemez', async () => {
    localStorage.clear()
    localStorage.setItem('foxudoku-onboarded-v1', '1')
    localStorage.setItem('foxudoku-settings-v1', JSON.stringify({ ...defaultSettings, themeMode: 'DARK', relaxationMode: false }))
    localStorage.setItem('foxudoku-settings-updated-v1', '1000')
    metaResult = {
      wallet: parseWallet({ coins: 5 }),
      // Bulut: başka cihazda değiştirilmiş ayarlar (daha yeni damga → syncMeta adopted dedi)
      settings: { ...defaultSettings, themeMode: 'LIGHT', relaxationMode: true },
      settingsAdopted: true,
      walletAdopted: true,
      walletChanged: false,
    }
    subscribeCalls = 0
    const host = document.createElement('div')
    document.body.appendChild(host)
    await act(async () => {
      createRoot(host).render(<App />)
    })
    for (let i = 0; i < 15; i++) {
      await act(async () => {
        await new Promise((r) => window.setTimeout(r, 20))
      })
    }
    metaResult = null
    const applied = loadSettings()
    expect(applied.themeMode).toBe('LIGHT')
    expect(applied.relaxationMode).toBe(true)
    // Yerel damga ilerlememeli (sunucudaki sürüm kaynak olmaya devam etsin)
    expect(localStorage.getItem('foxudoku-settings-updated-v1')).toBe('1000')
    host.remove()
  })
})
