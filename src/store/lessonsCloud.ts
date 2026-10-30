import type { AuthUser } from './firebase'
import { loadProgress, mergeProgress, saveProgress, parseProgress } from './lessons'
import type { LessonProgress } from '../domain/lessons/types'

const DOC = 'lessons'

/** Buluttaki ders ilerlemesini çeker ve yerelle birleştirir. Hata yutulur. */
export async function pullLessons(user: AuthUser): Promise<LessonProgress> {
  const local = loadProgress()
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return local
    const { doc, getDoc } = await import('firebase/firestore')
    const snap = await getDoc(doc(db, 'users', user.uid, 'meta', DOC))
    if (!snap.exists()) return local
    const remote = parseProgress(snap.data())
    const merged = mergeProgress(local, remote)
    saveProgress(merged)
    return merged
  } catch {
    return local
  }
}

/** Yerel ders ilerlemesini buluta yazar. Hata yutulur; oyun akışı bozulmaz. */
export async function pushLessons(user: AuthUser): Promise<boolean> {
  try {
    const { getFirestoreDb } = await import('./firebase')
    const db = await getFirestoreDb()
    if (!db) return false
    const { doc, setDoc } = await import('firebase/firestore')
    const p = loadProgress()
    await setDoc(doc(db, 'users', user.uid, 'meta', DOC), { ...p, updatedAt: Date.now() }, { merge: true })
    return true
  } catch {
    return false
  }
}
