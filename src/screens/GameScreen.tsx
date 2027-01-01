import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarChart3, BatteryCharging, Check, Coins, EllipsisVertical, Flame, Gift, GraduationCap, Handshake, Hourglass, LifeBuoy, Medal, Megaphone, Plus, Power, Settings as SettingsIcon, Share2, Shield, ShieldCheck, Snowflake, Star, Swords, Timer, Trophy, Users, Volume2, VolumeX, X, Zap } from 'lucide-react'
import { formatTime } from '../domain/sudoku'
import type { GameApi } from '../game/useSudokuGame'
import type { AppSettings, ThemeColor, ThemeMode } from '../store/settings'
import { tactileFeedback } from '../store/feedback'
import { resumeAmbientAudio, startAmbient, type AmbientKind } from '../store/ambient'
import { MAX_BUFFS, claimAchievementRewards, setNextUse, type BuffKind, type Wallet } from '../store/wallet'
import { achievementReward, evaluateAchievements, loadSeenBadges, saveSeenBadges, type EvaluatedAchievement } from '../store/achievements'
import { randomFact } from '../store/foxFacts'
import type { AuthUser } from '../store/firebase'
import { BoardView } from '../components/BoardView'
import { StreakReminderBanner } from '../components/StreakReminderBanner'
import { ActionBar, NumberPad } from '../components/Controls'
import { FoxLogo } from '../components/FoxLogo'
import { KeyboardHint } from '../components/KeyboardHint'
import { celebrate } from '../components/celebrate'
import type { FeatureFlags } from '../store/appConfig'
import { usePhotoUrl, initialOf } from '../components/usePhotoUrl'
import { useEscapeKey } from '../components/a11y'
import type { Equipped } from '../domain/accessories'
import { GoogleLogo } from '../components/GoogleLogo'
import { difficultyLabel, isFailedRating, ratingLabel } from '../i18n/labels'
import i18n from '../i18n'

// DÜELLO ve ORTAK ÇÖZÜM modülleri izole: bu rotalar App.tsx'te ayrı paket olarak yüklenir.
type Nav = 'game' | 'streak' | 'stats' | 'settings' | 'badges' | 'shop' | 'duel' | 'coop' | 'lessons'

const THEME_HEX = {
  ORANGE: '#FF8C00',
  CYAN: '#00B8D4',
  EMERALD: '#00E676',
  PURPLE: '#A55EEA',
  GOLD: '#FFD60A',
  ROSE: '#FF5FA2',
} as const

// Tema rengi easter egg: sırayla gezinme düzeni (Ayarlar ekranındaki sırayla aynı).
const THEME_ORDER: ThemeColor[] = ['ORANGE', 'CYAN', 'EMERALD', 'PURPLE', 'GOLD', 'ROSE']

// Güçlendirici paneli: tur başına uygulanan tüketilebilirler.
const BUFF_ORDER: BuffKind[] = ['shield', 'hint', 'mult', 'freehint', 'opener', 'timeShield', 'errorAbsorb', 'revive']
const BUFF_STOCK: Record<BuffKind, keyof Wallet> = {
  shield: 'shields', hint: 'hints', mult: 'mults', freehint: 'freeHints',
  opener: 'openers', timeShield: 'timeShields', errorAbsorb: 'errorAbsorbs', revive: 'revives',
}
const BUFF_NEXT: Record<BuffKind, keyof Wallet> = {
  shield: 'useShieldNext', hint: 'useHintNext', mult: 'useMultNext', freehint: 'useFreeHintNext',
  opener: 'useOpenerNext', timeShield: 'useTimeShieldNext', errorAbsorb: 'useErrorAbsorbNext', revive: 'useReviveNext',
}

/** Bu turda etkin olan güçlendiriciler (gösterim için). */
function activeBoostersOf(s: NonNullable<GameApi['state']>): BuffKind[] {
  const out: BuffKind[] = []
  if (s.mistakeLimit > 3) out.push('shield')
  if (s.hintsTotal > 3) out.push('hint')
  if (s.scoreMult > 1) out.push('mult')
  if (s.freeHints > 0) out.push('freehint')
  if (s.opener) out.push('opener')
  if (s.timeShield && s.timeElapsed < 60) out.push('timeShield')
  if (s.errorAbsorb > 0) out.push('errorAbsorb')
  if (s.revives > 0 || s.reviveUsed) out.push('revive')
  return out
}

// Kısayol tuşları metin alanlarında (ör. parola) devreye girmesin.
function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable
}

/**
 * Fiziksel klavyeyle yapılan işlemi ekrandaki karşılığında kısaca "bastırır"
 * (Apple tarzı tuş geri bildirimi: sayı tuşuna klavyeden basınca ekrandaki
 * tuş da hafifçe ezilip yaylanır). DOM'a doğrudan sınıf ekler; re-render yok.
 */
function pulseControl(selector: string): void {
  const el = document.querySelector<HTMLElement>(selector)
  if (!el) return
  el.classList.remove('key-pulse')
  // Animasyonu yeniden başlatmak için tarayıcının yerleşimi hesaplamasını bekle.
  void el.offsetWidth
  el.classList.add('key-pulse')
  window.setTimeout(() => el.classList.remove('key-pulse'), 220)
}


export function GameScreen({
  game,
  settings,
  user,
  coins,
  equipped,
  unlockedThemes,
  ambient = 'rain',
  wallet,
  onWallet,
  flags,
  announcement,
  onDismissAnnouncement,
  freezeNotice,
  onDismissFreezeNotice,
  onSettingsChange,
  onSignIn,
  onNav,
}: {
  game: GameApi
  settings: AppSettings
  user: AuthUser | null
  coins: number
  equipped: Equipped
  unlockedThemes: { GOLD: boolean; ROSE: boolean }
  /** Mağazadan seçilen ortam sesi (varsayılan: ücretsiz yağmur). */
  ambient?: AmbientKind
  wallet: Wallet
  onWallet: (w: Wallet) => void
  /** Yönetim panelinden gelen özellik anahtarları. */
  flags: FeatureFlags
  /** Yönetim panelinden yayınlanan duyuru (boşsa gösterilmez). */
  announcement?: string
  onDismissAnnouncement?: () => void
  /** Bu oturumda harcanan dondurma sayısı (seri korundu bildirimi). */
  freezeNotice?: number | null
  onDismissFreezeNotice?: () => void
  onSettingsChange: (s: AppSettings) => void
  onSignIn: () => void
  onNav: (n: Nav) => void
}) {
  const { state, loading, streak, pauseClock, resumeClock } = game
  // Süre sayacı yalnızca oyun ekranındayken işler: mağaza/ayarlar gibi başka
  // ekranlara geçince duraklar, dönünce (tur başlamışsa) kaldığı yerden devam eder.
  useEffect(() => {
    resumeClock()
    return () => pauseClock()
  }, [resumeClock, pauseClock])
  // Profil fotoğrafı engelli ağlarda yüklenmeyebilir: baş harfe düşeriz.
  const avatar = usePhotoUrl(user?.photoUrl, user?.uid)
  const { t } = useTranslation()
  const endRef = useRef<string | null>(null)
  const ambientRef = useRef<ReturnType<typeof startAmbient> | null>(null)
  const [boostersOpen, setBoostersOpen] = useState(false)
  // Ortam sesi: mağazadan seçilen ses, "Çevre Sesleri" açıksa oyun sırasında çalar.
  // Rahatlama Modu'ndan bağımsızdır (o yalnızca süreyi gizler).
  const roundOver = !!(state?.gameWon || state?.gameLost)
  const ambientVol = Math.max(0.02, Math.min(0.35, settings.ambientVolume || 0.1))
  const ambientPct = Math.round(((ambientVol - 0.02) / (0.35 - 0.02)) * 100)
  const [volOpen, setVolOpen] = useState(false)
  const volRef = useRef<HTMLDivElement | null>(null)
  // Mobil "daha fazla" menüsü: güçlendiriciler, ortam sesi, ayarlar.
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!moreOpen) return
    const onPointer = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [moreOpen])
  useEffect(() => {
    if (!settings.ambientEnabled || roundOver) return
    const handle = startAmbient(ambient, ambientVol)
    ambientRef.current = handle
    return () => { handle?.stop?.(); ambientRef.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.ambientEnabled, ambient, roundOver])
  // Ses seviyesi değişirken sesi yeniden başlatma; çalan sesin kazancını yumuşakça ayarla.
  useEffect(() => {
    ambientRef.current?.setVolume?.(ambientVol)
  }, [ambientVol])
  // Ses popover'ı: dışına tıklayınca veya Esc ile kapanır.
  useEffect(() => {
    if (!volOpen) return
    const onPointer = (e: PointerEvent) => {
      if (volRef.current && !volRef.current.contains(e.target as Node)) setVolOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVolOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [volOpen])
  // Safari/iOS ses bağlamı ilk kullanıcı hareketine kadar askıda kalabilir.
  useEffect(() => {
    const unlock = () => resumeAmbientAudio()
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])
  const armedCount = BUFF_ORDER.filter((k) => wallet[BUFF_NEXT[k]] === true && Number(wallet[BUFF_STOCK[k]]) > 0).length
  const toggleBooster = (kind: BuffKind) => {
    tactileFeedback(settings.vibrationEnabled, 'tap')
    onWallet(setNextUse(kind, wallet[BUFF_NEXT[kind]] !== true))
  }
  const [copied, setCopied] = useState(false)
  const [newBadges, setNewBadges] = useState<EvaluatedAchievement[]>([])
  const [badgeCoins, setBadgeCoins] = useState(0)
  const [fact, setFact] = useState<string | null>(null)
  const [focusMode, setFocusMode] = useState(false)
  const [modesOpen, setModesOpen] = useState(false)
  const modesRef = useRef<HTMLDivElement | null>(null)
  const lastFact = useRef(-1)
  const factTimer = useRef<number | null>(null)
  const fPressCount = useRef(0)
  const fPressTimer = useRef<number | null>(null)
  const tPressCount = useRef(0)
  const tPressTimer = useRef<number | null>(null)
  const rPressCount = useRef(0)
  const rPressTimer = useRef<number | null>(null)

  const showFact = () => {
    tactileFeedback(settings.vibrationEnabled, 'select')
    const f = randomFact(i18n.resolvedLanguage || i18n.language || 'tr', lastFact.current)
    lastFact.current = f.index
    setFact(f.text)
    if (factTimer.current !== null) window.clearTimeout(factTimer.current)
    factTimer.current = window.setTimeout(() => setFact(null), 8000)
  }

  useEffect(() => () => {
    if (factTimer.current !== null) window.clearTimeout(factTimer.current)
  }, [])

  // Modlar menüsü: dışına tıklayınca veya Esc ile kapanır.
  useEffect(() => {
    if (!modesOpen) return
    const onPointer = (e: PointerEvent) => {
      if (modesRef.current && !modesRef.current.contains(e.target as Node)) setModesOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModesOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [modesOpen])

  // Escape: açık diyalogları kapatır (iOS alışkanlığı). Oyuncu kaybettirmez.
  useEscapeKey(() => setBoostersOpen(false), boostersOpen)
  useEscapeKey(() => {
    setNewBadges([])
    setBadgeCoins(0)
  }, newBadges.length > 0)

  // Oyun bitiminde tek seferlik geri bildirim (timer her saniye render eder, ref ile korunur)
  useEffect(() => {
    if (!state || (!state.gameWon && !state.gameLost)) {
      endRef.current = null
      return
    }
    const key = state.gameWon ? 'w' : 'l'
    if (endRef.current !== key) {
      endRef.current = key
      tactileFeedback(settings.vibrationEnabled, state.gameWon ? 'win' : 'error')
      if (state.gameWon) celebrate(THEME_HEX[settings.themeColor])
      // Yeni kazanılan rozetler
      const seen = loadSeenBadges()
      const fresh = evaluateAchievements(game.stats, { freezeLog: wallet.freezeLog }).filter((e) => e.unlocked && !seen.has(e.def.id))
      if (fresh.length > 0) {
        setNewBadges(fresh)
        saveSeenBadges(new Set([...seen, ...fresh.map((f) => f.def.id)]))
        // Başarım ödülü: her başarım için bir kez tilki parası (cüzdan bulutla birleşir).
        const rewardMap = new Map(fresh.map((f) => [f.def.id, achievementReward(f.def)]))
        const res = claimAchievementRewards(fresh.map((f) => f.def.id), (id) => rewardMap.get(id) ?? 0)
        setBadgeCoins(res.coins)
        if (res.coins > 0) onWallet(res.wallet)
        if (!state.gameWon) celebrate(THEME_HEX[settings.themeColor])
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, settings.vibrationEnabled, settings.themeColor])

  // Klavye: sayılar, oklar, sil, geri al, ipucu + standart düzenleme kısayolları
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!state || state.gameWon || state.gameLost) return
      // ⌘Z / Ctrl+Z → geri al, ⇧⌘Z / Ctrl+Y → yinele (macOS'teki standart düzenleme kısayolları).
      const mod = e.metaKey || e.ctrlKey
      if (mod && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        pulseControl('.action-btn[data-act="undo"]')
        if (e.shiftKey) game.redo()
        else game.undo()
        return
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        pulseControl('.action-btn[data-act="undo"]')
        game.redo()
        return
      }
      // Diğer değiştirici kombinasyonları (⌘1, ⌘R, ⌥… ) oyuna yazılmasın.
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key >= '1' && e.key <= '9') {
        const n = Number(e.key)
        if (n <= state.gridSize) {
          pulseControl(`.num-btn[data-n="${n}"]`)
          tactileFeedback(settings.vibrationEnabled, 'tap')
          game.inputNumber(n)
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        pulseControl('.action-btn[data-act="erase"]')
        tactileFeedback(settings.vibrationEnabled, 'tap')
        game.erase()
      } else if (e.key === 'u' || e.key === 'U') {
        pulseControl('.action-btn[data-act="undo"]')
        game.undo()
      } else if (e.key === 'h' || e.key === 'H') {
        pulseControl('.action-btn[data-act="hint"]')
        game.useHint()
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        const r = state.selectedRow < 0 ? 0 : state.selectedRow
        const c = state.selectedCol < 0 ? 0 : state.selectedCol
        if (e.key === 'ArrowUp') game.selectCell(Math.max(0, r - 1), c)
        if (e.key === 'ArrowDown') game.selectCell(Math.min(state.gridSize - 1, r + 1), c)
        if (e.key === 'ArrowLeft') game.selectCell(r, Math.max(0, c - 1))
        if (e.key === 'ArrowRight') game.selectCell(r, Math.min(state.gridSize - 1, c + 1))
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [game, state, settings.vibrationEnabled])

  // Odak modu easter egg: 3×F → tahtayı tam ekran yap / geri al
  useEffect(() => {
    const fPressed = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      if (fPressTimer.current !== null) window.clearTimeout(fPressTimer.current)

      fPressCount.current = fPressCount.current + 1
      if (fPressCount.current >= 3) {
        setFocusMode((prev) => !prev)
        fPressCount.current = 0
      } else {
        fPressTimer.current = window.setTimeout(() => {
          fPressCount.current = 0
        }, 1500)
      }
    }

    window.addEventListener('keydown', fPressed)
    return () => {
      window.removeEventListener('keydown', fPressed)
      if (fPressTimer.current !== null) {
        window.clearTimeout(fPressTimer.current)
        fPressTimer.current = null
      }
    }
  }, [])

  // Tema modu easter egg: 3×T → açık/karanlık arasında geçiş.
  useEffect(() => {
    const tPressed = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 't') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      if (tPressTimer.current !== null) window.clearTimeout(tPressTimer.current)

      tPressCount.current = tPressCount.current + 1
      if (tPressCount.current >= 3) {
        tPressCount.current = 0
        // Ekranda görünen tema üzerinden tersini seç: SYSTEM'de de doğru çalışır.
        const shown = document.documentElement.dataset.effective
        const isDark = shown ? shown === 'dark' : settings.themeMode === 'DARK'
        const next: ThemeMode = isDark ? 'LIGHT' : 'DARK'
        onSettingsChange({ ...settings, themeMode: next })
      } else {
        tPressTimer.current = window.setTimeout(() => {
          tPressCount.current = 0
        }, 1500)
      }
    }

    window.addEventListener('keydown', tPressed)
    return () => {
      window.removeEventListener('keydown', tPressed)
      if (tPressTimer.current !== null) {
        window.clearTimeout(tPressTimer.current)
        tPressTimer.current = null
      }
    }
  }, [settings, onSettingsChange])

  // Tema rengi easter egg: 3×R → kilitli olmayan renkler arasında sırayla geçiş.
  useEffect(() => {
    const rPressed = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'r') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      if (rPressTimer.current !== null) window.clearTimeout(rPressTimer.current)

      rPressCount.current = rPressCount.current + 1
      if (rPressCount.current >= 3) {
        rPressCount.current = 0
        // Yalnızca erişilebilir (kilitli olmayan) renkler arasında gez.
        const available = THEME_ORDER.filter((c) => {
          if (c === 'GOLD') return unlockedThemes.GOLD
          if (c === 'ROSE') return unlockedThemes.ROSE
          return true
        })
        const idx = available.indexOf(settings.themeColor)
        const next = available[(idx + 1) % available.length]
        if (next && next !== settings.themeColor) onSettingsChange({ ...settings, themeColor: next })
      } else {
        rPressTimer.current = window.setTimeout(() => {
          rPressCount.current = 0
        }, 1500)
      }
    }

    window.addEventListener('keydown', rPressed)
    return () => {
      window.removeEventListener('keydown', rPressed)
      if (rPressTimer.current !== null) {
        window.clearTimeout(rPressTimer.current)
        rPressTimer.current = null
      }
    }
  }, [settings, unlockedThemes, onSettingsChange])

  // Odak modu (easter egg): yalnızca tahta, tam ekran ve ortalanmış.
  // Diğer her şey (başlık, meta, tuşlar, butonlar) render edilmez.
  if (focusMode && state) {
    return (
      <div className="focus-container">
        <BoardView
          key={`focus-${state.gameId}`}
          board={state.board}
          selectedRow={state.selectedRow}
          selectedCol={state.selectedCol}
          errorRow={state.errorRow}
          errorCol={state.errorCol}
          hideError={settings.hardcoreMode}
          won={state.gameWon}
          onCell={(r, c) => {
            tactileFeedback(settings.vibrationEnabled, 'select')
            game.selectCell(r, c)
          }}
        />
      </div>
    )
  }

  return (
    <>
      <header className="topbar">
        <div className="brand fox-zone">
          <button className="fox-btn" onClick={showFact} title={t('game.foxTapTitle')} aria-label={t('game.foxInfo')}>
            <FoxLogo size={32} equipped={equipped} />
          </button>
          <span className="brand-text">
            {t('game.title')}
            <span className="brand-sub">
              {t('game.brandSub')}{' '}
              <a
                className="brand-cgn"
                href="https://github.com/caganaydinoglu"
                target="_blank"
                rel="noopener noreferrer"
                title="GitHub — @caganaydinoglu"
              >
                CGN
              </a>
            </span>
          </span>
          {fact && (
            <div className="fox-bubble" onClick={() => setFact(null)}>
              <b>{t('game.foxSays')}</b>
              <p>{fact}</p>
            </div>
          )}
        </div>
        <div className="top-actions">
          <button className="streak-pill" onClick={() => onNav('streak')} title={t('game.streaksTitle')}>
            <Flame size={16} /> {streak}
          </button>
          {flags.shopEnabled && (
            <button className="coin-pill" onClick={() => onNav('shop')} title={t('game.shopTitle')}>
              <Coins size={15} /> {coins}
            </button>
          )}
          {/* Mobilde Düello + Ortak Çözüm tek menüde (üst panel). Masaüstünde alttaki iki tuş kalır. */}
          <div className="modes-wrap modes-mobile" ref={modesRef}>
            <button
              type="button"
              className="icon-btn"
              title={t('game.modes')}
              aria-label={t('game.modes')}
              aria-haspopup="menu"
              aria-expanded={modesOpen}
              onClick={() => {
                tactileFeedback(settings.vibrationEnabled, 'tap')
                setModesOpen(v => !v)
              }}
            >
              <Users size={20} />
            </button>
            {modesOpen && (
              <div className="modes-dropdown" role="menu" aria-label={t('game.modes')}>
                {flags.duelEnabled && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setModesOpen(false)
                      tactileFeedback(settings.vibrationEnabled, 'tap')
                      onNav('duel')
                    }}
                  >
                    <Swords size={17} /> {t('game.duelButton')}
                  </button>
                )}
                {flags.duelEnabled && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setModesOpen(false)
                      tactileFeedback(settings.vibrationEnabled, 'tap')
                      onNav('coop')
                    }}
                  >
                    <Handshake size={17} /> {t('game.coopButton')}
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setModesOpen(false)
                    tactileFeedback(settings.vibrationEnabled, 'tap')
                    onNav('lessons')
                  }}
                >
                  <GraduationCap size={17} /> {t('game.lessonsButton')}
                </button>
              </div>
            )}
          </div>
          {user ? (
            <button
              className="avatar"
              onClick={() => onNav('settings')}
              title={user.displayName ?? t('game.myAccount')}
              style={{ overflow: 'hidden', padding: 0 }}
            >
              {avatar.src ? (
                <img src={avatar.src} alt="" width={32} height={32} style={{ display: 'block' }} onError={avatar.markFailed} />
              ) : (
                initialOf(user.displayName)
              )}
            </button>
          ) : (
            <span className="tip" data-tip={t('game.googleSignIn')}>
              <button
                className="avatar google-avatar"
                onClick={onSignIn}
                aria-label={t('game.googleSignIn')}
              >
                <GoogleLogo size={17} />
              </button>
            </span>
          )}
          <div className="desk-extra">
          <button
            className="icon-btn"
            style={{ position: 'relative' }}
            title={t('game.boostersTitle')}
            aria-label={t('game.boostersTitle')}
            onClick={() => {
              tactileFeedback(settings.vibrationEnabled, 'tap')
              setBoostersOpen(true)
            }}
          >
            <BatteryCharging size={20} />
            {armedCount > 0 && <span className="icon-badge">{armedCount}</span>}
          </button>
          <div className="vol-wrap" ref={volRef}>
            <button
              className={settings.ambientEnabled || volOpen ? 'icon-btn on' : 'icon-btn'}
              title={settings.ambientEnabled ? t('game.ambientOn') : t('game.ambientOff')}
              aria-label={t('game.ambientTitle')}
              aria-haspopup="dialog"
              aria-expanded={volOpen}
              onClick={() => {
                resumeAmbientAudio()
                tactileFeedback(settings.vibrationEnabled, 'tap')
                setVolOpen((v) => !v)
              }}
            >
              {settings.ambientEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
            {volOpen && (
              <div className="vol-pop" role="dialog" aria-label={t('game.ambientTitle')}>
                <span className="vol-pct">{Math.round(ambientVol * 100)}%</span>
                <div className="vol-track">
                  <input
                    type="range"
                    className="volume-slider vol-slider"
                    aria-label={t('settings.ambientVolume', { percent: Math.round(ambientVol * 100) })}
                    aria-orientation="vertical"
                    min={0.02}
                    max={0.35}
                    step={0.01}
                    value={ambientVol}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value)
                      resumeAmbientAudio()
                      onSettingsChange({ ...settings, ambientVolume: v, ambientEnabled: true })
                    }}
                    style={{ ['--pct' as string]: `${ambientPct}%` }}
                  />
                </div>
                <button
                  type="button"
                  className={settings.ambientEnabled ? 'vol-power on' : 'vol-power'}
                  title={settings.ambientEnabled ? t('game.ambientPowerOff') : t('game.ambientPowerOn')}
                  aria-label={settings.ambientEnabled ? t('game.ambientPowerOff') : t('game.ambientPowerOn')}
                  onClick={() => {
                    resumeAmbientAudio()
                    tactileFeedback(settings.vibrationEnabled, 'tap')
                    onSettingsChange({ ...settings, ambientEnabled: !settings.ambientEnabled })
                  }}
                >
                  <Power size={13} />
                </button>
              </div>
            )}
          </div>
          </div>
          <button
            className="icon-btn"
            title={t('game.newGameTitle')}
            onClick={() => {
              tactileFeedback(settings.vibrationEnabled, 'tap')
              game.startNewGame()
            }}
          >
            <Plus size={20} />
          </button>
          <div className="desk-extra">
            <button className="icon-btn" title={t('game.settingsTitle')} onClick={() => onNav('settings')}>
              <SettingsIcon size={20} />
            </button>
          </div>
          {/* Telefonda üst bar sıkışmasın: güçlendiriciler, ses ve ayarlar bu menüde. */}
          <div className="more-wrap more-mobile" ref={moreRef}>
            <button
              type="button"
              className={moreOpen || armedCount > 0 ? 'icon-btn on' : 'icon-btn'}
              title={t('game.moreMenu')}
              aria-label={t('game.moreMenu')}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              style={{ position: 'relative' }}
              onClick={() => {
                tactileFeedback(settings.vibrationEnabled, 'tap')
                setMoreOpen((v) => !v)
              }}
            >
              <EllipsisVertical size={20} />
              {armedCount > 0 && <span className="icon-badge">{armedCount}</span>}
            </button>
            {moreOpen && (
              <div className="modes-dropdown more-menu" role="menu" aria-label={t('game.moreMenu')}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false)
                    tactileFeedback(settings.vibrationEnabled, 'tap')
                    setBoostersOpen(true)
                  }}
                >
                  <BatteryCharging size={17} /> {t('game.boostersTitle')}
                  {armedCount > 0 && <span className="more-count">{armedCount}</span>}
                </button>
                <div className="more-sound">
                  <button
                    type="button"
                    role="menuitem"
                    className="more-sound-row"
                    onClick={() => {
                      resumeAmbientAudio()
                      tactileFeedback(settings.vibrationEnabled, 'tap')
                      onSettingsChange({ ...settings, ambientEnabled: !settings.ambientEnabled })
                    }}
                  >
                    {settings.ambientEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />} {t('game.ambientTitle')}
                    <span className={settings.ambientEnabled ? 'more-pill on' : 'more-pill'}>
                      {settings.ambientEnabled ? t('common.on') : t('common.off')}
                    </span>
                  </button>
                  {settings.ambientEnabled && (
                    <div className="more-slider-row">
                      <input
                        type="range"
                        className="volume-slider more-slider"
                        aria-label={t('settings.ambientVolume', { percent: Math.round(ambientVol * 100) })}
                        min={0.02}
                        max={0.35}
                        step={0.01}
                        value={ambientVol}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value)
                          resumeAmbientAudio()
                          onSettingsChange({ ...settings, ambientVolume: v, ambientEnabled: true })
                        }}
                        style={{ ['--pct' as string]: `${ambientPct}%` }}
                      />
                      <span className="more-pct">{Math.round(ambientVol * 100)}%</span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false)
                    tactileFeedback(settings.vibrationEnabled, 'tap')
                    onNav('settings')
                  }}
                >
                  <SettingsIcon size={17} /> {t('common.settings')}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {announcement && (
        <div className="ann-bar" role="status">
          <Megaphone size={15} className="ann-ico" />
          <span className="ann-text">{announcement}</span>
          <button className="icon-btn ann-x" onClick={onDismissAnnouncement} aria-label={t('common.close')} title={t('common.close')}>
            <X size={16} />
          </button>
        </div>
      )}

      {!!freezeNotice && freezeNotice > 0 && (
        <div className="ann-bar freeze-bar" role="status">
          <Snowflake size={15} className="ann-ico" />
          <span className="ann-text">{t('game.freezeUsed', { count: freezeNotice })}</span>
          <button className="icon-btn ann-x" onClick={onDismissFreezeNotice} aria-label={t('common.close')} title={t('common.close')}>
            <X size={16} />
          </button>
        </div>
      )}

      <StreakReminderBanner
        settings={settings}
        stats={game.stats}
        streak={game.streak}
        freezes={game.freezes}
      />

      {loading || !state ? (
        <div className="loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <div className="meta-bar" role="group" aria-label={t('game.metaLabel')}>
            <div className="mb-cell">
              <span className="mb-label">{t('game.metaDifficulty')}</span>
              <span
                className="mb-val mb-diff"
                role="img"
                aria-label={difficultyLabel(state.difficulty, t)}
                title={difficultyLabel(state.difficulty, t)}
              >
                {Array.from({ length: state.difficulty === 'KOLAY' ? 1 : state.difficulty === 'ORTA' ? 2 : 3 }, (_, i) => (
                  <Star key={i} size={16} className="mb-ico" fill="currentColor" />
                ))}
              </span>
            </div>
            {!settings.hardcoreMode && (
              <div className="mb-cell">
                <span className="mb-label">{t('game.metaMistakes')}</span>
                <span
                  className="mb-val mb-pips"
                  role="img"
                  aria-label={t('game.mistakesProgress', { mistakes: state.mistakes, limit: state.mistakeLimit })}
                >
                  {Array.from({ length: state.mistakeLimit }, (_, i) => (
                    <i key={i} className={i < state.mistakes ? 'mb-pip full' : 'mb-pip'} />
                  ))}
                </span>
              </div>
            )}
            {!settings.relaxationMode && (
              <div className="mb-cell">
                <span className="mb-label">{t('game.metaTime')}</span>
                <span className="mb-val mb-time">
                  <Timer size={13} className="mb-ico" />
                  <span>{formatTime(state.timeElapsed)}</span>
                </span>
              </div>
            )}
            <div className="mb-cell">
              <span className="mb-label">{t('game.metaBoard')}</span>
              <span className="mb-val">{state.gridSize}×{state.gridSize}</span>
            </div>
          </div>

          {activeBoostersOf(state).length > 0 && (
            <div className="booster-chips">
              {activeBoostersOf(state).map((kind) => (
                <span key={kind} className="booster-chip">
                  <BatteryCharging size={12} /> {t(`shop.items.${kind}.name`)}
                </span>
              ))}
            </div>
          )}

          <div className="game-layout">
            <div className="board-wrap">
              <BoardView
                key={state.gameId}
                board={state.board}
                selectedRow={state.selectedRow}
                selectedCol={state.selectedCol}
                errorRow={state.errorRow}
                errorCol={state.errorCol}
                hideError={settings.hardcoreMode}
                won={state.gameWon}
                onCell={(r, c) => {
                  tactileFeedback(settings.vibrationEnabled, 'select')
                  game.selectCell(r, c)
                }}
              />
            </div>

            <div className="controls">
              <NumberPad
                size={state.gridSize}
                onNumber={(n) => {
                  // Geri bildirim, önceki hamlenin hatasına değil ŞU ANKİ girişe göre verilir.
                  const r = state.selectedRow
                  const c = state.selectedCol
                  const cell = r >= 0 ? state.board[r]?.[c] : null
                  const wrong = !!cell && !cell.isFixed && state.solution[r]?.[c]?.value !== n
                  if (wrong && !settings.hardcoreMode) tactileFeedback(settings.vibrationEnabled, 'error')
                  else tactileFeedback(settings.vibrationEnabled, 'tap')
                  game.inputNumber(n)
                }}
              />
              <ActionBar
                canUndo={state.history.length > 0}
                canErase={state.selectedRow !== -1}
                hints={state.hintsRemaining}
                hintsTotal={state.hintsTotal}
                freeHints={state.freeHints}
                onUndo={() => {
                  tactileFeedback(settings.vibrationEnabled, 'tap')
                  game.undo()
                }}
                onErase={() => {
                  tactileFeedback(settings.vibrationEnabled, 'tap')
                  game.erase()
                }}
                onHint={() => {
                  tactileFeedback(settings.vibrationEnabled, 'tap')
                  game.useHint()
                }}
              />
              <KeyboardHint />

              {/* DÜELLO girişi — yönetim panelinden kapatılabilir. */}
              {flags.duelEnabled && (
                <button
                  className="duel-entry desktop-modes"
                  onClick={() => {
                    tactileFeedback(settings.vibrationEnabled, 'tap')
                    onNav('duel')
                  }}
                  title={t('game.duelTitle')}
                >
                  <Swords size={17} /> {t('game.duelButton')}
                </button>
              )}

              {/* ORTAK ÇÖZÜM girişi — Düello anahtarına bağlı. */}
              {flags.duelEnabled && (
                <button
                  className="duel-entry desktop-modes"
                  onClick={() => {
                    tactileFeedback(settings.vibrationEnabled, 'tap')
                    onNav('coop')
                  }}
                  title={t('game.coopTitle')}
                >
                  <Handshake size={17} /> {t('game.coopButton')}
                </button>
              )}

              {/* EĞİTMEN — ortak çözümün altında, 50 derslik yol haritası. */}
              <button
                className="duel-entry desktop-modes"
                onClick={() => {
                  tactileFeedback(settings.vibrationEnabled, 'tap')
                  onNav('lessons')
                }}
                title={t('lessons.title')}
              >
                <GraduationCap size={17} /> {t('game.lessonsButton')}
              </button>
            </div>
          </div>

          {(state.gameWon || state.gameLost) && (
            <div className="overlay">
              <div className="dialog result-dialog">
                <div className="result-fox">
                  <FoxLogo size={92} equipped={equipped} />
                </div>
                <h2>{state.gameWon ? t('game.wonTitle') : t('game.lostTitle')}</h2>
                <p className="result-sub">{state.gameWon ? t('game.wonSub') : t('game.lostSub')}</p>
                <div className="result-meta">
                  {state.gridSize}×{state.gridSize} • {difficultyLabel(state.difficulty, t)}
                </div>
                <div className={state.gameWon ? 'result-score' : 'result-score neg'}>
                  {state.score > 0 ? '+' : ''}
                  {String(state.score).replace('-', '−')}
                </div>
                <div className="result-info">
                  {t('game.timeLabel')}: {formatTime(state.timeElapsed)} •{' '}
                  {t('game.hintsLabel', { hints: state.hintsTotal - state.hintsRemaining })}
                </div>
                {state.badge && (
                  <div>
                    <span className={isFailedRating(state.badge) ? 'badge-pill bad' : 'badge-pill'}>
                      {isFailedRating(state.badge) ? <X size={15} /> : <Medal size={15} />} {ratingLabel(state.badge, t)}
                    </span>
                  </div>
                )}
                <button className="btn result-primary" onClick={() => { setNewBadges([]); setBadgeCoins(0); game.startNewGame() }}>
                  {t('game.newGame')}
                </button>
                <div className="btn-row result-secondary">
                  {state.gameWon && (
                    <button
                      className="btn ghost"
                      onClick={async () => {
                        const text =
                          t('game.shareText', {
                            size: state.gridSize,
                            difficulty: difficultyLabel(state.difficulty, t),
                            score: state.score,
                            time: formatTime(state.timeElapsed),
                            hints: state.hintsTotal - state.hintsRemaining,
                          }) + (state.badge ? t('game.shareBadge', { badge: ratingLabel(state.badge, t) }) : '')
                        try {
                          if (navigator.share) {
                            await navigator.share({ title: t('game.shareTitle'), text })
                          } else {
                            await navigator.clipboard.writeText(text)
                            setCopied(true)
                            window.setTimeout(() => setCopied(false), 2000)
                          }
                        } catch {
                          /* iptal */
                        }
                      }}
                    >
                      {copied ? <Check size={16} /> : <Share2 size={16} />}
                      {copied ? t('game.copyDone') : t('game.shareScore')}
                    </button>
                  )}
                  {flags.statsEnabled && (
                    <button className="btn ghost" onClick={() => onNav('stats')}>
                      <BarChart3 size={16} /> {t('game.stats')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {newBadges.length > 0 && (
            <div className="overlay">
              <div className="dialog">
                <h2>{newBadges.length > 1 ? t('game.newBadgesTitle', { count: newBadges.length }) : t('game.newBadgeTitle')}</h2>
                <div className="unlock-list">
                  {newBadges.map((b) => {
                    const Icon = b.def.icon
                    return (
                      <div key={b.def.id} className="unlock-item">
                        <div className={`badge-ico cat-${b.def.category}`}>
                          <Icon size={24} />
                        </div>
                        <div>
                          <b>{t(`badges.defs.${b.def.id}.name`)}</b>
                          <span>{t(`badges.defs.${b.def.id}.desc`)}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {badgeCoins > 0 && (
                  <div className="badge-reward">
                    <Coins size={15} /> {t('game.badgeReward', { coins: badgeCoins })}
                  </div>
                )}
                <button className="btn" onClick={() => { setNewBadges([]); setBadgeCoins(0) }}>
                  {t('game.unlockSuccess')}
                </button>
                <button
                  className="btn ghost"
                  onClick={() => {
                    setNewBadges([])
                    setBadgeCoins(0)
                    onNav('badges')
                  }}
                >
                  <Trophy size={16} /> {t('game.allBadges')}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {boostersOpen && (
        <div
          className="overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBoostersOpen(false)
          }}
        >
          <div className="dialog booster-dialog">
            <div className="booster-head">
              <h2>
                <BatteryCharging size={20} color="var(--primary)" /> {t('game.boostersTitle')}
              </h2>
              <button className="icon-btn" onClick={() => setBoostersOpen(false)} aria-label={t('common.close')}>
                <X size={20} />
              </button>
            </div>
            <p className="booster-note">{t('game.boostersHint')}</p>
            <div className="booster-list">
              {BUFF_ORDER.map((kind) => {
                const stock = Number(wallet[BUFF_STOCK[kind]])
                const armed = wallet[BUFF_NEXT[kind]] === true && stock > 0
                return (
                  <div key={kind} className={stock > 0 ? 'booster-row' : 'booster-row empty'}>
                    <div className="booster-info">
                      <b>
                        {t(`shop.items.${kind}.name`)}{' '}
                        <span className="owned-pill">{stock}/{MAX_BUFFS}</span>
                      </b>
                      <span>{t(`shop.items.${kind}.desc`)}</span>
                    </div>
                    {stock > 0 ? (
                      <button
                        className={armed ? 'toggle-mini on' : 'toggle-mini'}
                        aria-pressed={armed}
                        onClick={() => toggleBooster(kind)}
                      >
                        {armed ? t('shop.useNext') : t('shop.useNext')}
                        <span className={armed ? 'switch on sm' : 'switch sm'} />
                      </button>
                    ) : (
                      <span className="booster-stock">{t('game.noStock')}</span>
                    )}
                  </div>
                )
              })}
            </div>
            {armedCount > 0 && (
              <button
                className="btn"
                style={{ marginTop: 14 }}
                onClick={() => {
                  setBoostersOpen(false)
                  tactileFeedback(settings.vibrationEnabled, 'tap')
                  game.startNewGame()
                }}
              >
                {t('game.startWithBoosters', { count: armedCount })}
              </button>
            )}
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button
                className="btn ghost"
                onClick={() => {
                  setBoostersOpen(false)
                  onNav('shop')
                }}
              >
                {t('game.goShop')}
              </button>
              <button className={armedCount > 0 ? 'btn ghost' : 'btn'} onClick={() => setBoostersOpen(false)}>
                {t('common.ok')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}