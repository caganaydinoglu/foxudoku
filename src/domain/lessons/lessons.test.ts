import { beforeEach, describe, expect, it } from 'vitest'
import { LESSONS } from './positions'
import { buildSteps, checkPlace, checkQuiz, starsFor, isUnlocked } from './runner'

const PLACE = LESSONS.filter((l) => l.mode === 'place')
const QUIZ = LESSONS.filter((l) => l.mode === 'quiz')

beforeEach(() => {
  localStorage.clear()
})

describe('ders kataloğu', () => {
  it('50 ders var ve id\'ler benzersiz', () => {
    expect(LESSONS).toHaveLength(50)
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(50)
  })

  it('8 bölümün her birinde en az bir ders var', () => {
    for (let ch = 1; ch <= 8; ch++) {
      expect(LESSONS.filter((l) => l.chapter === ch).length, `bölüm ${ch}`).toBeGreaterThan(0)
    }
  })

  it('her dersin tahtası kare ve çözümü verilenlerle tutarlı', () => {
    for (const l of LESSONS) {
      expect(l.givens.length, l.id).toBe(l.size)
      expect(l.solution.length, l.id).toBe(l.size)
      for (let r = 0; r < l.size; r++) {
        expect(l.givens[r]!.length, l.id).toBe(l.size)
        for (let c = 0; c < l.size; c++) {
          const given = l.givens[r]![c]!
          if (given !== 0) expect(given, `${l.id} ${r},${c}`).toBe(l.solution[r]![c])
        }
      }
    }
  })

  it('her dersin çözümü geçerli bir sudoku (satır/sütun/kutu)', () => {
    for (const l of LESSONS) {
      const size = l.size
      const box = size === 9 ? 3 : size === 6 ? [3, 2] : [2, 2]
      const bw = Array.isArray(box) ? box[0] : box
      const bh = Array.isArray(box) ? box[1] : box
      for (let i = 0; i < size; i++) {
        const rowVals = new Set(l.solution[i])
        const colVals = new Set(l.solution.map((r) => r[i]))
        expect(rowVals.size, `${l.id} satır ${i}`).toBe(size)
        expect(colVals.size, `${l.id} sütun ${i}`).toBe(size)
      }
      for (let br = 0; br < size; br += bh) {
        for (let bc = 0; bc < size; bc += bw) {
          const set = new Set<number>()
          for (let r = br; r < br + bh; r++) for (let c = bc; c < bc + bw; c++) set.add(l.solution[r]![c]!)
          expect(set.size, `${l.id} kutu ${br},${bc}`).toBe(size)
        }
      }
    }
  })

  it('yerleştirme derslerinde hedef boş ve çözümle uyumlu', () => {
    expect(PLACE.length).toBeGreaterThan(5)
    for (const l of PLACE) {
      expect(l.target, l.id).toBeTruthy()
      const { r, c, v } = l.target!
      expect(l.givens[r]![c], `${l.id} hedef boş olmalı`).toBe(0)
      expect(l.solution[r]![c], `${l.id} hedef değeri`).toBe(v)
      expect(v).toBeGreaterThanOrEqual(1)
      expect(v).toBeLessThanOrEqual(l.size)
    }
  })

  it('quiz derslerinde şıklar var ve doğru şık geçerli', () => {
    expect(QUIZ.length).toBeGreaterThan(5)
    for (const l of QUIZ) {
      expect(l.options, l.id).toBeTruthy()
      expect(l.options!.length, l.id).toBeGreaterThan(1)
      expect(l.correct, l.id).toBe(0)
      expect(l.digit, l.id).toBe(l.options![0])
    }
  })

  it('vurgulanan desen hücreleri tahta sınırları içinde', () => {
    for (const l of LESSONS) {
      for (const [r, c] of l.pattern) {
        expect(r, l.id).toBeGreaterThanOrEqual(0)
        expect(r, l.id).toBeLessThan(l.size)
        expect(c, l.id).toBeGreaterThanOrEqual(0)
        expect(c, l.id).toBeLessThan(l.size)
      }
    }
  })
})

describe('ders adımları', () => {
  it('her ders anlatım adımlarıyla başlar ve biter', () => {
    for (const l of LESSONS) {
      const steps = buildSteps(l)
      expect(steps.length, l.id).toBeGreaterThanOrEqual(4)
      expect(steps[0]!.kind).toBe('say')
      expect(steps[steps.length - 1]!.kind).toBe('say')
    }
  })

  it('yerleştirme dersi bir "place" adımı içerir', () => {
    for (const l of PLACE) {
      const step = buildSteps(l).find((s) => s.kind === 'place')
      expect(step, l.id).toBeTruthy()
      if (step && step.kind === 'place') {
        expect(step.cell).toEqual([l.target!.r, l.target!.c])
        expect(step.value).toBe(l.target!.v)
      }
    }
  })

  it('quiz dersi bir "quiz" adımı içerir ve doğru cevap korunur', () => {
    for (const l of QUIZ) {
      const step = buildSteps(l).find((s) => s.kind === 'quiz')
      expect(step, l.id).toBeTruthy()
      if (step && step.kind === 'quiz') {
        expect(step.options[step.correct], l.id).toBe(l.digit)
      }
    }
  })
})

describe('cevap kontrolü ve yıldız', () => {
  it('doğru/yanlış yerleştirme', () => {
    const l = PLACE[0]!
    const step = buildSteps(l).find((s) => s.kind === 'place') as Extract<ReturnType<typeof buildSteps>[number], { kind: 'place' }>
    expect(checkPlace(step, step.value)).toBe(true)
    expect(checkPlace(step, step.value === 1 ? 2 : 1)).toBe(false)
  })

  it('quiz doğru/yanlış şık', () => {
    const l = QUIZ[0]!
    const step = buildSteps(l).find((s) => s.kind === 'quiz') as Extract<ReturnType<typeof buildSteps>[number], { kind: 'quiz' }>
    expect(checkQuiz(step, step.correct)).toBe(true)
    expect(checkQuiz(step, (step.correct + 1) % step.options.length)).toBe(false)
  })

  it('yıldız: hatasız 3, az hatada 2, çok hatada 1', () => {
    expect(starsFor(0)).toBe(3)
    expect(starsFor(1)).toBe(2)
    expect(starsFor(2)).toBe(2)
    expect(starsFor(3)).toBe(1)
    expect(starsFor(10)).toBe(1)
  })

  it('dersler sırayla açılır', () => {
    expect(isUnlocked(0, 0)).toBe(true)
    expect(isUnlocked(1, 0)).toBe(false)
    expect(isUnlocked(1, 1)).toBe(true)
    expect(isUnlocked(49, 49)).toBe(true)
  })
})
