// Android'deki SudokuBoard + SudokuGenerator birebir portu
export interface SudokuCell {
  row: number
  col: number
  value: number
  isFixed: boolean
}

export function createEmptyGrid(size: number): SudokuCell[][] {
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => ({ row: r, col: c, value: 0, isFixed: false })),
  )
}

export function cloneGrid(grid: SudokuCell[][]): SudokuCell[][] {
  return grid.map((row) => row.map((c) => ({ ...c })))
}

export function boxDims(size: number): { boxWidth: number; boxHeight: number } {
  if (size === 9) return { boxWidth: 3, boxHeight: 3 }
  if (size === 4) return { boxWidth: 2, boxHeight: 2 } // 4x4 (eğitmen dersleri)
  return { boxWidth: 3, boxHeight: 2 } // 6x6
}

export function isValidAt(grid: SudokuCell[][], size: number, row: number, col: number, num: number): boolean {
  for (let c = 0; c < size; c++) {
    if (grid[row][c].value === num && c !== col) return false
  }
  for (let r = 0; r < size; r++) {
    if (grid[r][col].value === num && r !== row) return false
  }
  const { boxWidth, boxHeight } = boxDims(size)
  const startRow = Math.floor(row / boxHeight) * boxHeight
  const startCol = Math.floor(col / boxWidth) * boxWidth
  for (let r = startRow; r < startRow + boxHeight; r++) {
    for (let c = startCol; c < startCol + boxWidth; c++) {
      if (grid[r][c].value === num && (r !== row || c !== col)) return false
    }
  }
  return true
}

// Tohumlu rastgele sayı üreteci (mulberry32). Aynı tohum -> aynı bulmaca.
// Düello modunda iki cihazın aynı tahtayı görmesi için kullanılır.
export type Rng = () => number

export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function fillBoard(grid: SudokuCell[][], size: number, rng: Rng): boolean {
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (grid[row][col].value === 0) {
        const nums = shuffled(Array.from({ length: size }, (_, i) => i + 1), rng)
        for (const num of nums) {
          if (isValidAt(grid, size, row, col, num)) {
            grid[row][col].value = num
            if (fillBoard(grid, size, rng)) return true
            grid[row][col].value = 0
          }
        }
        return false
      }
    }
  }
  return true
}

export type Difficulty = 'KOLAY' | 'ORTA' | 'ZOR'

export function removeCountFor(size: number, difficulty: Difficulty, rng: Rng = Math.random): number {
  const rand = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1))
  if (size === 9) {
    if (difficulty === 'KOLAY') return rand(30, 40)
    if (difficulty === 'ORTA') return rand(41, 50)
    return rand(51, 60)
  }
  if (size === 4) {
    if (difficulty === 'KOLAY') return rand(4, 5)
    if (difficulty === 'ORTA') return rand(6, 7)
    return rand(8, 9)
  }
  if (difficulty === 'KOLAY') return rand(10, 14)
  if (difficulty === 'ORTA') return rand(15, 17)
  return rand(18, 22)
}

// `seed` verilmezse eskisi gibi rastgele üretir (anasayfa akışı değişmez).
export function generateSudoku(
  size: number,
  difficulty: Difficulty,
  seed?: number,
): { puzzle: SudokuCell[][]; solution: SudokuCell[][] } {
  const rng: Rng = seed === undefined ? Math.random : seededRng(seed)
  const grid = createEmptyGrid(size)
  fillBoard(grid, size, rng)
  const solution = cloneGrid(grid)

  // Tek çözümlü garantisi: her silmede çözümü say, 2. çözüm çıkarsa geri al
  const target = removeCountFor(size, difficulty, rng)
  const order = shuffled(
    Array.from({ length: size * size }, (_, i) => [Math.floor(i / size), i % size] as [number, number]),
    rng,
  )
  let removed = 0
  for (const [r, c] of order) {
    if (removed >= target) break
    const backup = grid[r][c].value
    grid[r][c].value = 0
    if (countSolutions(grid, size, 2) !== 1) {
      grid[r][c].value = backup
    } else {
      removed++
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c].value !== 0) grid[r][c].isFixed = true
    }
  }
  return { puzzle: grid, solution }
}

function toValues(grid: SudokuCell[][], size: number): number[][] {
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => grid[r][c].value),
  )
}

export function countSolutions(grid: SudokuCell[][], size: number, limit: number): number {
  // Bit maskeli + MRV (en az adaylı hücre önce) geri izleme.
  // Eski sürüm ilk boş hücreden başlayıp her adayda tüm satır/sütun/kutuyu
  // tarıyordu; 9×9 ZOR bulmacada tek bir çözüm sayımı saniyeye yaklaşabiliyor,
  // "Yeni Oyun"da ana iş parçacığını kilitliyordu. Bu sürüm aynı sonucu
  // mikrosaniyeler içinde verir.
  const { boxWidth, boxHeight } = boxDims(size)
  const boxesPerRow = Math.floor(size / boxWidth)
  const cells = size * size
  const vals = new Int8Array(cells)
  const rowMask = new Int32Array(size)
  const colMask = new Int32Array(size)
  const boxMask = new Int32Array(size)
  const boxOf = new Int32Array(cells)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c
      const b = Math.floor(r / boxHeight) * boxesPerRow + Math.floor(c / boxWidth)
      boxOf[i] = b
      const v = grid[r][c].value
      if (v < 1 || v > size) continue
      const m = 1 << (v - 1)
      // Başlangıç tahtası çelişkiliyse hiç çözüm yok.
      if ((rowMask[r] & m) !== 0 || (colMask[c] & m) !== 0 || (boxMask[b] & m) !== 0) return 0
      rowMask[r] |= m
      colMask[c] |= m
      boxMask[b] |= m
      vals[i] = v
    }
  }

  const full = (1 << size) - 1
  const popcount = (x: number): number => {
    let n = 0
    while (x !== 0) {
      x &= x - 1
      n++
    }
    return n
  }
  let count = 0

  const solve = (): boolean => {
    // En dar hücreyi seç (MRV): dallanma patlamasını önler.
    let best = -1
    let bestMask = 0
    let bestCount = size + 1
    for (let i = 0; i < cells; i++) {
      if (vals[i] !== 0) continue
      const r = (i / size) | 0
      const c = i % size
      const mask = full & ~(rowMask[r]! | colMask[c]! | boxMask[boxOf[i]!]!)
      if (mask === 0) return false
      const n = popcount(mask)
      if (n < bestCount) {
        bestCount = n
        best = i
        bestMask = mask
        if (n === 1) break
      }
    }
    if (best < 0) {
      count++
      return count >= limit
    }
    const r = (best / size) | 0
    const c = best % size
    const b = boxOf[best]!
    let m = bestMask
    while (m !== 0) {
      const low = m & -m
      m ^= low
      vals[best] = 32 - Math.clz32(low)
      rowMask[r] |= low
      colMask[c] |= low
      boxMask[b] |= low
      if (solve()) return true
      rowMask[r] ^= low
      colMask[c] ^= low
      boxMask[b] ^= low
      vals[best] = 0
    }
    return false
  }

  solve()
  return count
}

export function isBoardFull(grid: SudokuCell[][]): boolean {
  return grid.every((row) => row.every((c) => c.value !== 0))
}

export function matchesSolution(board: SudokuCell[][], solution: SudokuCell[][]): boolean {
  return board.every((row, r) => row.every((c, col) => c.value === solution[r][col].value))
}

export function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// Skor formülleri Android ile aynı
export function winScore(gridSize: number, difficulty: Difficulty, timeRaw: number, hintsUsed: number): number {
  const base =
    difficulty === 'KOLAY'
      ? gridSize === 9
        ? 1000
        : 500
      : difficulty === 'ORTA'
        ? gridSize === 9
          ? 2000
          : 1000
        : gridSize === 9
          ? 3000
          : 1500
  let final = base - timeRaw * 2 - hintsUsed * 15
  if (final < 100) final = 100
  return final
}

export function loseScore(gridSize: number, difficulty: Difficulty): number {
  if (difficulty === 'KOLAY') return gridSize === 6 ? -300 : -200
  if (difficulty === 'ORTA') return gridSize === 6 ? -150 : -100
  return gridSize === 6 ? -50 : -25
}

export function winBadge(timeRaw: number, hintsUsed: number, difficulty: Difficulty): string {
  if (timeRaw < 180 && hintsUsed === 0) return 'Hızlı Zekâ'
  if (hintsUsed === 0) return 'Kusursuz Seçim'
  if (difficulty === 'ZOR' && timeRaw < 300) return 'Sudoku Ustası'
  return 'Tamamlandı'
}
