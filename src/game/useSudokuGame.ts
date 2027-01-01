import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  cloneGrid,
  generateSudoku,
  isBoardFull,
  loseScore,
  matchesSolution,
  winBadge,
  winScore,
  type Difficulty,
  type SudokuCell,
} from '../domain/sudoku'
import { insertStat, loadStats, streakBadgeOverride, type GameStat } from '../store/stats'
import { consumeBuffs, OPENER_CELLS, TIME_SHIELD_SECONDS, resolveStreak, type Wallet } from '../store/wallet'

export interface PlayingState {
  gameId: number
  board: SudokuCell[][]
  solution: SudokuCell[][]
  gridSize: number
  difficulty: Difficulty
  selectedRow: number
  selectedCol: number
  hintsRemaining: number
  hintsTotal: number
  mistakeLimit: number
  scoreMult: number
  freeHints: number
  /** Turun ilk TIME_SHIELD_SECONDS saniyesi skor cezasından muaf. */
  timeShield: boolean
  /** Kalan "hata sayılmayan yanlış giriş" hakkı. */
  errorAbsorb: number
  /** Kalan "ikinci şans" sayısı. */
  revives: number
  /** Bu turda ikinci şans kullanıldı mı? (arayüzde bilgi amaçlı) */
  reviveUsed: boolean
  /** Otomatik Açma bu turda uygulandı mı? (gösterim için) */
  opener: boolean
  timeElapsed: number
  gameWon: boolean
  gameLost: boolean
  score: number
  badge: string | null
  mistakes: number
  errorRow: number
  errorCol: number
  history: SudokuCell[][][]
  /** Geri alınan hamleler (⇧⌘Z / Ctrl+Y ile yeniden uygulanır). */
  future: SudokuCell[][][]
}

/** Buluta yüklenecek bitmiş oyun kaydı (local id'siz). */
export type SavedStat = Omit<GameStat, 'id'>

/** Zaman Kalkanı açıksa skor hesabında ilk TIME_SHIELD_SECONDS saniye sayılmaz. */
function scoringTime(s: { timeElapsed: number; timeShield: boolean }): number {
  return s.timeShield ? Math.max(0, s.timeElapsed - TIME_SHIELD_SECONDS) : s.timeElapsed
}

function randomSize(): number {
  return Math.random() < 0.5 ? 6 : 9
}

function randomDifficulty(): Difficulty {
  return (['KOLAY', 'ORTA', 'ZOR'] as Difficulty[])[Math.floor(Math.random() * 3)]
}

export function useSudokuGame(
  wallet: Wallet,
  onFreezesUsed: (days: number[]) => void,
  onStatSaved?: (s: SavedStat) => void,
) {
  const [state, setState] = useState<PlayingState | null>(null)
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<GameStat[]>(() => loadStats())
  const timerRef = useRef<number | null>(null)
  // Duvar saati tabanlı süre: sekme arka plana atılınca setInterval yavaşlasa ya
  // da askıya alınsa bile geçen süre gerçek zamandır (düello/ortak çözümle aynı).
  // Saat, oyuncu tahtaya ilk dokunduğunda başlar; oyun ekranından çıkınca duraklar.
  // Böylece onboarding / günlük ödül / mağaza gibi ekranlarda süre yanmaz.
  const elapsedBaseMsRef = useRef(0)
  const runningSinceRef = useRef<number | null>(null)
  const clockEngagedRef = useRef(false)
  const roundOverRef = useRef(false)
  const gameIdRef = useRef(0)
  const savedRef = useRef(onStatSaved)
  savedRef.current = onStatSaved
  const freezesUsedRef = useRef(onFreezesUsed)
  freezesUsedRef.current = onFreezesUsed

  // Saf hesap: cüzdana yazmaz. Dondurma tüketimi aşağıdaki effect'te yapılır.
  const streakInfo = useMemo(() => resolveStreak(stats, wallet), [stats, wallet])
  const streak = streakInfo.streak
  const freezes = streakInfo.freezes
  const pendingFreezeKey = streakInfo.pendingFreezeDays.join(',')

  useEffect(() => {
    if (!pendingFreezeKey) return
    freezesUsedRef.current(pendingFreezeKey.split(',').map(Number))
  }, [pendingFreezeKey])

  const clearTick = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const elapsedNowMs = () =>
    elapsedBaseMsRef.current + (runningSinceRef.current !== null ? Date.now() - runningSinceRef.current : 0)
  const elapsedNowSec = () => Math.floor(elapsedNowMs() / 1000)

  /** Saati durdurur ve geçen süreyi biriktirir (tekrar çağrılması zararsız). */
  const stopTimer = () => {
    if (runningSinceRef.current !== null) {
      elapsedBaseMsRef.current += Date.now() - runningSinceRef.current
      runningSinceRef.current = null
    }
    clearTick()
  }

  // Sayaç görünümü yalnızca saniye değişince güncellenir; bir sonraki tam saniye
  // sınırına hizalanır. (Her 200ms'de bir tüm ekranı yeniden çizmek gereksizdi;
  // geçen süre her zaman duvar saatinden okunur, tik sıklığı doğruluğu etkilemez.)
  const startTicking = () => {
    clearTick()
    const tick = () => {
      setState((s) =>
        s && !s.gameWon && !s.gameLost && runningSinceRef.current !== null
          ? { ...s, timeElapsed: elapsedNowSec() }
          : s,
      )
      if (runningSinceRef.current !== null) {
        const toNextSecond = 1000 - (elapsedNowMs() % 1000)
        timerRef.current = window.setTimeout(tick, toNextSecond)
      }
    }
    timerRef.current = window.setTimeout(tick, 1000 - (elapsedNowMs() % 1000))
  }

  /** İlk oyuncu etkileşiminde saati başlatır (tur bitmişse veya zaten çalışıyorsa dokunmaz). */
  const engageClock = () => {
    if (roundOverRef.current || runningSinceRef.current !== null) return
    clockEngagedRef.current = true
    runningSinceRef.current = Date.now()
    startTicking()
  }

  /** Oyun ekranına dönünce: saat daha önce başladıysa kaldığı yerden devam eder. */
  const resumeClock = useCallback(() => {
    if (roundOverRef.current || !clockEngagedRef.current || runningSinceRef.current !== null) return
    runningSinceRef.current = Date.now()
    startTicking()
  }, [])

  /** Oyun ekranından çıkınca saati duraklatır. */
  const pauseClock = useCallback(() => {
    if (runningSinceRef.current === null) return
    stopTimer()
    setState((s) => (s && !s.gameWon && !s.gameLost ? { ...s, timeElapsed: elapsedNowSec() } : s))
  }, [])

  // Android'deki gibi: her yeni oyun rastgele boyut + rastgele zorluk
  const startNewGame = useCallback((options?: { consumeArmed?: boolean }) => {
    // Uygulama açılışında kendi kendine kurulan tur kuşanılmış güçlendirmeleri
    // HARCAMAZ: kullanıcı bir tur başlatmadığı hâlde harcanmaları sürpriz olurdu.
    const consumeArmed = options?.consumeArmed !== false
    setLoading(true)
    stopTimer()
    elapsedBaseMsRef.current = 0
    runningSinceRef.current = null
    clockEngagedRef.current = false
    roundOverRef.current = false
    // Üretim bir kare donmasın diye bir sonraki tick'te yap
    window.setTimeout(() => {
      const size = randomSize()
      const difficulty = randomDifficulty()
      const { puzzle, solution } = generateSudoku(size, difficulty)
      gameIdRef.current += 1
      const buffs = consumeBuffs(consumeArmed)
      if (buffs.opener) {
        // Açılış hediyesi: rastgele 2 boş hücreyi çözümlü aç
        const empties: [number, number][] = []
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (puzzle[r][c].value === 0) empties.push([r, c])
          }
        }
        for (let i = empties.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[empties[i], empties[j]] = [empties[j], empties[i]]
        }
        for (const [r, c] of empties.slice(0, OPENER_CELLS)) {
          puzzle[r][c].value = solution[r][c].value
        }
      }
      setState({
        gameId: gameIdRef.current,
        board: puzzle,
        solution,
        gridSize: size,
        difficulty,
        selectedRow: -1,
        selectedCol: -1,
        hintsRemaining: buffs.hintsStart,
        hintsTotal: buffs.hintsStart,
        mistakeLimit: buffs.mistakeLimit,
        scoreMult: buffs.scoreMult,
        freeHints: buffs.freeHints,
        timeShield: buffs.timeShield,
        errorAbsorb: buffs.errorAbsorb,
        revives: buffs.revives,
        reviveUsed: false,
        opener: buffs.opener,
        timeElapsed: 0,
        gameWon: false,
        gameLost: false,
        score: 0,
        badge: null,
        mistakes: 0,
        errorRow: -1,
        errorCol: -1,
        history: [],
        future: [],
      })
      setLoading(false)
      // Saat burada başlamaz: oyuncunun tahtaya ilk dokunuşunu bekler.
    }, 30)
  }, [])

  useEffect(() => {
    startNewGame({ consumeArmed: false })
    return stopTimer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectCell = useCallback((r: number, c: number) => {
    engageClock()
    setState((s) => (s && !s.gameWon && !s.gameLost ? { ...s, selectedRow: r, selectedCol: c, errorRow: -1, errorCol: -1 } : s))
  }, [])

  const undo = useCallback(() => {
    setState((s) => {
      if (!s || s.gameWon || s.gameLost || s.history.length === 0) return s
      const prev = s.history[s.history.length - 1]
      return {
        ...s,
        board: cloneGrid(prev),
        history: s.history.slice(0, -1),
        // Geri alınan tahta "yinele" yığınına gider.
        future: [...s.future, cloneGrid(s.board)],
        errorRow: -1,
        errorCol: -1,
      }
    })
  }, [])

  /** Geri alınan son hamleyi yeniden uygular (⇧⌘Z / Ctrl+Y). */
  const redo = useCallback(() => {
    setState((s) => {
      if (!s || s.gameWon || s.gameLost || s.future.length === 0) return s
      const next = s.future[s.future.length - 1]
      return {
        ...s,
        board: cloneGrid(next),
        history: [...s.history, cloneGrid(s.board)],
        future: s.future.slice(0, -1),
        errorRow: -1,
        errorCol: -1,
      }
    })
  }, [])

  const erase = useCallback(() => {
    setState((s) => {
      if (!s || s.gameWon || s.gameLost || s.selectedRow < 0) return s
      if (s.board[s.selectedRow][s.selectedCol].isFixed) return s
      const next = cloneGrid(s.board)
      next[s.selectedRow][s.selectedCol].value = 0
      return { ...s, board: next, history: [...s.history, cloneGrid(s.board)], future: [], errorRow: -1, errorCol: -1 }
    })
  }, [])

  const persistFinished = (
    payload: Omit<GameStat, 'id' | 'timestamp'>,
  ): GameStat[] => {
    const timestamp = Date.now()
    const updated = insertStat({ ...payload, timestamp })
    setStats(updated)
    savedRef.current?.({ ...payload, timestamp })
    return updated
  }

  const inputNumber = useCallback((num: number) => {
    engageClock()
    setState((s) => {
      if (!s || s.gameWon || s.gameLost || s.selectedRow < 0) return s
      if (s.board[s.selectedRow][s.selectedCol].isFixed) return s
      const correct = s.solution[s.selectedRow][s.selectedCol].value
      if (num !== correct) {
        const next = cloneGrid(s.board)
        next[s.selectedRow][s.selectedCol].value = num
        // Hata Emniyeti: bu hata sayılmaz (hücre yine işaretlenir, oyuncu düzeltebilir).
        if (s.errorAbsorb > 0) {
          return {
            ...s,
            board: next,
            errorAbsorb: s.errorAbsorb - 1,
            errorRow: s.selectedRow,
            errorCol: s.selectedCol,
            history: [...s.history, cloneGrid(s.board)], future: [],
          }
        }
        const mistakes = s.mistakes + 1
        if (mistakes >= s.mistakeLimit) {
          // İkinci Şans: bir kez kaybedince tur devam eder, hata sayacı sıfırlanır.
          if (s.revives > 0) {
            return {
              ...s,
              board: next,
              mistakes: 0,
              revives: s.revives - 1,
              reviveUsed: true,
              errorRow: s.selectedRow,
              errorCol: s.selectedCol,
              history: [...s.history, cloneGrid(s.board)], future: [],
            }
          }
          const penalty = loseScore(s.gridSize, s.difficulty)
          const elapsed = elapsedNowSec()
          const lost: PlayingState = {
            ...s,
            board: next,
            errorRow: s.selectedRow,
            errorCol: s.selectedCol,
            mistakes,
            timeElapsed: elapsed,
            gameLost: true,
            score: penalty,
            badge: 'Başarısız',
          }
          persistFinished({
            gridSize: s.gridSize,
            difficulty: s.difficulty,
            timeTakenSeconds: elapsed,
            hintsUsed: s.hintsTotal - s.hintsRemaining,
            score: penalty,
            badge: 'Başarısız',
          })
          roundOverRef.current = true
          stopTimer()
          return lost
        }
        return {
          ...s,
          board: next,
          errorRow: s.selectedRow,
          errorCol: s.selectedCol,
          mistakes,
          history: [...s.history, cloneGrid(s.board)], future: [],
        }
      }
      const next = cloneGrid(s.board)
      next[s.selectedRow][s.selectedCol].value = num
      const won = isBoardFull(next) && matchesSolution(next, s.solution)
      if (!won) {
        return { ...s, board: next, errorRow: -1, errorCol: -1, history: [...s.history, cloneGrid(s.board)] }
      }
      const hintsUsed = s.hintsTotal - s.hintsRemaining
      const elapsed = elapsedNowSec()
      const scoreTime = scoringTime({ timeElapsed: elapsed, timeShield: s.timeShield })
      const score = Math.round(winScore(s.gridSize, s.difficulty, scoreTime, hintsUsed) * s.scoreMult)
      let badge = winBadge(scoreTime, hintsUsed, s.difficulty)
      const override = streakBadgeOverride(loadStats(), wallet.freezeLog)
      if (override) badge = override
      persistFinished({
        gridSize: s.gridSize,
        difficulty: s.difficulty,
        timeTakenSeconds: elapsed,
        hintsUsed,
        score,
        badge,
      })
      roundOverRef.current = true
      stopTimer()
      return { ...s, board: next, errorRow: -1, errorCol: -1, history: [...s.history, cloneGrid(s.board)], future: [], timeElapsed: elapsed, gameWon: true, score, badge }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const useHint = useCallback(() => {
    engageClock()
    setState((s) => {
      if (!s || s.gameWon || s.gameLost || s.selectedRow < 0) return s
      if (s.hintsRemaining <= 0 && s.freeHints <= 0) return s
      const cell = s.board[s.selectedRow][s.selectedCol]
      if (cell.isFixed || cell.value !== 0) return s
      const correct = s.solution[s.selectedRow][s.selectedCol].value
      const next = cloneGrid(s.board)
      next[s.selectedRow][s.selectedCol].value = correct
      // Ücretsiz ipucu varsa stoktan düşmez, skora işlemez
      const useFree = s.freeHints > 0
      const hintsRemaining = useFree ? s.hintsRemaining : s.hintsRemaining - 1
      const freeHints = useFree ? s.freeHints - 1 : s.freeHints
      const won = isBoardFull(next) && matchesSolution(next, s.solution)
      if (!won) {
        return { ...s, board: next, hintsRemaining, freeHints, errorRow: -1, errorCol: -1, history: [...s.history, cloneGrid(s.board)] }
      }
      const hintsUsed = s.hintsTotal - hintsRemaining
      const elapsed = elapsedNowSec()
      const scoreTime = scoringTime({ timeElapsed: elapsed, timeShield: s.timeShield })
      const score = Math.round(winScore(s.gridSize, s.difficulty, scoreTime, hintsUsed) * s.scoreMult)
      let badge = winBadge(scoreTime, hintsUsed, s.difficulty)
      const override = streakBadgeOverride(loadStats(), wallet.freezeLog)
      if (override) badge = override
      persistFinished({
        gridSize: s.gridSize,
        difficulty: s.difficulty,
        timeTakenSeconds: elapsed,
        hintsUsed,
        score,
        badge,
      })
      roundOverRef.current = true
      stopTimer()
      return { ...s, board: next, hintsRemaining, freeHints, timeElapsed: elapsed, gameWon: true, score, badge, history: [...s.history, cloneGrid(s.board)] }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refreshStats = useCallback(() => setStats(loadStats()), [])

  return { state, loading, stats, streak, freezes, refreshStats, setStats, selectCell, undo, redo, erase, inputNumber, useHint, startNewGame, pauseClock, resumeClock }
}

export type GameApi = ReturnType<typeof useSudokuGame>
