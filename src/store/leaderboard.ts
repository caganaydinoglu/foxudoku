// Haftalık liderlik tablosu — Firestore `leaderboard/{hafta}_{uid}`.
//
// Her oyuncu için haftanın toplam puanı tek belgede tutulur (her oyunda yazmak
// yerine stat kaydında bir kez). Okuma herkese açık, yazma yalnızca belgenin
// sahibine (bkz. firestore.rules). Ücretsiz kotaya uygun: 1 okuma + 1 yazma / oyun.
import type { AuthUser } from './firebase'
import { loadStats, type GameStat } from './stats'

export interface LeaderboardRow {
  uid: string
  name: string
  score: number
  games: number
}

/** ISO haftası: "2027-W01" (Pazartesi başlangıç). */
export function weekKey(now: number = Date.now()): string {
  const d = new Date(now)
  // Perşembe gününe kaydır (ISO hafta kuralı), saatleri sıfırla.
  d.setHours(0, 0, 0, 0)
  const day = (d.getDay() + 6) % 7 // Pzt=0
  d.setDate(d.getDate() - day + 3)
  const isoYear = d.getFullYear()
  const firstThursday = new Date(isoYear, 0, 4)
  const fDay = (firstThursday.getDay() + 6) % 7
  firstThursday.setDate(firstThursday.getDate() - fDay + 3)
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000))
  return `${isoYear}-W${String(week).padStart(2, '0')}`
}

/** Oyuncunun bu haftaki toplam puanı ve oyun sayısı. */
export function weeklyTotals(stats: GameStat[], now: number = Date.now()): { score: number; games: number } {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)) // bu haftanın pazartesisi
  const from = d.getTime()
  let score = 0
  let games = 0
  for (const s of stats) {
    if (s.timestamp >= from && s.timestamp <= now + 60_000) {
      score += Number.isFinite(s.score) ? s.score : 0
      games++
    }
  }
  return { score, games }
}

/** Bu haftaki toplamı liderlik belgesine yazar (giriş yoksa sessizce geçer). */
export async function publishWeeklyScore(user: AuthUser, stats: GameStat[] = loadStats()): Promise<void> {
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return
    const { doc, setDoc } = await import('firebase/firestore')
    const week = weekKey()
    const { score, games } = weeklyTotals(stats)
    if (games === 0 && score === 0) return
    await setDoc(
      doc(db, 'leaderboard', `${week}_${user.uid}`),
      {
        uid: user.uid,
        week,
        name: user.displayName ?? user.email?.split('@')[0] ?? 'Oyuncu',
        score,
        games,
        updatedAt: Date.now(),
      },
      { merge: true },
    )
  } catch {
    /* çevrimdışı / kural: liderlik yazılamazsa oyun bozulmaz */
  }
}

/** Bu haftanın ilk `limit` oyuncusu (puan azalan). Hata olursa boş liste. */
export async function fetchWeeklyLeaderboard(limit = 20): Promise<LeaderboardRow[]> {
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return []
    const { collection, getDocs, query, where } = await import('firebase/firestore')
    const week = weekKey()
    const snap = await getDocs(query(collection(db, 'leaderboard'), where('week', '==', week)))
    return snap.docs
      .map((d) => {
        const v = d.data() as Record<string, unknown>
        return {
          uid: typeof v.uid === 'string' ? v.uid : d.id,
          name: typeof v.name === 'string' ? v.name : 'Oyuncu',
          score: typeof v.score === 'number' ? v.score : 0,
          games: typeof v.games === 'number' ? v.games : 0,
        }
      })
      .filter((r) => r.games > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
  } catch {
    return []
  }
}
