// Uygulama yapılandırması — yönetim panelinden yayınlanan duyuru ve özellik anahtarları.
//
// Firestore: `config/app` (duyuru) ve `config/features` (bayraklar). Herkes okuyabilir.
// Son başarılı okuma localStorage'a yazılır: çevrimdışıyken de son duyuru/bayraklar geçerli olur.
export interface FeatureFlags {
  duelEnabled: boolean
  shopEnabled: boolean
  statsEnabled: boolean
  onboardingEnabled: boolean
  maintenanceMode: boolean
}

export const DEFAULT_FLAGS: FeatureFlags = {
  duelEnabled: true,
  shopEnabled: true,
  statsEnabled: true,
  onboardingEnabled: true,
  maintenanceMode: false,
}

export interface AppConfig {
  announcement: string
  flags: FeatureFlags
}

const ANNOUNCEMENT_KEY = 'foxudoku-announcement-dismissed-v1'
const CONFIG_CACHE_KEY = 'foxudoku-config-cache-v1'

function parseFlags(raw: unknown): FeatureFlags {
  const f = (raw ?? {}) as Partial<FeatureFlags>
  return {
    duelEnabled: typeof f.duelEnabled === 'boolean' ? f.duelEnabled : DEFAULT_FLAGS.duelEnabled,
    shopEnabled: typeof f.shopEnabled === 'boolean' ? f.shopEnabled : DEFAULT_FLAGS.shopEnabled,
    statsEnabled: typeof f.statsEnabled === 'boolean' ? f.statsEnabled : DEFAULT_FLAGS.statsEnabled,
    onboardingEnabled: typeof f.onboardingEnabled === 'boolean' ? f.onboardingEnabled : DEFAULT_FLAGS.onboardingEnabled,
    maintenanceMode: typeof f.maintenanceMode === 'boolean' ? f.maintenanceMode : DEFAULT_FLAGS.maintenanceMode,
  }
}

function readCache(): AppConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_CACHE_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as { announcement?: unknown; flags?: unknown }
    return { announcement: typeof v.announcement === 'string' ? v.announcement : '', flags: parseFlags(v.flags) }
  } catch {
    return null
  }
}

/** Son bilinen yapılandırma (ağ beklemeden ilk çizim için). */
export function cachedConfig(): AppConfig {
  return readCache() ?? { announcement: '', flags: DEFAULT_FLAGS }
}

/** Firestore'dan güncel duyuru + bayrakları okur; hata olursa önbelleği döner. */
export async function loadAppConfig(): Promise<AppConfig> {
  const cached = cachedConfig()
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return cached
    const { doc, getDoc } = await import('firebase/firestore')
    const [appSnap, featSnap] = await Promise.all([
      getDoc(doc(db, 'config', 'app')).catch(() => null),
      getDoc(doc(db, 'config', 'features')).catch(() => null),
    ])
    let announcement = cached.announcement
    if (appSnap?.exists()) {
      const a = appSnap.data() as { announcement?: unknown }
      announcement = typeof a.announcement === 'string' ? a.announcement : ''
    }
    let flags = cached.flags
    if (featSnap?.exists()) {
      const f = featSnap.data() as { flags?: unknown }
      flags = parseFlags(f.flags)
    }
    const fresh: AppConfig = { announcement, flags }
    try {
      localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(fresh))
    } catch {
      /* depolama dolu olabilir */
    }
    return fresh
  } catch {
    return cached
  }
}

export function isAnnouncementDismissed(text: string): boolean {
  try {
    return localStorage.getItem(ANNOUNCEMENT_KEY) === text
  } catch {
    return false
  }
}

export function dismissAnnouncement(text: string): void {
  try {
    localStorage.setItem(ANNOUNCEMENT_KEY, text)
  } catch {
    /* yoksay */
  }
}
