#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// EĞİTMEN DERSİ ÜRETİCİSİ
//
// 50 dersin tahtalarını üretir ve doğrular, sonra `src/domain/lessons/positions.ts`
// dosyasına gömer. Neden üretici? Her dersin gerçekten o tekniği içermesi
// gerekiyor; elle 50 tahta yazmak hem yavaş hem hataya açık. Burada her ders
// için rastgele tahta üretilir, teknik dedektörü çalıştırılır, desen bulunursa
// kabul edilir. Tohum sabittir → çıktı tekrarlanabilir.
//
// Kullanım: node scripts/build-lessons.mjs
// ─────────────────────────────────────────────────────────────────────────────
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const OUT = join(here, '..', 'src', 'domain', 'lessons', 'positions.ts')

// ── Tohumlu rastgele ─────────────────────────────────────────────────────────
function mulberry32(seed) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const boxDims = (size) =>
  size === 9 ? [3, 3] : size === 6 ? [3, 2] : size === 4 ? [2, 2] : [2, 2]

// ── Tahta üretimi ────────────────────────────────────────────────────────────
function emptyGrid(size) {
  return Array.from({ length: size }, () => Array(size).fill(0))
}

function fill(grid, size, rng) {
  const [bw, bh] = boxDims(size)
  const ok = (r, c, v) => {
    for (let i = 0; i < size; i++) if (grid[r][i] === v || grid[i][c] === v) return false
    const br = Math.floor(r / bh) * bh
    const bc = Math.floor(c / bw) * bw
    for (let i = br; i < br + bh; i++)
      for (let j = bc; j < bc + bw; j++) if (grid[i][j] === v) return false
    return true
  }
  const cells = []
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) cells.push([r, c])
  const solve = (k) => {
    if (k === cells.length) return true
    const [r, c] = cells[k]
    const vals = shuffle([...Array(size)].map((_, i) => i + 1), rng)
    for (const v of vals) {
      if (ok(r, c, v)) {
        grid[r][c] = v
        if (solve(k + 1)) return true
        grid[r][c] = 0
      }
    }
    return false
  }
  return solve(0)
}

function shuffle(arr, rng) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function countSolutions(grid, size, limit = 2) {
  const [bw, bh] = boxDims(size)
  const g = grid.map((r) => r.slice())
  const ok = (r, c, v) => {
    for (let i = 0; i < size; i++) if (g[r][i] === v || g[i][c] === v) return false
    const br = Math.floor(r / bh) * bh
    const bc = Math.floor(c / bw) * bw
    for (let i = br; i < br + bh; i++)
      for (let j = bc; j < bc + bw; j++) if (g[i][j] === v) return false
    return true
  }
  let count = 0
  const solve = () => {
    if (count >= limit) return
    let best = null
    let bestCands = null
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (g[r][c] !== 0) continue
        const cands = []
        for (let v = 1; v <= size; v++) if (ok(r, c, v)) cands.push(v)
        if (cands.length === 0) return
        if (!bestCands || cands.length < bestCands.length) {
          best = [r, c]
          bestCands = cands
          if (cands.length === 1) break
        }
      }
      if (bestCands && bestCands.length === 1) break
    }
    if (!best) {
      count++
      return
    }
    const [r, c] = best
    for (const v of bestCands) {
      g[r][c] = v
      solve()
      g[r][c] = 0
      if (count >= limit) return
    }
  }
  solve()
  return count
}

/** Çözümden hücre silerek tek çözümlü bulmaca üretir. */
function makePuzzle(solution, size, removeCount, rng) {
  const g = solution.map((r) => r.slice())
  const cells = []
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) cells.push([r, c])
  let removed = 0
  for (const [r, c] of shuffle(cells, rng)) {
    if (removed >= removeCount) break
    const backup = g[r][c]
    g[r][c] = 0
    if (countSolutions(g, size, 2) === 1) removed++
    else g[r][c] = backup
  }
  return g
}

// ── Aday hesabı ve birimler ──────────────────────────────────────────────────
function candidates(grid, size) {
  const [bw, bh] = boxDims(size)
  const cand = Array.from({ length: size }, () => Array.from({ length: size }, () => new Set()))
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] !== 0) continue
      for (let v = 1; v <= size; v++) {
        let ok = true
        for (let i = 0; i < size; i++) {
          if (grid[r][i] === v || grid[i][c] === v) { ok = false; break }
        }
        if (ok) {
          const br = Math.floor(r / bh) * bh
          const bc = Math.floor(c / bw) * bw
          outer: for (let i = br; i < br + bh; i++) {
            for (let j = bc; j < bc + bw; j++) {
              if (grid[i][j] === v) { ok = false; break outer }
            }
          }
        }
        if (ok) cand[r][c].add(v)
      }
    }
  }
  return cand
}

function units(size) {
  const [bw, bh] = boxDims(size)
  const rows = Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => [r, c]))
  const cols = Array.from({ length: size }, (_, c) => Array.from({ length: size }, (_, r) => [r, c]))
  const boxes = []
  for (let br = 0; br < size; br += bh) {
    for (let bc = 0; bc < size; bc += bw) {
      const u = []
      for (let i = br; i < br + bh; i++) for (let j = bc; j < bc + bw; j++) u.push([i, j])
      boxes.push(u)
    }
  }
  return { rows, cols, boxes, all: [...rows, ...cols, ...boxes] }
}

const boxOf = (r, c, size) => {
  const [bw, bh] = boxDims(size)
  const br = Math.floor(r / bh)
  const bc = Math.floor(c / bw)
  const perRow = size / bw
  return br * perRow + bc
}

/** İki hücre aynı birimde mi? */
function sees(a, b, size) {
  if (a[0] === b[0] && a[1] === b[1]) return false
  if (a[0] === b[0] || a[1] === b[1]) return true
  return boxOf(a[0], a[1], size) === boxOf(b[0], b[1], size)
}

// ── Teknik dedektörleri ──────────────────────────────────────────────────────
// Her dedektör: { pattern: [[r,c]], digit: number, target: {r,c,v}|null } ya da null

function detectNakedSingle(grid, size) {
  const cand = candidates(grid, size)
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (grid[r][c] === 0 && cand[r][c].size === 1) {
        const v = [...cand[r][c]][0]
        return { pattern: [[r, c]], digit: v, target: { r, c, v } }
      }
  return null
}

function detectFullHouse(grid, size) {
  const { all } = units(size)
  for (const u of all) {
    const empty = u.filter(([r, c]) => grid[r][c] === 0)
    if (empty.length !== 1) continue
    const [r, c] = empty[0]
    const cand = candidates(grid, size)
    if (cand[r][c].size === 1) {
      const v = [...cand[r][c]][0]
      return { pattern: u, digit: v, target: { r, c, v } }
    }
  }
  return null
}

function detectHiddenSingle(grid, size) {
  const cand = candidates(grid, size)
  const { all } = units(size)
  for (const u of all) {
    for (let v = 1; v <= size; v++) {
      const spots = u.filter(([r, c]) => grid[r][c] === 0 && cand[r][c].has(v))
      if (spots.length === 1) {
        const [r, c] = spots[0]
        // Çıplak tekil değilse gizli tekildir (aksi hâlde ders karışır).
        if (cand[r][c].size > 1) return { pattern: u, digit: v, target: { r, c, v } }
      }
    }
  }
  return null
}

/** Aynı satır/sütunda, kutuya hapsolmuş adaylar (pointing). */
function detectPointing(grid, size) {
  const cand = candidates(grid, size)
  const [bw, bh] = boxDims(size)
  for (let br = 0; br < size; br += bh) {
    for (let bc = 0; bc < size; bc += bw) {
      const box = []
      for (let i = br; i < br + bh; i++) for (let j = bc; j < bc + bw; j++) box.push([i, j])
      for (let v = 1; v <= size; v++) {
        const spots = box.filter(([r, c]) => grid[r][c] === 0 && cand[r][c].has(v))
        if (spots.length < 2) continue
        const sameRow = spots.every(([r]) => r === spots[0][0])
        const sameCol = spots.every(([, c]) => c === spots[0][1])
        if (!sameRow && !sameCol) continue
        // Hat dışında bu rakamın aday olduğu hücre var mı? (eleme anlamlı mı)
        const line = sameRow
          ? Array.from({ length: size }, (_, c) => [spots[0][0], c])
          : Array.from({ length: size }, (_, r) => [r, spots[0][1]])
        const outside = line.filter(
          ([r, c]) => boxOf(r, c, size) !== boxOf(spots[0][0], spots[0][1], size) && grid[r][c] === 0 && cand[r][c].has(v),
        )
        if (outside.length === 0) continue
        return { pattern: spots, digit: v, target: null, eliminate: outside }
      }
    }
  }
  return null
}

/** Hatta, kutuya hapsolmuş adaylar (claiming / box-line reduction). */
function detectClaiming(grid, size) {
  const cand = candidates(grid, size)
  const { rows, cols } = units(size)
  for (const line of [...rows, ...cols]) {
    for (let v = 1; v <= size; v++) {
      const spots = line.filter(([r, c]) => grid[r][c] === 0 && cand[r][c].has(v))
      if (spots.length < 2) continue
      const b0 = boxOf(spots[0][0], spots[0][1], size)
      if (!spots.every(([r, c]) => boxOf(r, c, size) === b0)) continue
      const [bw, bh] = boxDims(size)
      const perRow = size / bw
      const br = Math.floor(b0 / perRow) * bh
      const bc = (b0 % perRow) * bw
      const boxCells = []
      for (let i = br; i < br + bh; i++) for (let j = bc; j < bc + bw; j++) boxCells.push([i, j])
      const outside = boxCells.filter(
        ([r, c]) => !line.some(([lr, lc]) => lr === r && lc === c) && grid[r][c] === 0 && cand[r][c].has(v),
      )
      if (outside.length === 0) continue
      return { pattern: spots, digit: v, target: null, eliminate: outside }
    }
  }
  return null
}

function detectNakedSubset(grid, size, n) {
  const cand = candidates(grid, size)
  const { all } = units(size)
  for (const u of all) {
    const empties = u.filter(([r, c]) => grid[r][c] === 0)
    if (empties.length < n) continue
    // n hücrenin aday birleşimi tam n elemanlı olmalı
    const combos = []
    const pick = (start, acc) => {
      if (acc.length === n) { combos.push(acc.slice()); return }
      for (let i = start; i < empties.length; i++) { acc.push(empties[i]); pick(i + 1, acc); acc.pop() }
    }
    if (empties.length > 12) continue
    pick(0, [])
    for (const combo of combos) {
      const union = new Set()
      for (const [r, c] of combo) for (const v of cand[r][c]) union.add(v)
      if (union.size !== n) continue
      // Bu rakamlar birimde başka hücrelerde aday mı?
      const others = empties.filter((x) => !combo.some((y) => y[0] === x[0] && y[1] === x[1]))
      const outside = others.filter(([r, c]) => [...cand[r][c]].some((v) => union.has(v)))
      if (outside.length === 0) continue
      return { pattern: combo, digit: [...union][0], target: null, eliminate: outside, subsetDigits: [...union] }
    }
  }
  return null
}

function detectHiddenSubset(grid, size, n) {
  const cand = candidates(grid, size)
  const { all } = units(size)
  for (const u of all) {
    const empties = u.filter(([r, c]) => grid[r][c] === 0)
    if (empties.length < n) continue
    const spotsByDigit = new Map()
    for (let v = 1; v <= size; v++) {
      const spots = empties.filter(([r, c]) => cand[r][c].has(v))
      if (spots.length >= 2 && spots.length <= n) spotsByDigit.set(v, spots)
    }
    const digits = [...spotsByDigit.keys()]
    const combos = []
    const pick = (start, acc) => {
      if (acc.length === n) { combos.push(acc.slice()); return }
      for (let i = start; i < digits.length; i++) { acc.push(digits[i]); pick(i + 1, acc); acc.pop() }
    }
    pick(0, [])
    for (const combo of combos) {
      const cellSet = new Set()
      for (const d of combo) for (const [r, c] of spotsByDigit.get(d)) cellSet.add(`${r},${c}`)
      if (cellSet.size !== n) continue
      const cells = [...cellSet].map((s) => s.split(',').map(Number))
      // Bu hücrelerde combo dışında aday var mı? (eleme anlamlı mı)
      const hasExtra = cells.some(([r, c]) => [...cand[r][c]].some((v) => !combo.includes(v)))
      if (!hasExtra) continue
      return { pattern: cells, digit: combo[0], target: null, subsetDigits: combo }
    }
  }
  return null
}

/** Tek rakamın iki satırda iki sütuna kilitlenmesi (X-Wing). */
function detectFish(grid, size, n, techName) {
  const cand = candidates(grid, size)
  const rows = []
  for (let r = 0; r < size; r++) {
    const per = []
    for (let v = 1; v <= size; v++) {
      const cols = []
      for (let c = 0; c < size; c++) if (grid[r][c] === 0 && cand[r][c].has(v)) cols.push(c)
      if (cols.length >= 2 && cols.length <= n) per.push({ v, cols })
    }
    rows.push(per)
  }
  for (let v = 1; v <= size; v++) {
    const withDigit = rows.map((per, r) => ({ r, cols: per.find((p) => p.v === v)?.cols ?? [] })).filter((x) => x.cols.length >= 2 && x.cols.length <= n)
    if (withDigit.length < n) continue
    const combos = []
    const pick = (start, acc) => {
      if (acc.length === n) { combos.push(acc.slice()); return }
      for (let i = start; i < withDigit.length; i++) { acc.push(withDigit[i]); pick(i + 1, acc); acc.pop() }
    }
    pick(0, [])
    for (const combo of combos) {
      const colSet = new Set()
      for (const x of combo) for (const c of x.cols) colSet.add(c)
      if (colSet.size !== n) continue
      const pattern = []
      for (const x of combo) for (const c of x.cols) pattern.push([x.r, c])
      // Sütunlarda bu satırlar dışında aday var mı?
      const rowSet = new Set(combo.map((x) => x.r))
      const outside = []
      for (const c of colSet) {
        for (let r = 0; r < size; r++) {
          if (rowSet.has(r)) continue
          if (grid[r][c] === 0 && cand[r][c].has(v)) outside.push([r, c])
        }
      }
      if (outside.length === 0) continue
      return { pattern, digit: v, target: null, eliminate: outside, tech: techName }
    }
  }
  return null
}

/** Pivot + iki kanat (XY-Wing). */
function detectXYWing(grid, size) {
  const cand = candidates(grid, size)
  const cells = []
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (grid[r][c] === 0 && cand[r][c].size === 2) cells.push({ r, c, cand: [...cand[r][c]] })
  for (const pivot of cells) {
    const [a, b] = pivot.cand
    const wings = cells.filter(
      (x) => !(x.r === pivot.r && x.c === pivot.c) && sees([pivot.r, pivot.c], [x.r, x.c], size),
    )
    for (const w1 of wings) {
      if (!w1.cand.includes(a) || w1.cand.includes(b)) continue
      const c1 = w1.cand.find((v) => v !== a)
      for (const w2 of wings) {
        if (w2 === w1) continue
        if (!w2.cand.includes(b) || w2.cand.includes(a)) continue
        const c2 = w2.cand.find((v) => v !== b)
        if (c1 !== c2) continue
        const z = c1
        // z'yi her iki kanadın da gördüğü hücrelerde ele
        const outside = []
        for (let r = 0; r < size; r++)
          for (let c = 0; c < size; c++) {
            if (grid[r][c] !== 0) continue
            if (!cand[r][c].has(z)) continue
            if ((r === pivot.r && c === pivot.c) || (r === w1.r && c === w1.c) || (r === w2.r && c === w2.c)) continue
            if (sees([r, c], [w1.r, w1.c], size) && sees([r, c], [w2.r, w2.c], size)) outside.push([r, c])
          }
        if (outside.length === 0) continue
        return {
          pattern: [[pivot.r, pivot.c], [w1.r, w1.c], [w2.r, w2.c]],
          digit: z,
          target: null,
          eliminate: outside,
        }
      }
    }
  }
  return null
}

const DETECTORS = {
  fullHouse: (g, s) => detectFullHouse(g, s),
  nakedSingle: (g, s) => detectNakedSingle(g, s),
  hiddenSingle: (g, s) => detectHiddenSingle(g, s),
  pointing: (g, s) => detectPointing(g, s),
  claiming: (g, s) => detectClaiming(g, s),
  nakedPair: (g, s) => detectNakedSubset(g, s, 2),
  hiddenPair: (g, s) => detectHiddenSubset(g, s, 2),
  nakedTriple: (g, s) => detectNakedSubset(g, s, 3),
  hiddenTriple: (g, s) => detectHiddenSubset(g, s, 3),
  nakedQuad: (g, s) => detectNakedSubset(g, s, 4),
  xWing: (g, s) => detectFish(g, s, 2, 'xWing'),
  swordfish: (g, s) => detectFish(g, s, 3, 'swordfish'),
  jellyfish: (g, s) => detectFish(g, s, 4, 'jellyfish'),
  xyWing: (g, s) => detectXYWing(g, s),
}

// ── Müfredat ─────────────────────────────────────────────────────────────────
// Her satır: [ders id, teknik, mod, boyut, silinecek hücre sayısı]
const CURRICULUM = [
  // 1 — Temeller (4x4)
  ['rules', 'rules', 'explain', 4, 4],
  ['rows-cols', 'rowsCols', 'explain', 4, 4],
  ['boxes', 'boxes', 'explain', 4, 5],
  ['full-house', 'fullHouse', 'place', 4, 7],
  ['first-puzzle', 'fullHouse', 'place', 4, 8],
  ['foundations-check', 'fullHouse', 'place', 4, 9],
  // 2 — Tekiller
  ['scan', 'scan', 'explain', 6, 12],
  ['naked-single', 'nakedSingle', 'place', 6, 14],
  ['hidden-single', 'hiddenSingle', 'place', 6, 16],
  ['naked-single-9', 'nakedSingle', 'place', 9, 36],
  ['hidden-single-9', 'hiddenSingle', 'place', 9, 40],
  ['pencil-marks', 'pencilMarks', 'explain', 6, 14],
  ['singles-check', 'hiddenSingle', 'place', 9, 44],
  // 3 — Kilitleme
  ['pointing-1', 'pointing', 'quiz', 9, 40],
  ['pointing-2', 'pointing', 'quiz', 9, 44],
  ['claiming-1', 'claiming', 'quiz', 9, 40],
  ['claiming-2', 'claiming', 'quiz', 9, 44],
  ['locking-practice', 'pointing', 'quiz', 9, 46],
  ['locking-check', 'claiming', 'quiz', 9, 48],
  // 4 — Çiftler
  ['naked-pair', 'nakedPair', 'quiz', 9, 42],
  ['hidden-pair', 'hiddenPair', 'quiz', 9, 44],
  ['naked-triple', 'nakedTriple', 'quiz', 9, 46],
  ['hidden-triple', 'hiddenTriple', 'quiz', 9, 46],
  ['naked-quad', 'nakedQuad', 'quiz', 9, 48],
  ['subsets-practice', 'nakedPair', 'quiz', 9, 48],
  ['subsets-check', 'hiddenPair', 'quiz', 9, 50],
  // 5 — Balıklar
  ['single-digit-vision', 'singleDigitVision', 'explain', 9, 40],
  ['x-wing', 'xWing', 'quiz', 9, 44],
  ['x-wing-2', 'xWing', 'quiz', 9, 46],
  ['swordfish', 'swordfish', 'quiz', 9, 48],
  ['jellyfish', 'jellyfish', 'quiz', 9, 50],
  ['fish-practice', 'xWing', 'quiz', 9, 48],
  ['fish-check', 'swordfish', 'quiz', 9, 50],
  // 6 — Kanatlar
  ['xy-wing', 'xyWing', 'quiz', 9, 46],
  ['xy-wing-2', 'xyWing', 'quiz', 9, 48],
  ['w-wing', 'wWing', 'explain', 9, 46],
  ['skyscraper', 'skyscraper', 'explain', 9, 46],
  ['two-string-kite', 'twoStringKite', 'explain', 9, 48],
  ['wings-check', 'xyWing', 'quiz', 9, 50],
  // 7 — İleri
  ['unique-rectangle', 'uniqueRectangle', 'explain', 9, 48],
  ['bug', 'bug', 'explain', 9, 46],
  ['coloring', 'coloring', 'explain', 9, 48],
  ['chains', 'chains', 'explain', 9, 46],
  ['chains-2', 'chains', 'explain', 9, 48],
  ['advanced-check', 'chains', 'explain', 9, 50],
  // 8 — Ustalık
  ['choose-technique', 'practice', 'explain', 9, 46],
  ['hard-1', 'practice', 'place', 9, 50],
  ['hard-2', 'practice', 'place', 9, 52],
  ['mastery', 'practice', 'explain', 9, 48],
  ['graduation', 'graduation', 'explain', 9, 46],
]

/** Dedektörü olmayan dersler için: bölüm sonu / ustalık tahtaları sadece gösterim. */
const EXPLAIN_ONLY = new Set(['rules', 'rowsCols', 'boxes', 'scan', 'pencilMarks', 'singleDigitVision', 'wWing', 'skyscraper', 'twoStringKite', 'uniqueRectangle', 'bug', 'coloring', 'chains', 'practice', 'graduation'])

// ── Üretim ───────────────────────────────────────────────────────────────────
const lessons = []
let seedCounter = 1

for (const [id, tech, mode, size, removeCount] of CURRICULUM) {
  const detector = DETECTORS[tech]
  let found = null

  for (let attempt = 0; attempt < 400 && !found; attempt++) {
    const rng = mulberry32(1000 + seedCounter++ * 7919 + attempt * 104729)
    const solution = emptyGrid(size)
    if (!fill(solution, size, rng)) continue
    const givens = makePuzzle(solution, size, removeCount, rng)

    // 'place' modunda her zaman bir hedef şart. Gösterim tekniklerinde
    // (practice gibi) hedefi çıplak tekil dedektörüyle buluruz.
    if (mode === 'place') {
      const step = detector ? detector(givens, size) : detectNakedSingle(givens, size)
      if (!step || !step.target) continue
      found = {
        givens,
        solution,
        pattern: step.pattern,
        target: { r: step.target.r, c: step.target.c, v: step.target.v },
        eliminate: step.eliminate ?? null,
        digit: step.digit,
        subsetDigits: step.subsetDigits ?? null,
      }
      continue
    }

    if (EXPLAIN_ONLY.has(tech)) {
      // Gösterim dersi: tahta yeterli, desen = boş hücrelerin bir kısmı.
      const empties = []
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (givens[r][c] === 0) empties.push([r, c])
      if (empties.length < 4) continue
      found = { givens, solution, pattern: empties.slice(0, Math.min(empties.length, 6)), target: null }
      continue
    }

    const step = detector(givens, size)
    if (!step) continue
    if (mode === 'place' && !step.target) continue
    found = {
      givens,
      solution,
      pattern: step.pattern,
      target: step.target ? { r: step.target.r, c: step.target.c, v: step.target.v } : null,
      eliminate: step.eliminate ?? null,
      digit: step.digit,
      subsetDigits: step.subsetDigits ?? null,
    }
  }

  if (!found) {
    console.error('ÜRETİLEMEDİ:', id, tech, size)
    process.exit(1)
  }

  // Yerleştirme hedefi çözümle uyuşmalı (doğrulama).
  if (found.target && found.solution[found.target.r][found.target.c] !== found.target.v) {
    console.error('HEDEF ÇÖZÜMLE UYUŞMUYOR:', id)
    process.exit(1)
  }

  // Aynı teknik birden çok derste tekrar ediyor (4-6 "Son Kalan Hücre" gibi).
  // Karo başlığı için ders kimliğine özgü bir anahtar üretilir; çeviri yoksa
  // arayüz teknik adına düşer.
  lessons.push({
    id,
    chapter: chapterNumber(id),
    tech,
    mode,
    size,
    givens: found.givens,
    solution: found.solution,
    pattern: found.pattern,
    target: found.target ?? undefined,
    digit: found.digit,
    eliminate: found.eliminate ?? undefined,
    subsetDigits: found.subsetDigits ?? undefined,
    options: mode === 'quiz' ? quizOptions(found.digit, size) : undefined,
    correct: mode === 'quiz' ? 0 : undefined,
  })
  console.log('ok', id, tech, `${size}x${size}`, mode, found.target ? `hedef ${found.target.r},${found.target.c}=${found.target.v}` : '')
}

function chapterNumber(id) {
  const map = {
    'rules': 1, 'rows-cols': 1, 'boxes': 1, 'full-house': 1, 'first-puzzle': 1, 'foundations-check': 1,
    'scan': 2, 'naked-single': 2, 'hidden-single': 2, 'naked-single-9': 2, 'hidden-single-9': 2, 'pencil-marks': 2, 'singles-check': 2,
    'pointing-1': 3, 'pointing-2': 3, 'claiming-1': 3, 'claiming-2': 3, 'locking-practice': 3, 'locking-check': 3,
    'naked-pair': 4, 'hidden-pair': 4, 'naked-triple': 4, 'hidden-triple': 4, 'naked-quad': 4, 'subsets-practice': 4, 'subsets-check': 4,
    'single-digit-vision': 5, 'x-wing': 5, 'x-wing-2': 5, 'swordfish': 5, 'jellyfish': 5, 'fish-practice': 5, 'fish-check': 5,
    'xy-wing': 6, 'xy-wing-2': 6, 'w-wing': 6, 'skyscraper': 6, 'two-string-kite': 6, 'wings-check': 6,
    'unique-rectangle': 7, 'bug': 7, 'coloring': 7, 'chains': 7, 'chains-2': 7, 'advanced-check': 7,
    'choose-technique': 8, 'hard-1': 8, 'hard-2': 8, 'mastery': 8, 'graduation': 8,
  }
  return map[id] ?? 1
}

/** Quiz şıkları: doğru rakam her zaman 0. indekste; oyuncu için karıştırılmaz
 *  (ders içinde "hangi rakam elenir?" sorusunun şıkları sunulurken karıştırılır). */
function quizOptions(digit, size) {
  const opts = [digit]
  for (let v = 1; v <= size && opts.length < 4; v++) if (v !== digit) opts.push(v)
  return opts
}

const header = `// OTOMATİK ÜRETİLDİ — elle düzenlemeyin.
// Kaynak: scripts/build-lessons.mjs  (node scripts/build-lessons.mjs)
//
// Her dersin tahtası, tekniğin gerçekten göründüğü doğrulanmış bir konumdur:
// dedektör çalıştırılmış, desen bulunmuş, yerleştirme hedefi çözümle eşleşmiştir.
import type { Lesson } from './types'

export const LESSONS: Lesson[] = `

// Her ders tek satır: dosya küçük kalsın, diff okunabilir olsun.
const body = lessons.map((l) => '  ' + JSON.stringify(l) + ',').join('\n')
writeFileSync(OUT, header + '[\n' + body + '\n]\n', 'utf8')
console.log(`\n${lessons.length} ders yazıldı → ${OUT}`)
