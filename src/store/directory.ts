// Kullanıcı dizini — `users/{uid}` kök belgesi.
//
// Neden? Her kullanıcının oyun verisi `users/{uid}/game_stats` ve `meta/*`
// alt koleksiyonlarında tutulur; Firestore alt koleksiyonları listelemeye izin
// vermez. Yönetim panelinin oyuncuları listeleyebilmesi, sayabilmesi ve
// sıralayabilmesi için her girişte küçük bir "dizin" belgesi yazılır.
//
// Admin bu belgeye `banned` alanını yazar; kullanıcı yalnızca kendi güvenli
// alanlarını güncelleyebilir (bkz. firestore.rules).
import type { AuthUser } from './firebase'
import { loadStats, type GameStat } from './stats'

export interface UserDirectory {
  displayName: string | null
  email: string | null
  gameCount: number
  totalScore: number
  lastActive: number
  banned: boolean
}

function summarize(stats: GameStat[]) {
  return {
    gameCount: stats.length,
    totalScore: stats.reduce((t, s) => t + (Number.isFinite(s.score) ? s.score : 0), 0),
  }
}

/** Kullanıcının dizin belgesini yazar/günceller (banned alanına dokunmaz). */
export async function publishDirectory(user: AuthUser, stats: GameStat[] = loadStats()): Promise<void> {
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return
    const { doc, setDoc } = await import('firebase/firestore')
    const { gameCount, totalScore } = summarize(stats)
    await setDoc(
      doc(db, 'users', user.uid),
      {
        displayName: user.displayName ?? null,
        email: user.email ?? null,
        gameCount,
        totalScore,
        lastActive: Date.now(),
      },
      { merge: true },
    )
  } catch {
    /* çevrimdışı / kural hatası: dizin yazılamazsa oyun akışı bozulmaz */
  }
}

/** Kullanıcının kendi dizin belgesini okur (ban kontrolü için). Yoksa null. */
export async function fetchDirectory(user: AuthUser): Promise<UserDirectory | null> {
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return null
    const { doc, getDoc } = await import('firebase/firestore')
    const snap = await getDoc(doc(db, 'users', user.uid))
    if (!snap.exists()) return null
    const v = snap.data() as Record<string, unknown>
    return {
      displayName: typeof v.displayName === 'string' ? v.displayName : null,
      email: typeof v.email === 'string' ? v.email : null,
      gameCount: typeof v.gameCount === 'number' ? v.gameCount : 0,
      totalScore: typeof v.totalScore === 'number' ? v.totalScore : 0,
      lastActive: typeof v.lastActive === 'number' ? v.lastActive : 0,
      banned: v.banned === true,
    }
  } catch {
    return null
  }
}
