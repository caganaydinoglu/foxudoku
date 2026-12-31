// İlerleme yedeği (JSON): dışa aktar / içe aktar.
//
// Amaç: tarayıcı verisi silinince, cihaz değişince veya hesap kapatılınca
// ilerlemenin kaybolmaması. Dışa aktarılan dosya kullanıcının kendi cihazındadır.
// İçe aktarmada kayıplı olmayan birleştirme yapılır (para/başarımlar geri gelmez,
// mevcut ilerleme silinmez).
import { loadWallet, mergeWallets, parseWallet, saveWallet } from './wallet'
import { loadStats, replaceStats, type GameStat } from './stats'
import { loadSettings, parseSettings, saveSettings, updateSettings } from './settings'
import { loadProgress, mergeProgress, parseProgress, saveProgress } from './lessons'
import { loadDailyState, mergeDailyStates, saveDailyState } from './dailyLogin'
import { loadSeenBadges, saveSeenBadges } from './achievements'

const EXPORT_KEYS = [
  'foxudoku-stats-v1',
  'foxudoku-wallet-v1',
  'foxudoku-settings-v1',
  'foxudoku-settings-updated-v1',
  'foxudoku-lessons-v1',
  'foxudoku-daily-v1',
  'foxudoku-seen-badges-v1',
  'foxudoku-onboarded-v1',
  'foxudoku-lang-v1',
  'foxudoku-daily-dismissed-v1',
  'foxudoku-announcement-dismissed-v1',
] as const

export interface BackupFile {
  app: 'foxudoku'
  v: 1
  exportedAt: string
  data: Record<string, string>
}

/** Mevcut ilerlemeyi JSON metnine çevirir. */
export function exportBackup(now = Date.now()): string {
  const data: Record<string, string> = {}
  for (const k of EXPORT_KEYS) {
    try {
      const v = localStorage.getItem(k)
      if (v !== null) data[k] = v
    } catch {
      /* yoksay */
    }
  }
  const file: BackupFile = { app: 'foxudoku', v: 1, exportedAt: new Date(now).toISOString(), data }
  return JSON.stringify(file, null, 2)
}

export interface ImportResult {
  ok: boolean
  /** Yedekteki geçerli alan sayısı */
  fields: number
  error?: 'invalid' | 'version' | 'empty'
}

function put(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* depolama dolu olabilir */
  }
}

/**
 * JSON yedeğini içe aktarır ve mevcut verilerle kayıpsız birleştirir:
 *  - oyun geçmişi: birleşim (her iki taraftaki oyunlar korunur)
 *  - cüzdan: mergeWallets (para/aksesuar/kilitler kaybolmaz, harcama geri gelmez)
 *  - ayarlar: yedek daha yeniyse yedeğinki
 *  - ders ilerlemesi: mergeProgress (tamamlananlar ve yıldızlar kaybolmaz)
 *  - günlük giriş: mergeDailyStates
 */
export function importBackup(raw: string): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, fields: 0, error: 'invalid' }
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, fields: 0, error: 'invalid' }
  const file = parsed as Partial<BackupFile>
  if (file.app !== 'foxudoku') return { ok: false, fields: 0, error: 'invalid' }
  if (file.v !== 1) return { ok: true, fields: 0, error: 'version' }
  const data = file.data
  if (!data || typeof data !== 'object') return { ok: false, fields: 0, error: 'invalid' }
  const get = (k: string): string | null => (typeof (data as Record<string, unknown>)[k] === 'string' ? ((data as Record<string, unknown>)[k] as string) : null)

  let fields = 0
  const parse = <T,>(key: string): T | null => {
    const s = get(key)
    if (s === null) return null
    try {
      return JSON.parse(s) as T
    } catch {
      return null
    }
  }

  // Oyun geçmişi: birleşim (timestamp+score+gridSize aynı olan tekrar sayılmaz)
  const rawStats = parse<unknown>('foxudoku-stats-v1')
  if (Array.isArray(rawStats)) {
    const cur = loadStats()
    const map = new Map<string, GameStat>()
    const add = (s: GameStat) => {
      if (!s || typeof s.timestamp !== 'number') return
      const key = `${s.timestamp}_${s.gridSize}_${s.score}`
      if (!map.has(key)) map.set(key, s)
    }
    cur.forEach(add)
    ;(rawStats as GameStat[]).forEach(add)
    replaceStats([...map.values()])
    fields++
  }

  // Cüzdan
  const rawWallet = parse<unknown>('foxudoku-wallet-v1')
  if (rawWallet && typeof rawWallet === 'object') {
    saveWallet(mergeWallets(loadWallet(), parseWallet(rawWallet)))
    fields++
  }

  // Ayarlar: yedek daha yeniyse
  const rawSettings = parse<unknown>('foxudoku-settings-v1')
  if (rawSettings && typeof rawSettings === 'object') {
    const backupStamp = Number(get('foxudoku-settings-updated-v1') ?? 0) || 0
    const currentStamp = Number(localStorage.getItem('foxudoku-settings-updated-v1') ?? 0) || 0
    if (backupStamp > currentStamp) {
      const s = parseSettings(rawSettings)
      updateSettings(s)
    } else {
      saveSettings(parseSettings(rawSettings))
    }
    void loadSettings
    fields++
  }

  // Ders ilerlemesi
  const rawLessons = parse<unknown>('foxudoku-lessons-v1')
  if (rawLessons && typeof rawLessons === 'object') {
    saveProgress(mergeProgress(loadProgress(), parseProgress(rawLessons)))
    fields++
  }

  // Günlük giriş
  const rawDaily = parse<unknown>('foxudoku-daily-v1')
  if (rawDaily && typeof rawDaily === 'object') {
    saveDailyState(mergeDailyStates(loadDailyState(), parseDaily(rawDaily)))
    fields++
  }

  // Görülen başarımlar: birleşim (içe aktarınca eski başarımlar yeniden "yeni" diye patlamasın)
  const rawSeen = parse<unknown>('foxudoku-seen-badges-v1')
  if (Array.isArray(rawSeen)) {
    const merged = new Set([...loadSeenBadges(), ...rawSeen.filter((x): x is string => typeof x === 'string')])
    saveSeenBadges(merged)
    fields++
  }

  // Basit anahtarlar
  for (const k of ['foxudoku-onboarded-v1', 'foxudoku-lang-v1', 'foxudoku-daily-dismissed-v1', 'foxudoku-announcement-dismissed-v1'] as const) {
    const v = get(k)
    if (v !== null) {
      put(k, v)
      fields++
    }
  }

  if (fields === 0) return { ok: false, fields: 0, error: 'empty' }
  return { ok: true, fields }
}

function parseDaily(raw: unknown) {
  const v = (raw ?? {}) as Record<string, unknown>
  const nums = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number' && Number.isInteger(n)) : [])
  return {
    v: 1 as const,
    lastClaimDay: typeof v.lastClaimDay === 'string' ? v.lastClaimDay : null,
    streak: typeof v.streak === 'number' && v.streak >= 0 ? Math.floor(v.streak) : 0,
    claimedMilestones: nums(v.claimedMilestones),
    reportedFreezeDays: nums(v.reportedFreezeDays),
  }
}
