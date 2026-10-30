// Ders yürütücüsü — bir dersin adımlarını üretir ve hamleyi doğrular.
//
// Amacı: 50 dersin diyaloglarını elle yazmak yerine (14 dil × 50 ders
// imkânsız), her ders aynı şablon akışından geçer ve metinler `lessons.*`
// anahtarlarından gelir. Teknik başına tek bir açıklama metni yeter.
import type { Lesson } from './types'

export type Step =
  | { kind: 'say'; textKey: string; params?: Record<string, string | number> }
  | {
      kind: 'highlight'
      textKey: string
      cells: [number, number][]
      params?: Record<string, string | number>
    }
  | {
      kind: 'place'
      textKey: string
      cell: [number, number]
      value: number
      params?: Record<string, string | number>
    }
  | {
      kind: 'quiz'
      textKey: string
      options: number[]
      correct: number
      params?: Record<string, string | number>
    }

/** Teknik açıklamasının çeviri anahtarı. */
export function techDescKey(lesson: Lesson): string {
  return `lessons.tech.${lesson.tech}.desc`
}

/** Teknik adının çeviri anahtarı. */
export function techNameKey(lesson: Lesson): string {
  return `lessons.tech.${lesson.tech}.name`
}

/** Bir dersin oynatılacak adımları. */
export function buildSteps(lesson: Lesson): Step[] {
  const techName = techNameKey(lesson)
  const steps: Step[] = [
    // `name` bir ÇEVİRİ ANAHTARIDIR (ham metin değil); görünüm katmanı bunu
    // ayrıca çözer. i18next iç içe anahtarı kendiliğinden çözmez.
    { kind: 'say', textKey: 'lessons.steps.intro', params: { name: techName } },
    { kind: 'say', textKey: techDescKey(lesson) },
  ]

  if (lesson.pattern.length > 0) {
    steps.push({
      kind: 'highlight',
      textKey: 'lessons.steps.look',
      cells: lesson.pattern,
    })
  }

  if (lesson.mode === 'place' && lesson.target) {
    steps.push({
      kind: 'place',
      textKey: 'lessons.steps.yourTurn',
      cell: [lesson.target.r, lesson.target.c],
      value: lesson.target.v,
    })
  } else if (lesson.mode === 'quiz' && lesson.options && lesson.correct !== undefined) {
    // Şıklar her oyunda aynı sırada olmasın: doğru cevabın konumu ders kimliğine
    // göre sabit ama karışık görünsün diye deterministik bir döndürme uygulanır.
    const shift = hashOf(lesson.id) % lesson.options.length
    const options = [...lesson.options.slice(shift), ...lesson.options.slice(0, shift)]
    steps.push({
      kind: 'quiz',
      textKey: 'lessons.steps.whichDigit',
      options,
      correct: options.indexOf(lesson.options[lesson.correct]!),
    })
  }

  steps.push({ kind: 'say', textKey: 'lessons.steps.done' })
  return steps
}

/** Küçük, deterministik karma (ders başına sabit sıra). */
function hashOf(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 'place' adımında oyuncunun girdiği rakam doğru mu? */
export function checkPlace(step: Extract<Step, { kind: 'place' }>, value: number): boolean {
  return step.value === value
}

/** Quiz adımında seçilen şık doğru mu? */
export function checkQuiz(step: Extract<Step, { kind: 'quiz' }>, index: number): boolean {
  return step.correct === index
}

/** Ders tamamlandığında verilecek yıldız: hata yapılmadıysa 3, 1-2 hatada 2, çoksa 1. */
export function starsFor(wrong: number): number {
  if (wrong === 0) return 3
  if (wrong <= 2) return 2
  return 1
}

/** Oyuncunun ilerleyebileceği en yüksek ders indeksi (sıralı açılım). */
export function isUnlocked(index: number, unlocked: number): boolean {
  return index <= unlocked
}
