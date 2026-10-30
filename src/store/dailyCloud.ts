// Günlük giriş durumunun bulut senkronu.
//
// Neden gerekli? Günlük ödül artık yalnızca Google ile giriş yapmış oyunculara
// veriliyor ve ödül "günde bir kez" kuralına bağlı. Durum yalnızca cihazda
// tutulsaydı, aynı hesap iki cihazda (ya da iki alan adında: foxudoku.web.app ve
// foxudoku.firebaseapp.com) aynı gün iki kez 30 para alabilirdi.
//
// Belge: users/{uid}/meta/daily — cüzdan/ayarlar belgelerinden ayrı tutulur ki
// birleştirme kuralları birbirine karışmasın.
import type { AuthUser } from './firebase'
import { loadDailyState, mergeDailyStates, type DailyState } from './dailyLogin'

const DOC = 'daily'

function parse(raw: unknown): DailyState | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Partial<DailyState>
  const nums = (x: unknown) =>
    Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number' && Number.isInteger(n)) : []
  if (typeof v.lastClaimDay !== 'string' && v.lastClaimDay !== null) return null
  return {
    v: 1,
    lastClaimDay: typeof v.lastClaimDay === 'string' ? v.lastClaimDay : null,
    streak: typeof v.streak === 'number' && v.streak >= 0 ? Math.floor(v.streak) : 0,
    claimedMilestones: nums(v.claimedMilestones),
    reportedFreezeDays: nums(v.reportedFreezeDays),
  }
}

/**
 * Buluttaki günlük durumu okur ve yerelle birleştirir. Dönüş: birleşik durum.
 * Ağ/yapılandırma yoksa yerel durum aynen döner (hata fırlatmaz).
 */
export async function pullDailyState(user: AuthUser): Promise<DailyState> {
  const local = loadDailyState()
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return local
    const { doc, getDoc } = await import('firebase/firestore')
    const snap = await getDoc(doc(db, 'users', user.uid, 'meta', DOC))
    if (!snap.exists()) return local
    const remote = parse(snap.data())
    if (!remote) return local
    return mergeDailyStates(local, remote)
  } catch {
    return local
  }
}

/** Yerel günlük durumunu buluta yazar. Hata yutulur; oyun akışı bozulmaz. */
export async function pushDailyState(user: AuthUser): Promise<boolean> {
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return false
    const { doc, setDoc } = await import('firebase/firestore')
    const state = loadDailyState()
    await setDoc(doc(db, 'users', user.uid, 'meta', DOC), { ...state, updatedAt: Date.now() }, { merge: true })
    return true
  } catch {
    return false
  }
}
