// ─────────────────────────────────────────────────────────────────────────────
// ORTAK ÇÖZÜM — oyun durumu köprüsü
//
// Sunucudaki hamle kaydı (room.moves) doğrunun kendisidir: tahta ondan türetilir.
// Yerel olarak yalnızca "seçili hücre", "son yazdıklarım" (çakışma uyarısı için)
// ve imleç tutulur. Firestore'un yerel yankısı sayesinde yazdığın sayı gecikmesiz
// görünür; arkadaşınınki anlık görüntüyle gelir.
// ─────────────────────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createEmptyGrid, generateSudoku, type SudokuCell } from '../domain/sudoku'
import i18n from '../i18n'
import {
  applyMoves,
  canErase,
  cellKey,
  correctCount,
  COOP_HINTS,
  detectConflict,
  elapsedSeconds,
  lastUndoableMove,
  latestWrongMove,
  type CoopRoom,
  type CoopSide,
  type MyWrites,
} from './coopLogic'
import { clearMove, sendCursor, sendHintMove, sendMove, sendWrongMove } from './coopRoom'

/** Arkadaşıma imleç gönderme aralığı (ms) */
const CURSOR_MS = 500

export interface UseCoopGameOptions {
  room: CoopRoom | null
  mySide: CoopSide | null
  /** Yazma hatası olursa kullanıcıya gösterilecek mesaj */
  onError?: (message: string) => void
}

export function useCoopGame({ room, mySide, onError }: UseCoopGameOptions) {
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [conflictKey, setConflictKey] = useState<string | null>(null)
  // Süre, bu cihazın oyunun başladığını gördüğü andan sayılır. Böylece iki cihazın
  // saat farkı süreyi etkilemez (sunucu startedAt'i cihaz saatinden bağımsızdır).
  const [localStart, setLocalStart] = useState(0)

  /** Kendi yazdığım hücreler: aynı hücreye arkadaşım yazarsa uyarı verilir. */
  const myWritesRef = useRef<MyWrites>({})
  const cursorTimerRef = useRef<number | null>(null)
  const cursorSentRef = useRef<string | null>(null)
  const errRef = useRef(onError)
  errRef.current = onError

  const fail = useCallback((message: string) => errRef.current?.(message), [])

  const puzzle = useMemo(() => {
    if (!room || room.seed <= 0) return null
    return generateSudoku(room.gridSize, room.difficulty, room.seed)
  }, [room?.seed, room?.gridSize, room?.difficulty]) // eslint-disable-line react-hooks/exhaustive-deps

  const solution = useMemo(
    () => puzzle?.solution ?? createEmptyGrid(room?.gridSize ?? 9),
    [puzzle, room?.gridSize],
  )
  const board = useMemo(
    () => (puzzle && room ? applyMoves(puzzle.puzzle, room.moves) : createEmptyGrid(room?.gridSize ?? 9)),
    [puzzle, room?.moves, room?.gridSize], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // Süre başlangıcı: oyunun başladığını CANLI gördüysem kendi saatimden başlat
  // (iki cihazın saati farklı olsa da süre eşit başlar). Odaya sonradan (devam
  // ederken / yenilemeden sonra) girdiysem odadaki startedAt SUNUCU saatidir;
  // cihazın kendi saatine çevirmek için yerel-sunucu farkı (skew) eklenir.
  // skew, kendi kalp atışımızın sunucu damgası snapshot'a düşünce ölçülür.
  const seenStatusRef = useRef<{ seed: number; status: string } | null>(null)
  const witnessedStartRef = useRef<{ seed: number; start: number } | null>(null)
  const [skew, setSkew] = useState(0)

  // Kalp atışı sunucu damgası: bu cihazın saati sunucudan ne kadar ileri/geri?
  const mySeen = mySide === 'host' ? room?.host?.seen : mySide === 'guest' ? room?.guest?.seen : undefined
  useEffect(() => {
    if (!mySeen || mySeen < 1e12) return
    const measured = Date.now() - mySeen
    // Mantıksız (24 saatten büyük) farkı yoksay; küçük dalgalanmalarda state'i oynatma.
    if (Math.abs(measured) > 24 * 3600 * 1000) return
    setSkew((prev) => (Math.abs(prev - measured) > 500 ? measured : prev))
  }, [mySeen])

  useEffect(() => {
    if (!room) {
      seenStatusRef.current = null
      witnessedStartRef.current = null
      setLocalStart(0)
      return
    }
    const prev = seenStatusRef.current
    seenStatusRef.current = { seed: room.seed, status: room.status }
    if (room.status !== 'playing') {
      witnessedStartRef.current = null
      setLocalStart(0)
      return
    }
    const transitioned = !!prev && prev.seed === room.seed && prev.status !== 'playing'
    if (transitioned) witnessedStartRef.current = { seed: room.seed, start: Date.now() }
    const witnessed = witnessedStartRef.current?.seed === room.seed
    if (witnessed) {
      // Canlı gören cihaz: başlangıç anı sabittir, skew değişince sıfırlanmaz.
      setLocalStart(witnessedStartRef.current!.start)
    } else {
      // Sonradan gelen cihaz: sunucu başlangıcını kendi saatine çevir.
      const serverStart = room.startedAt + skew
      setLocalStart(room.startedAt <= 0 ? Date.now() : serverStart)
    }
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [room?.status, room?.seed, room?.startedAt, skew]) // eslint-disable-line react-hooks/exhaustive-deps

  // Çakışma: aynı hücreye ikimiz de yazdıysak (son yazan kazanır) kısa uyarı.
  useEffect(() => {
    if (!room || !mySide) return
    const key = detectConflict(myWritesRef.current, room.moves, mySide)
    if (!key) return
    setConflictKey(key)
    delete myWritesRef.current[key]
    const t = window.setTimeout(() => setConflictKey(null), 4000)
    return () => window.clearTimeout(t)
  }, [room?.moves, mySide]) // eslint-disable-line react-hooks/exhaustive-deps

  // Yeni tur/bulmaca gelince yerel izler sıfırlanır.
  useEffect(() => {
    myWritesRef.current = {}
    setSelected(null)
    setConflictKey(null)
    cursorSentRef.current = null
  }, [room?.seed])

  const remember = useCallback((key: string, v: number) => {
    const writes = myWritesRef.current
    writes[key] = { v, at: Date.now() }
    // Eski kayıtları at (harita sonsuz büyümesin).
    const cutoff = Date.now() - 60_000
    for (const [k, w] of Object.entries(writes)) if (w.at < cutoff) delete writes[k]
  }, [])

  const selectCell = useCallback(
    (r: number, c: number) => {
      setSelected({ r, c })
      if (!room || !mySide) return
      const key = cellKey(r, c)
      if (cursorSentRef.current === key) return
      if (cursorTimerRef.current !== null) window.clearTimeout(cursorTimerRef.current)
      cursorTimerRef.current = window.setTimeout(() => {
        cursorTimerRef.current = null
        cursorSentRef.current = key
        void sendCursor(room.code, mySide, r, c)
      }, CURSOR_MS)
    },
    [room?.code, mySide], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const canPlay = !!room && room.status === 'playing' && !!mySide

  const inputNumber = useCallback(
    (num: number) => {
      if (!canPlay || !room || !mySide || !selected) return
      const { r, c } = selected
      const cell = board[r]?.[c]
      if (!cell || cell.isFixed) return
      const correct = solution[r]?.[c]?.value
      // Aynı sayı zaten oradaysa bir şey yapma; doğru çözülmüş hücrenin üzerine
      // yanlış sayı yazılarak ortak hata hakkı boşa harcanamaz.
      if (cell.value === num || cell.value === correct) return
      const key = cellKey(r, c)
      const at = Date.now()
      remember(key, num)
      const move = { v: num, by: mySide, at }
      const send = num === correct ? sendMove(room.code, key, move) : sendWrongMove(room.code, key, move)
      void send.catch(() => fail(i18n.t('coop.moveSaveError')))
    },
    [canPlay, room, mySide, selected, board, solution, remember, fail],
  )

  const undo = useCallback(() => {
    if (!canPlay || !room || !mySide) return
    const key = lastUndoableMove(room.moves, mySide)
    if (!key) return
    delete myWritesRef.current[key]
    void clearMove(room.code, key).catch(() => fail(i18n.t('coop.moveSaveError')))
  }, [canPlay, room, mySide, fail])

  const erase = useCallback(() => {
    if (!canPlay || !room || !mySide || !selected) return
    const { r, c } = selected
    if (!canErase(room.moves, mySide, board, r, c)) {
      fail(i18n.t('coop.ownCellOnly'))
      return
    }
    const key = cellKey(r, c)
    delete myWritesRef.current[key]
    void clearMove(room.code, key).catch(() => fail(i18n.t('coop.moveSaveError')))
  }, [canPlay, room, mySide, selected, board, fail])

  const useHint = useCallback(() => {
    if (!canPlay || !room || !mySide || !selected) return
    if (room.hintsLeft <= 0) return
    const { r, c } = selected
    const cell = board[r]?.[c]
    if (!cell || cell.isFixed || cell.value !== 0) return
    const v = solution[r]?.[c]?.value
    if (!v) return
    const key = cellKey(r, c)
    remember(key, v)
    void sendHintMove(room.code, key, { v, by: mySide, at: Date.now(), hint: true }).catch(() =>
      fail(i18n.t('coop.moveSaveError')),
    )
  }, [canPlay, room, mySide, selected, board, solution, remember, fail])

  const wrong = useMemo(() => latestWrongMove(room?.moves ?? {}, solution), [room?.moves, solution])

  const progress = useMemo(() => {
    const size = room?.gridSize ?? 9
    const total = size * size
    const givens = board.flat().filter((c: SudokuCell) => c.isFixed).length
    return { filled: correctCount(board, solution), total: Math.max(0, total - givens) }
  }, [board, solution, room?.gridSize])

  const canUndo = !!room && !!mySide && lastUndoableMove(room.moves, mySide) !== null
  const canEraseSelected =
    !!room && !!mySide && !!selected && canErase(room.moves, mySide, board, selected.r, selected.c)

  return {
    puzzle,
    board,
    solution,
    selected,
    wrong,
    progress,
    elapsed: localStart > 0 ? Math.max(0, Math.floor((now - localStart) / 1000)) : 0,
    /** Bu cihazda oyunun başladığı an (ms) — bitiş süresi hesabı için. */
    localStart,
    hintsRemaining: room?.hintsLeft ?? COOP_HINTS,
    hintsTotal: COOP_HINTS,
    canUndo,
    canEraseSelected,
    conflictKey,
    selectCell,
    inputNumber,
    undo,
    erase,
    useHint,
  }
}

export type CoopGameApi = ReturnType<typeof useCoopGame>
