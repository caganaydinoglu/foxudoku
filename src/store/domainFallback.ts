// Kurumsal/okul ağlarında foxudoku.web.app engellenebiliyor (FortiGate 403 gibi).
// Bu dosya iki işi yapar:
//
//  1. TESPİT — ana alan adı "açılıyor ama düzgün çalışmıyor" durumunu yakalar
//     (sayfa gelir, kendi varlıkları gelmez). Bu durumda alternatif alan adına
//     (foxudoku.firebaseapp.com — aynı Firebase Hosting sitesi) geçilir.
//
//  2. İLERLEME TAŞIMA — localStorage alan adına bağlıdır; iki alan adı ayrı
//     depolama görür. Geçiş sırasında ilerleme URL'in hash kısmında taşınır ve
//     hedef alan adında birleştirilir (hiçbir kazanım kaybolmaz).
//
// SINIR (dürüstçe): alan adı **tamamen** engelliyse tarayıcı sayfayı hiç
// yüklemez, dolayısıyla hiçbir JavaScript çalışmaz ve otomatik yönlendirme
// fiziksel olarak mümkün değildir. O durumda yalnızca alternatif adresi elle
// açmak işe yarar. Buradaki tespit, kısmi engelleme/sağlıksız çalışma içindir.
import { loadWallet, mergeWallets, parseWallet, saveWallet } from './wallet'
import { loadDailyState, mergeDailyStates, saveDailyState, type DailyState } from './dailyLogin'
import type { GameStat } from './stats'

export const PRIMARY_HOST = 'foxudoku.web.app'
export const FALLBACK_HOST = 'foxudoku.firebaseapp.com'
export const FALLBACK_ORIGIN = `https://${FALLBACK_HOST}`

/** "Bu ağda geçiş yapıldı, tekrar denemeyelim" işareti (sekme ömrü). */
const STAY_KEY = 'foxudoku-net-stay'
/** Yönlendirmenin döngüye girmemesi için: bu sekmede bir kez denendi. */
const TRIED_KEY = 'foxudoku-net-redirected'

/** Taşınacak anahtarlar. Widget token'ı ve oturum verisi BİLİNÇLİ olarak dışarıda. */
export const HANDOFF_KEYS = [
  'foxudoku-onboarded-v1',
  'foxudoku-lang-v1',
  'foxudoku-settings-v1',
  'foxudoku-stats-v1',
  'foxudoku-wallet-v1',
  'foxudoku-daily-v1',
  'foxudoku-reminder-dismissed-v1',
] as const

export function isPrimaryHost(host: string = location.hostname): boolean {
  return host === PRIMARY_HOST
}

export function isFallbackHost(host: string = location.hostname): boolean {
  return host === FALLBACK_HOST
}

/** Kullanıcı "burada kal" dediyse bu sekmede geçiş yapılmaz. */
export function hasOptedToStay(): boolean {
  try {
    return sessionStorage.getItem(STAY_KEY) === '1'
  } catch {
    return false
  }
}

export function optToStay(): void {
  try {
    sessionStorage.setItem(STAY_KEY, '1')
  } catch {
    /* yoksay */
  }
}

function alreadyTried(): boolean {
  try {
    return sessionStorage.getItem(TRIED_KEY) === '1'
  } catch {
    return false
  }
}

function markTried(): void {
  try {
    sessionStorage.setItem(TRIED_KEY, '1')
  } catch {
    /* yoksay */
  }
}

/** Zaman aşımlı fetch. Ağ engelliyse hızlı dönmek için kısa tutulur. */
async function fetchWithTimeout(url: string, init: RequestInit, ms = 4000): Promise<Response | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Kendi sitemizin varlığı erişilebilir mi? (aynı origin) */
export async function primaryLooksHealthy(): Promise<boolean> {
  const res = await fetchWithTimeout('/manifest.webmanifest', { cache: 'no-store' })
  return !!res && res.ok
}

/** Alternatif alan adı erişilebilir mi? Erişilemiyorsa geçişin anlamı yok. */
export async function fallbackLooksHealthy(): Promise<boolean> {
  const res = await fetchWithTimeout(
    `${FALLBACK_ORIGIN}/manifest.webmanifest`,
    { cache: 'no-store', mode: 'no-cors' },
  )
  return !!res
}

/**
 * Ana alan adını terk etmeli miyiz?
 * Yalnızca: ana alan adındayız + çevrimiçiyiz + kendi varlığımız gelmiyor +
 * alternatif erişilebilir. Aksi hâlde hiçbir şey yapılmaz.
 */
export async function shouldSwitchToFallback(): Promise<boolean> {
  if (!isPrimaryHost()) return false
  if (!navigator.onLine) return false
  if (hasOptedToStay() || alreadyTried()) return false
  if (await primaryLooksHealthy()) return false
  return fallbackLooksHealthy()
}

// ── İlerleme taşıma (URL hash) ───────────────────────────────────────────────

function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array | null {
  try {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/')
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4))
    const bin = atob(b64 + pad)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

/** Yerel ilerlemeyi sıkıştırıp hash'te taşınacak metne çevirir. */
export async function encodeHandoff(): Promise<string | null> {
  const payload: Record<string, string> = {}
  for (const key of HANDOFF_KEYS) {
    try {
      const v = localStorage.getItem(key)
      if (v !== null) payload[key] = v
    } catch {
      /* yoksay */
    }
  }
  const keys = Object.keys(payload)
  if (keys.length === 0) return null
  let raw = JSON.stringify(payload)
  // İstatistik geçmişi büyükse önce onu düşür; cüzdan/ayarlar her zaman taşınsın.
  const tryEncode = async (obj: Record<string, string>) => {
    raw = JSON.stringify(obj)
    const bytes = encoder.encode(raw)
    if (bytes.byteLength > 24_000) return null
    if (typeof CompressionStream === 'function') {
      try {
        const cs = new CompressionStream('deflate-raw')
        const stream = new Blob([bytes.slice()]).stream().pipeThrough(cs)
        const buf = new Uint8Array(await new Response(stream).arrayBuffer())
        if (buf.byteLength < bytes.byteLength) return `2.${toBase64Url(buf)}`
      } catch {
        /* sıkıştırma yoksa düz base64 */
      }
    }
    return `1.${toBase64Url(bytes)}`
  }
  const full = await tryEncode(payload)
  if (full) return full
  if (payload['foxudoku-stats-v1']) {
    const trimmed = { ...payload }
    delete trimmed['foxudoku-stats-v1']
    return tryEncode(trimmed)
  }
  return null
}

/** Hash'teki ilerlemeyi çözüp yerel verilerle birleştirir. URL'deki iz temizlenir. */
export async function importHandoffFromHash(): Promise<boolean> {
  const hash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash
  if (!hash.startsWith('gh=')) return false
  const token = hash.slice(3)
  const dot = token.indexOf('.')
  if (dot < 0) return false
  const version = token.slice(0, dot)
  const body = token.slice(dot + 1)
  const bytes = fromBase64Url(body)
  if (!bytes) return false

  let jsonText: string
  if (version === '2') {
    if (typeof DecompressionStream !== 'function') return false
    try {
      const ds = new DecompressionStream('deflate-raw')
      const stream = new Blob([bytes.slice()]).stream().pipeThrough(ds)
      jsonText = await new Response(stream).text()
    } catch {
      return false
    }
  } else {
    jsonText = decoder.decode(bytes)
  }

  let payload: Record<string, string>
  try {
    const parsed = JSON.parse(jsonText) as unknown
    if (!parsed || typeof parsed !== 'object') return false
    payload = parsed as Record<string, string>
  } catch {
    return false
  }

  applyHandoff(payload)

  // URL'de ilerleme verisi kalmasın (paylaşılan bağlantıya sızmasın).
  try {
    history.replaceState(null, '', location.pathname + location.search)
  } catch {
    /* yoksay */
  }
  return true
}

/** Taşınan veriyi yerelle KAYIPSIZ birleştirir. Dışa açık: testler kullanır. */
export function applyHandoff(payload: Record<string, string>): void {
  const has = (k: string) => Object.prototype.hasOwnProperty.call(payload, k)
  const get = (k: string) => payload[k]

  // 1) Cüzdan: mevcut kayıpsız birleştirme kuralı (para/spent/aksesuar).
  if (has('foxudoku-wallet-v1')) {
    try {
      const incoming = parseWallet(JSON.parse(get('foxudoku-wallet-v1')!))
      saveWallet(mergeWallets(loadWallet(), incoming))
    } catch {
      /* bozuk veri: yoksay */
    }
  }

  // 2) İstatistikler: id'ye göre birleşim (hiçbir oyun kaybolmaz).
  if (has('foxudoku-stats-v1')) {
    try {
      const incoming = JSON.parse(get('foxudoku-stats-v1')!) as GameStat[]
      if (Array.isArray(incoming)) {
        const byId = new Map<string, GameStat>()
        for (const s of [...loadStatsSafe(), ...incoming]) {
          if (s && typeof s.id === 'string') byId.set(s.id, s)
        }
        const merged = [...byId.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, 500)
        localStorage.setItem('foxudoku-stats-v1', JSON.stringify(merged))
      }
    } catch {
      /* yoksay */
    }
  }

  // 3) Günlük giriş: daha ileri tarih kazanır (çift ödül olmaz).
  if (has('foxudoku-daily-v1')) {
    try {
      const incoming = JSON.parse(get('foxudoku-daily-v1')!) as DailyState
      saveDailyState(mergeDailyStates(loadDailyState(), incoming))
    } catch {
      /* yoksay */
    }
  }

  // 4) Ayarlar / dil / onboarding: yerelde yoksa al (üzerine yazma).
  for (const key of ['foxudoku-settings-v1', 'foxudoku-lang-v1', 'foxudoku-onboarded-v1', 'foxudoku-reminder-dismissed-v1'] as const) {
    if (!has(key)) continue
    try {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, get(key)!)
    } catch {
      /* yoksay */
    }
  }
}

function loadStatsSafe(): GameStat[] {
  try {
    const raw = localStorage.getItem('foxudoku-stats-v1')
    const parsed = raw ? (JSON.parse(raw) as GameStat[]) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** Alternatif alan adına, aynı yol/sorgu ile geçiş adresi üretir. */
export function buildFallbackUrl(handoff: string | null): string {
  const url = new URL(location.href)
  url.protocol = 'https:'
  url.host = FALLBACK_HOST
  url.hash = handoff ? `gh=${handoff}` : ''
  return url.toString()
}

/**
 * Tespit + geçiş. `beforeSwitch` verilirse (arayüzde geri sayım göstermek için)
 * yönlendirmeden önce çağrılır ve tamamlanması beklenmez.
 */
export async function maybeSwitchToFallback(
  beforeSwitch?: (target: string) => void,
): Promise<boolean> {
  if (!(await shouldSwitchToFallback())) return false
  markTried()
  const handoff = await encodeHandoff()
  const target = buildFallbackUrl(handoff)
  try {
    beforeSwitch?.(target)
  } catch {
    /* yoksay */
  }
  // Kısa gecikme: kullanıcı bilgilendirme penceresini görebilsin.
  await new Promise((r) => setTimeout(r, beforeSwitch ? 2200 : 0))
  location.replace(target)
  return true
}
