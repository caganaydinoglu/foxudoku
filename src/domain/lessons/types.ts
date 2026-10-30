// ─────────────────────────────────────────────────────────────────────────────
// EĞİTMEN DERSİ — VERİ MODELİ
//
// Bir ders = tek bir sudoku tekniği + o tekniğin göründüğü bir tahta kesiti.
// Dersin adımları (tilkinin konuşma balonları) bu veriden ÜRETİLİR; böylece
// 50 ders için 50 ayrı diyalog metni yazmak gerekmez (14 dil × 50 = imkânsız).
// Metinler `lessons.*` altındaki ortak şablonlardan ve teknik açıklamalarından
// gelir.
// ─────────────────────────────────────────────────────────────────────────────

/** Öğretilen teknikler — sıra gerçek sudoku müfredatına göre. */
export type TechId =
  // Temeller
  | 'rules'
  | 'rowsCols'
  | 'boxes'
  | 'fullHouse'
  | 'scan'
  | 'pencilMarks'
  // Tekiller
  | 'nakedSingle'
  | 'hiddenSingle'
  // Kilitleme
  | 'pointing'
  | 'claiming'
  // Çiftler / üçlüler / dörtlüler
  | 'nakedPair'
  | 'hiddenPair'
  | 'nakedTriple'
  | 'hiddenTriple'
  | 'nakedQuad'
  // Balıklar
  | 'singleDigitVision'
  | 'xWing'
  | 'swordfish'
  | 'jellyfish'
  | 'finnedXWing'
  // Kanatlar
  | 'xyWing'
  | 'xyzWing'
  | 'wWing'
  | 'skyscraper'
  | 'twoStringKite'
  // İleri
  | 'uniqueRectangle'
  | 'bug'
  | 'coloring'
  | 'chains'
  // Ustalık
  | 'practice'
  | 'checkpoint'
  | 'graduation'

export type LessonMode = 'explain' | 'place' | 'quiz'

export interface Lesson {
  id: string
  /** 1..8 */
  chapter: number
  tech: TechId
  /** 'explain' = sadece göster ve anlat, 'place' = oyuncu rakamı yazar, 'quiz' = şık seçer. */
  mode: LessonMode
  size: number
  /** 0 = boş hücre. */
  givens: number[][]
  solution: number[][]
  /** Tahtada vurgulanacak hücreler (desen). */
  pattern: [number, number][]
  /** 'place' modunda yazılacak doğru hamle. */
  target?: { r: number; c: number; v: number }
  /** 'quiz' modunda şıklar ve doğru şıkkın indeksi. */
  options?: number[]
  correct?: number
  /** Kalem izleri gösterilsin mi (aday listeleri). */
  showCandidates?: boolean
  /** Öğretilen rakam (quiz sorusunda "hangi rakam elenir?"). */
  digit?: number
  /** Bu desende elenecek hücreler. */
  eliminate?: [number, number][]
  /** Alt küme derslerinde deseni oluşturan rakamlar. */
  subsetDigits?: number[]
}

export interface Chapter {
  /** 1..8 */
  id: number
  /** Bu bölümdeki dersler. */
  lessons: Lesson[]
}

/** Ders kimliğinden bölüm kimliği üretmek için kullanılan aralık. */
export const CHAPTER_COUNT = 8

/** Bir dersin bölümünü döndürür (1 tabanlı). */
export function chapterOf(lesson: { chapter: number }): number {
  return lesson.chapter
}

/** Oyuncunun ders içinde yaptığı işaretler: hangi ders tamamlandı + en iyi skor. */
export interface LessonResult {
  done: boolean
  /** 1..3 yıldız: hata yapmadan bitirince 3. */
  stars: number
  /** İlk tamamlama zamanı (ms). */
  at: number
}

/** Ders ilerlemesi. Buluta bu şekilde yazılır. */
export interface LessonProgress {
  v: 1
  /** dersId -> sonuç */
  results: Record<string, LessonResult>
  /** Açılan en yüksek ders sırası (0 tabanlı global indeks). */
  unlocked: number
  updatedAt: number
}
