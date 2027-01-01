import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './index.css'
import { useTranslation } from 'react-i18next'
import i18n, { getStoredLang, loadLanguage } from './i18n'
import { useSudokuGame, type SavedStat } from './game/useSudokuGame'
import { loadSettings, saveSettings, updateSettings, type AppSettings } from './store/settings'
import { insertStat, loadStats, todayIndex, type GameStat } from './store/stats'
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  syncMeta,
  syncWithCloud,
  uploadStat,
  type AuthUser,
} from './store/firebase'
import { GameScreen } from './screens/GameScreen'
import { Onboarding, markOnboarded, shouldShowOnboarding } from './components/Onboarding'
import { DailyRewardDialog } from './components/DailyRewardDialog'
import { NetworkNotice } from './components/NetworkNotice'
import { maybeSwitchToFallback, optToStay, isPrimaryHost } from './store/domainFallback'
import { claimDailyLogin, isoDay, mergeDailyIntoLocal, type DailyResult } from './store/dailyLogin'
import { pullDailyState, pushDailyState } from './store/dailyCloud'
import { loadProgress } from './store/lessons'
import { pullLessons, pushLessons } from './store/lessonsCloud'
import type { LessonProgress } from './domain/lessons/types'
import { UpdateBar } from './components/UpdateBar'
import { lazyScreen } from './components/lazyScreen'
import { useBackHandler, useDialogA11y } from './components/a11y'
import { consumeFreezes, earnForGame, loadWallet, mergeWallets, saveWallet, type Wallet } from './store/wallet'
import { buildSyncMessage, type SyncMessageInput } from './domain/syncMessage'
import { cachedConfig, dismissAnnouncement, isAnnouncementDismissed, loadAppConfig } from './store/appConfig'
import { fetchDirectory, publishDirectory } from './store/directory'
import { clearAccountLocalData } from './store/accountScope'
import { isAdminUser } from './store/admin'
import { hasSuccessToday, localDayKey } from './domain/streakReminder'
import { isPushSupported, markPushDisabled, syncPushSubscription } from './store/push'
// Düellonun veri tipi (sadece tip: tembel paketi yüklemez).
import type { DuelStatPayload } from './duel/DuelScreen'
// Ortak çözümün veri tipi (sadece tip: tembel paketi yüklemez).
import type { CoopStatPayload } from './coop/CoopScreen'

// DÜELLO: ayrı paket olarak (anasayfayı yavaşlatmasın, kaldırması kolay olsun).
// Modu kaldırmak için bu satırı + aşağıdaki 'duel' rotasını sil.
const loadSettingsScreen = () => import('./screens/SettingsScreen')
const loadStatsScreen = () => import('./screens/StatsScreen')
const loadStreakScreen = () => import('./screens/StreakScreen')
const loadBadgesScreen = () => import('./screens/BadgesScreen')
const loadShopScreen = () => import('./screens/ShopScreen')
const loadAdminScreen = () => import('./screens/AdminScreen')
const loadLessonsScreen = () => import('./screens/LessonsScreen')
const loadDuelScreen = () => import('./duel/DuelScreen')
const loadCoopScreen = () => import('./coop/CoopScreen')
const loadLegalScreen = () => import('./screens/LegalScreen')
const loadNotFoundScreen = () => import('./screens/NotFoundScreen')

const SettingsScreen = lazyScreen(() => loadSettingsScreen().then((m) => m.SettingsScreen))
const StatsScreen = lazyScreen(() => loadStatsScreen().then((m) => m.StatsScreen))
const StreakScreen = lazyScreen(() => loadStreakScreen().then((m) => m.StreakScreen))
const BadgesScreen = lazyScreen(() => loadBadgesScreen().then((m) => m.BadgesScreen))
const ShopScreen = lazyScreen(() => loadShopScreen().then((m) => m.ShopScreen))
const AdminScreen = lazyScreen(() => loadAdminScreen().then((m) => m.AdminScreen))
const LessonsScreen = lazyScreen(() => loadLessonsScreen().then((m) => m.LessonsScreen))
const DuelScreen = lazyScreen(() => loadDuelScreen().then((m) => m.default))
// ORTAK ÇÖZÜM: ayrı paket (kaldırmak için bu satırı + aşağıdaki 'coop' rotasını sil).
const CoopScreen = lazyScreen(() => loadCoopScreen().then((m) => m.default))
const LegalScreen = lazyScreen(() => loadLegalScreen().then((m) => m.LegalScreen))
const NotFoundScreen = lazyScreen(() => loadNotFoundScreen().then((m) => m.NotFoundScreen))

// Sayfa geçişleri ilk açılışta "yükleniyor" çarkı göstermesin diye ekran
// paketleri boşta (tarayıcı boşken) önden indirilir. Hata olsa da zararsız:
// asıl yükleme ekrana girildiğinde yeniden denenir.
const PREFETCH_SCREENS: Array<() => void> = [
  ShopScreen.preload,
  SettingsScreen.preload,
  StatsScreen.preload,
  StreakScreen.preload,
  BadgesScreen.preload,
  LessonsScreen.preload,
  DuelScreen.preload,
  CoopScreen.preload,
  LegalScreen.preload,
]

type Nav = 'game' | 'streak' | 'stats' | 'settings' | 'badges' | 'shop' | 'duel' | 'coop' | 'admin' | 'legal' | 'lessons'

/**
 * Ekran hiyerarşisi: her ekranın "ebeveyni" (geri dönünce gidilen yer).
 * Sayfa geçiş animasyonunun yönünü belirler — iOS'taki gibi: alt ekrana
 * giderken yeni sayfa soldan (RTL'de sağdan) içeri kayar, geri dönerken tersi.
 */
const NAV_PARENT: Partial<Record<Nav, Nav>> = {
  settings: 'game',
  shop: 'game',
  stats: 'game',
  streak: 'game',
  badges: 'game',
  lessons: 'game',
  duel: 'game',
  coop: 'game',
  legal: 'settings',
  admin: 'settings',
}

export default function App() {
  const { t } = useTranslation()
  useDialogA11y()
  // ?oda=KOD bağlantısıyla gelindiyse düelloya, ?ortak=KOD ile ortak çözüme gir.
  const [nav, setNav] = useState<Nav>(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('ortak')) return 'coop'
    if (params.has('oda')) return 'duel'
    return 'game'
  })
  const navRef = useRef(nav)
  // İlk açılışta geçiş animasyonu yok ('none'); sonraki her ekran değişiminde yön verilir.
  const [navDir, setNavDir] = useState<'forward' | 'back' | 'none'>('none')
  // Ekran değiştirmenin tek yolu: yönü hesaplar, geçiş animasyonunu seçer.
  // (Tarayıcı geçmişine bekçi girdisini aşağıdaki useBackHandler ekler.)
  const navigate = useCallback((next: Nav) => {
    const cur = navRef.current
    if (cur === next) return
    setNavDir(NAV_PARENT[cur] === next ? 'back' : 'forward')
    navRef.current = next
    setNav(next)
  }, [])

  // Donanım/yazılım geri tuşu: oyun dışındaki her ekranda (mağaza, ayarlar,
  // istatistik, düello, ortak çözüm, eğitmen…) geri tuşu ana ekrana döner.
  // Ana ekrandayken bekçi yoktur: geri tuşu normal davranır (çıkış / sekme gerisi).
  useBackHandler(() => {
    const cur = navRef.current
    navigate(NAV_PARENT[cur] ?? 'game')
  }, nav !== 'game' && nav !== 'duel' && nav !== 'coop' && nav !== 'lessons')
  // Ekran paketlerini boşta önden yükle (ilk geçişte çark görünmesin).
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500))
    const id = idle(() => {
      let i = 0
      const next = () => {
        const preload = PREFETCH_SCREENS[i++]
        if (!preload) return
        preload()
        window.setTimeout(next, 120)
      }
      next()
    })
    return () => (window.cancelIdleCallback ?? window.clearTimeout)(id)
  }, [])
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [sysDark, setSysDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [syncResult, setSyncResult] = useState<SyncMessageInput | null>(null)
  const [wallet, setWallet] = useState<Wallet>(() => loadWallet())
  const [config, setConfig] = useState(() => cachedConfig())
  const [annDismissed, setAnnDismissed] = useState(() => isAnnouncementDismissed(cachedConfig().announcement))
  const [showOnboard, setShowOnboard] = useState(() => shouldShowOnboarding())
  const [banned, setBanned] = useState(false)
  // Günlük giriş ödülü: günde bir kez, onboarding kapandıktan sonra gösterilir.
  const [dailyReward, setDailyReward] = useState<DailyResult | null>(null)
  const dailyDoneRef = useRef<string | null>(null)
  const autoSyncedRef = useRef(false)
  const lastUidRef = useRef<string | null>(null)
  // Kurumsal ağda ana alan adı sağlıksızsa bilgilendirme + otomatik geçiş.
  const [netSwitching, setNetSwitching] = useState(false)
  // Eğitmen ilerlemesi: para kazandırmadığı için giriş yapmamış oyuncu da ilerler;
  // giriş yapılırsa buluta yedeklenir ve cihazlar arası birleştirilir.
  const [lessonProgress, setLessonProgress] = useState<LessonProgress>(() => loadProgress())
  const lessonsSyncedRef = useRef<string | null>(null)
  const netCheckedRef = useRef(false)
  const [offline, setOffline] = useState(() => !navigator.onLine)

  useEffect(() => {
    const on = () => setOffline(false)
    const off = () => setOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  // Açılışta kullanıcının daha önce seçtiği dili yükle (kalıcı dil seçimi).
  useEffect(() => {
    const stored = getStoredLang()
    void loadLanguage(stored).then(() => {
      if (stored !== i18n.language) void i18n.changeLanguage(stored)
    })
  }, [])

  // Ekran değişince sayfa başa dönsün (Ayarlar'ın altından İstatistikler'e
  // geçince eski kaydırma konumu taşınmasın).
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [nav])

  // ⌘, / Ctrl+, → Ayarlar (macOS'te her uygulamada alışılmış kısayol).
  // Onboarding açıkken çalışmaz; yazı alanlarında da sayfa kısayolu engellemez.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ',' || e.shiftKey || e.altKey) return
      if (!(e.metaKey || e.ctrlKey)) return
      if (showOnboard) return
      e.preventDefault()
      navigate('settings')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, showOnboard])

  // Dil değişince <html lang> ve yön (RTL/LTR) güncellenir.
  useEffect(() => {
    const apply = (lng: string) => {
      const base = (lng || 'tr').split('-')[0]
      const rtl = ['ar', 'he', 'fa', 'ur'].includes(base)
      document.documentElement.lang = lng
      document.documentElement.dir = rtl ? 'rtl' : 'ltr'
    }
    apply(i18n.language)
    i18n.on('languageChanged', apply)
    return () => {
      i18n.off('languageChanged', apply)
    }
  }, [])

  // Yönetim paneli yapılandırması: duyuru + özellik anahtarları (açılışta, ön plana dönünce, 60 sn'de bir).
  useEffect(() => {
    let alive = true
    const refresh = () => {
      void loadAppConfig().then((c) => {
        if (!alive) return
        setConfig(c)
        if (!c.flags.onboardingEnabled) {
          markOnboarded()
          setShowOnboard(false)
        }
      })
    }
    refresh()
    const onFocus = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('online', refresh)
    const id = window.setInterval(refresh, 60_000)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onFocus)
      window.removeEventListener('online', refresh)
      window.clearInterval(id)
    }
  }, [])

  // Hesap yasaklı mı? (yönetim panelinden ban) — dizin belgesinden okunur.
  useEffect(() => {
    if (!user) {
      setBanned(false)
      return
    }
    let alive = true
    void fetchDirectory(user).then((d) => {
      if (alive) setBanned(d?.banned === true)
    })
    return () => {
      alive = false
    }
  }, [user])

  // Bitmiş oyunları giriş varsa buluta yükle + tilki parası kazandır
  const userRef = useRef(user)
  userRef.current = user
  // Senkronun her zaman en güncel cüzdan/ayarı görmesi için ref'lerde tutuyoruz.
  const walletRef = useRef(wallet)
  walletRef.current = wallet
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const dirTimerRef = useRef<number | null>(null)
  const scheduleDirectoryPublish = useCallback((u: AuthUser) => {
    if (dirTimerRef.current !== null) window.clearTimeout(dirTimerRef.current)
    dirTimerRef.current = window.setTimeout(() => {
      dirTimerRef.current = null
      void publishDirectory(u)
    }, 1500)
  }, [])
  const handleStatSaved = useCallback((s: SavedStat) => {
    const u = userRef.current
    if (u) {
      void uploadStat(u, s)
      scheduleDirectoryPublish(u)
    }
    setWallet(earnForGame(s.score > 0 && s.badge !== 'Başarısız', s.score))
  }, [scheduleDirectoryPublish])

  // Dondurma tüketimi tek yerden: oyun mantığı saf hesaplar, burada cüzdana işlenir.
  // Böylece mağaza, seri ekranı ve widget aynı sayıyı görür.
  // Dondurma harcandığında kullanıcıya bir kez kısa bilgi göster (Duolingo'daki gibi).
  const [freezeNotice, setFreezeNotice] = useState<number | null>(null)
  const freezeNoticeTimer = useRef<number | null>(null)
  useEffect(() => () => {
    if (freezeNoticeTimer.current !== null) window.clearTimeout(freezeNoticeTimer.current)
  }, [])
  const handleFreezesUsed = useCallback((days: number[]) => {
    if (days.length === 0) return
    setWallet(consumeFreezes(days))
    setFreezeNotice((n) => (n ?? 0) + days.length)
    if (freezeNoticeTimer.current !== null) window.clearTimeout(freezeNoticeTimer.current)
    freezeNoticeTimer.current = window.setTimeout(() => setFreezeNotice(null), 10_000)
  }, [])

  const game = useSudokuGame(wallet, handleFreezesUsed, handleStatSaved)
  // setStats useState'ten gelen KARARLI bir fonksiyondur; `game` nesnesi ise her
  // render'da yeniden üretilir. Aşağıdaki callback yalnızca kararlı fonksiyona
  // bağlanmalı — `game`'e bağlanırsa kimliği her render'da değişir, subscribeAuth
  // effect'i her render'da yeniden abone olur ve girişli kullanıcıda sonsuz
  // döngüye girer (abone ol → yeni kullanıcı nesnesiyle setUser → render → ...).
  const gameSetStats = game.setStats

  // Hesap değişince / oturum kapanınca hesaba bağlı yerel verileri sıfırlar.
  // (Ayarlar, dil ve onboarding cihaz tercihi olduğu için korunur.)
  const resetAccountData = useCallback(() => {
    clearAccountLocalData()
    gameSetStats([])
    setWallet(loadWallet())
    setLessonProgress(loadProgress())
    setDailyReward(null)
    dailyDoneRef.current = null
    lessonsSyncedRef.current = null
    autoSyncedRef.current = false
  }, [gameSetStats])

  // Düello turu bitince: oyun geçmişine yaz, giriş varsa buluta yükle,
  // yalnızca bulmacayı gerçekten çözdüyse tilki parası ver.
  const handleDuelStat = useCallback(
    (p: DuelStatPayload) => {
      const timestamp = Date.now()
      const payload: Omit<GameStat, 'id' | 'timestamp'> = {
        gridSize: p.gridSize,
        difficulty: p.difficulty,
        timeTakenSeconds: p.timeTakenSeconds,
        hintsUsed: p.hintsUsed,
        score: p.score,
        badge: p.badge,
        mode: 'duel',
        opponent: p.opponent,
        duelResult: p.resultKind,
        duelRound: p.round,
      }
      const updated = insertStat({ ...payload, timestamp })
      gameSetStats(updated)
      const u = userRef.current
      if (u) void uploadStat(u, { ...payload, timestamp })
      if (p.solved) setWallet(earnForGame(true, p.score))
    },
    [gameSetStats],
  )

  // Ortak çözüm bitince: aynı kayıt akışı, ama "coop" etiketiyle ve arkadaş adıyla.
  // Skor iki oyuncuda da aynıdır (ortak bulmaca) — çözüldüyse iki taraf da kazanır.
  const handleCoopStat = useCallback(
    (p: CoopStatPayload) => {
      const timestamp = Date.now()
      const payload: Omit<GameStat, 'id' | 'timestamp'> = {
        gridSize: p.gridSize,
        difficulty: p.difficulty,
        timeTakenSeconds: p.timeTakenSeconds,
        hintsUsed: p.hintsUsed,
        score: p.score,
        badge: p.badge,
        mode: 'coop',
        partner: p.partner,
      }
      const updated = insertStat({ ...payload, timestamp })
      gameSetStats(updated)
      const u = userRef.current
      if (u) void uploadStat(u, { ...payload, timestamp })
      if (p.solved) setWallet(earnForGame(true, p.score))
    },
    [gameSetStats],
  )

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const h = (e: MediaQueryListEvent) => setSysDark(e.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])

  // Oturum durumunu izle. Hesap değiştiyse (A → B) ya da oturum kapandıysa önceki
  // hesabın yerel verileri temizlenir; aksi hâlde B'nin bulutuna A'nın ilerlemesi karışır.
  useEffect(() => {
    return subscribeAuth((u) => {
      const prev = lastUidRef.current
      const next = u?.uid ?? null
      if (prev && prev !== next) resetAccountData()
      lastUidRef.current = next
      // Aynı hesap bilgisi tekrar geldiyse (ör. tazeleme) gereksiz render etme.
      setUser((old) =>
        old && u && old.uid === u.uid && old.displayName === u.displayName && old.email === u.email && old.photoUrl === u.photoUrl
          ? old
          : u,
      )
    })
  }, [resetAccountData])

  // ── Günlük giriş ödülü (yalnızca Google ile giriş yapmış oyuncular) ─────
  //
  // Gerekçe: ödül kalıcı bir hesaba bağlı olmalı. Yerel (giriş yapmamış)
  // oyuncu tarayıcı verisini silerek her gün sınırsız para toplayabilirdi;
  // ayrıca iki alan adı (web.app / firebaseapp.com) iki ayrı cüzdan demek.
  //
  // Akış: ödül YERELDE hemen verilir (ağ beklemez); bulut durumu en fazla
  // 1,2 sn denenir, gelmezse/gecikirse arka planda birleştirilip yazılır.
  // Böylece engelli/yavaş ağlarda bile popup anında açılır.
  const claimDailyFor = useCallback(async (uid: string) => {
    const account = { uid } as AuthUser
    let timedOut = false
    const pull = pullDailyState(account).then((r) => {
      if (timedOut) {
        mergeDailyIntoLocal(r)
        void pushDailyState(account)
      }
      return r
    })
    const remote = await Promise.race([
      pull,
      new Promise<null>((resolve) =>
        window.setTimeout(() => {
          timedOut = true
          resolve(null)
        }, 1200),
      ),
    ])
    if (remote) mergeDailyIntoLocal(remote)
    const result = claimDailyLogin(loadWallet())
    if (result) {
      // Pencere, ödül verildiyse HER ZAMAN gösterilir.
      setDailyReward(result)
      setWallet(loadWallet())
    }
    void pushDailyState(account)
  }, [])

  const userUid = user?.uid ?? null
  useEffect(() => {
    if (showOnboard || !userUid) return
    const uid = userUid
    let alive = true
    let timer: number | null = null
    const schedule = () => {
      if (timer !== null) return
      timer = window.setTimeout(() => {
        timer = null
        if (!alive) return
        const stamp = `${uid}:${isoDay(todayIndex())}`
        if (dailyDoneRef.current === stamp) return
        dailyDoneRef.current = stamp
        void claimDailyFor(uid)
      }, 400)
    }
    schedule()
    // Uygulama açıkken (PWA arka planda) gün değişirse / ön plana dönünce tekrar dene.
    const onWake = () => {
      if (document.visibilityState === 'visible') schedule()
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    const id = window.setInterval(schedule, 30_000)
    return () => {
      alive = false
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
      window.clearInterval(id)
    }
  }, [showOnboard, userUid, claimDailyFor])

  // ── Eğitmen ilerlemesini buluttan çek ────────────────────────────────────
  useEffect(() => {
    if (!user || lessonsSyncedRef.current === user.uid) return
    lessonsSyncedRef.current = user.uid
    const account = { uid: user.uid } as AuthUser
    let cancelled = false
    void (async () => {
      try {
        const merged = await pullLessons(account)
        if (!cancelled) setLessonProgress(merged)
      } catch {
        /* ağ yoksa yerel ilerleme geçerli */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  // İlerleme değişince (ders bitince) buluta yaz.
  const handleLessonProgress = useCallback(
    (p: LessonProgress) => {
      setLessonProgress(p)
      if (user) void pushLessons({ uid: user.uid } as AuthUser)
    },
    [user],
  )

  // ── Ağ / alan adı sağlığı ───────────────────────────────────────────────
  // Ana alan adı "açılıyor ama varlıkları gelmiyor" durumundaysa (kurumsal
  // filtre) alternatif alan adına geçilir. Tamamen engellenmiş bir alan adında
  // sayfa hiç yüklenmediği için bu kontrol çalışamaz (bkz. docs/ağ-geçişi.md).
  useEffect(() => {
    if (!isPrimaryHost() || netCheckedRef.current) return
    netCheckedRef.current = true
    const timer = window.setTimeout(() => {
      void maybeSwitchToFallback(() => setNetSwitching(true)).catch(() => {})
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [])

  const effective = useMemo(() => {
    if (settings.themeMode === 'DARK') return 'dark'
    if (settings.themeMode === 'LIGHT') return 'light'
    return sysDark ? 'dark' : 'light'
  }, [settings.themeMode, sysDark])

  useEffect(() => {
    document.documentElement.dataset.color = settings.themeColor
    document.documentElement.dataset.effective = effective
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', effective === 'dark' ? '#000000' : '#f5f5f5')
    saveSettings(settings)
  }, [settings, effective])

  // ── Akşam seri hatırlatıcısı ─────────────────────────────────────────────
  // Firestore'daki abonelik belgesini güncel tut: seri, dondurma sayısı, dil ve
  // "bugün başarılı oyun var mı". Gönderici bu bilgiyle gereksiz bildirim atmaz.
  const lastSuccessDay = useMemo(
    () => (hasSuccessToday(game.stats) ? localDayKey() : null),
    [game.stats],
  )

  useEffect(() => {
    if (!settings.streakReminderEnabled) return
    // Oyun sırasında her tuşta yazmamak için kısa bir gecikme.
    const timer = window.setTimeout(() => {
      if (!isPushSupported()) return
      if (Notification.permission === 'granted') {
        void syncPushSubscription({
          reminderTime: settings.streakReminderTime,
          language: i18n.language,
          streak: game.streak,
          freezes: game.freezes,
          lastSuccessDay,
        })
      } else {
        // İzin geri alınmış: göndericiyi durdur.
        void markPushDisabled()
      }
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [
    settings.streakReminderEnabled,
    settings.streakReminderTime,
    game.streak,
    game.freezes,
    lastSuccessDay,
    i18n.language,
  ])

  const doSync = useCallback(
    async (u: AuthUser) => {
      setIsSyncing(true)
      try {
        const res = await syncWithCloud(u, game.stats)
        game.setStats(res.merged)
        void publishDirectory(u, res.merged)

        // Cüzdan + ayarlar: skorlardan ayrı belgelerde tutulur.
        const meta = await syncMeta(u, { wallet: walletRef.current, settings: settingsRef.current })
        // Senkron sürerken yapılan bir satın alma varsa kaybolmasın: en güncel
        // yerel cüzdanla bir kez daha birleştir (harcama sayacı sayesinde para geri gelmez).
        const mergedWallet = mergeWallets(loadWallet(), meta.wallet)
        saveWallet(mergedWallet)
        setWallet(mergedWallet)

        // Buluttaki ayarlar bu cihazdakinden yeniyse onu UYGULA. (Önceden yalnızca
        // "alındı" mesajı gösteriliyor, ayarlar hiç uygulanmıyordu.) Burada
        // updateSettings değil setSettings kullanılıyor: yerel "değişti" damgası
        // ilerlemez, sunucudaki sürüm kaynak olmaya devam eder.
        if (meta.settingsAdopted && meta.settings && JSON.stringify(meta.settings) !== JSON.stringify(settingsRef.current)) {
          setSettings(meta.settings)
        }

        // Kısa, dürüst mesaj: sayaç gürültüsü ve jargon yok (bkz. domain/syncMessage.ts).
        // Sonucu sakla: dil değişince mesaj yalnızca GERÇEK bir senkron sonucu varsa yenilenir.
        // walletAdopted: bulutta zaten bir cüzdan belgesi var mıydı (yoksa bu ilk
        // yedeklemedir). Önceden yanlışlıkla settingsAdopted'a bağlıydı; ayarlar
        // alınmadıkça false kalıp her senkronda "İlerlemen buluta yedeklendi." diyordu.
        const summary = {
          uploaded: res.uploaded,
          downloaded: res.downloaded,
          walletChanged: meta.walletChanged,
          settingsAdopted: meta.settingsAdopted,
          walletAdopted: meta.walletAdopted,
        }
        setSyncResult(summary)
        setSyncMessage(buildSyncMessage((key, options) => i18n.t(key, options), summary))
      } catch (e) {
        setSyncMessage(e instanceof Error ? e.message : i18n.t('sync.error'))
      } finally {
        setIsSyncing(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game.stats],
  )

  const handleSignIn = useCallback(async () => {
    if (!isFirebaseConfigured) {
      setSyncMessage(i18n.t('sync.notConfigured'))
      navigate('settings')
      return
    }
    setIsSyncing(true)
    setSyncResult(null)
    setSyncMessage(i18n.t('sync.signingIn'))
    try {
      const u = await signInWithGoogle()
      setUser(u)
      setSyncMessage(i18n.t('sync.signInSuccess'))
      await doSync(u)
    } catch (e) {
      setSyncMessage(e instanceof Error ? e.message : i18n.t('sync.signInFailed'))
    } finally {
      setIsSyncing(false)
    }
  }, [doSync, navigate])

  const handleSignOut = useCallback(async () => {
    // Çıkıştan önce son bir senkron denemesi: son oyunlar/para buluta yazılsın.
    // (Çevrimdışıysa hata yutulur; yerel veri yine temizlenir.)
    if (user) {
      try {
        await doSync(user)
      } catch {
        /* yoksay */
      }
    }
    await signOutUser()
    setSyncResult(null)
    setSyncMessage(i18n.t('sync.signedOut'))
    resetAccountData()
    setUser(null)
  }, [user, doSync, resetAccountData])

  const handleSyncNow = useCallback(() => {
    if (user) void doSync(user)
  }, [user, doSync])

  // Oturum zaten açıksa (yeniden ziyarette) verileri kendiliğinden çek.
  useEffect(() => {
    if (!user || autoSyncedRef.current) return
    autoSyncedRef.current = true
    void doSync(user)
  }, [user, doSync])

  // Senkron mesajını language değiştiğinde yenile — YALNIZCA gerçek bir senkron
  // sonucu varsa. (Aksi hâlde sıfır verilerle "İlerlemen buluta yedeklendi" gibi
  // yanıltıcı bir mesaj üretiliyor, giriş yapmamış kullanıcıya bile gösteriliyordu.)
  useEffect(() => {
    if (!i18n.language || !syncResult) return
    setSyncMessage(buildSyncMessage((key, options) => i18n.t(key, options), syncResult))
  }, [i18n.language, syncResult])

  // Kullanıcı ayarı değiştirdiğinde damgayı ilerlet (buluta yazılacak sürüm bu olur).
  const handleSettingsChange = useCallback((s: AppSettings) => {
    updateSettings(s)
    setSettings(s)
  }, [])

  // Bilinmeyen bir yol (örn. /foo) ile girildiyse özel 404 sayfası göster.
  const notFound = window.location.pathname !== '/'
  if (notFound) {
    return (
      <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
        <NotFoundScreen />
      </Suspense>
    )
  }

  // Yasaklı hesap: uygulama kullanılamaz, yalnızca çıkış yapılabilir.
  if (banned && user) {
    return (
      <main className="app">
        <div className="page">
          <div className="dialog blocked-dialog">
            <h2>{t('account.bannedTitle')}</h2>
            <p>{t('account.bannedBody')}</p>
            <button className="btn" onClick={() => void handleSignOut()}>
              {t('settings.signOut')}
            </button>
          </div>
        </div>
      </main>
    )
  }

  // Bakım modu: yönetici dışında herkes bilgilendirme ekranını görür.
  if (config.flags.maintenanceMode && !isAdminUser(user)) {
    return (
      <main className="app">
        <div className="page">
          <div className="dialog blocked-dialog">
            <h2>{t('app.maintenanceTitle')}</h2>
            <p>{t('app.maintenanceBody')}</p>
            <button className="btn" onClick={() => window.location.reload()}>
              {t('app.maintenanceReload')}
            </button>
          </div>
        </div>
      </main>
    )
  }

  const announcementText = config.announcement && !annDismissed ? config.announcement : ''

  return (
    <main className="app">
      {offline && (
        <div className="offline-bar">
          {t('app.offline')}
        </div>
      )}
      <UpdateBar />
      {showOnboard && (
        <Onboarding
          onDone={() => {
            markOnboarded()
            setShowOnboard(false)
          }}
        />
      )}
      {netSwitching && (
        <NetworkNotice
          onStay={() => {
            optToStay()
            setNetSwitching(false)
          }}
        />
      )}
      {dailyReward && !showOnboard && (
        <DailyRewardDialog
          result={dailyReward}
          equipped={wallet.equipped}
          onClose={() => setDailyReward(null)}
        />
      )}
      <div key={nav} className="page-enter" data-dir={navDir}>
        {nav === 'game' && (
          <GameScreen game={game} settings={settings} user={user} coins={wallet.coins} equipped={wallet.equipped} unlockedThemes={{ GOLD: wallet.goldUnlocked, ROSE: wallet.roseUnlocked }} ambient={wallet.ambientSelected} wallet={wallet} onWallet={setWallet} flags={config.flags} announcement={announcementText} onDismissAnnouncement={() => { dismissAnnouncement(config.announcement); setAnnDismissed(true) }} freezeNotice={freezeNotice} onDismissFreezeNotice={() => setFreezeNotice(null)} onSettingsChange={handleSettingsChange} onSignIn={handleSignIn} onNav={navigate} />
        )}
        {nav === 'lessons' && (
          <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
            <LessonsScreen
              progress={lessonProgress}
              onProgress={handleLessonProgress}
              onNav={navigate}
              signedIn={!!user}
            />
          </Suspense>
        )}
        {nav === 'streak' && (
          <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
            <StreakScreen streak={game.streak} freezes={game.freezes} coins={wallet.coins} onNav={navigate} />
          </Suspense>
        )}
        {/* DÜELLO (izole modül) — kaldırmak için bu bloğu ve yukarıdaki lazy import'u sil. */}
        {nav === 'duel' && (
          <Suspense
            fallback={
              <div className="loading">
                <div className="spinner" />
              </div>
            }
          >
            <DuelScreen user={user} onSignIn={handleSignIn} onNav={navigate} onDuelStat={handleDuelStat} />
          </Suspense>
        )}
        {nav === 'stats' && (
          <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
            <StatsScreen stats={game.stats} streak={game.streak} freezeLog={wallet.freezeLog} onNav={navigate} />
          </Suspense>
        )}
        {/* ORTAK ÇÖZÜM (izole modül) — kaldırmak için bu bloğu ve yukarıdaki lazy import'u sil. */}
        {nav === 'coop' && (
          <Suspense
            fallback={
              <div className="loading">
                <div className="spinner" />
              </div>
            }
          >
            <CoopScreen user={user} onSignIn={handleSignIn} onNav={navigate} onCoopStat={handleCoopStat} />
          </Suspense>
        )}
      {nav === 'badges' && (
        <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
          <BadgesScreen stats={game.stats} onNav={navigate} />
        </Suspense>
      )}
      {nav === 'shop' && (
        <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
          <ShopScreen wallet={wallet} onWallet={setWallet} onNav={navigate} settings={settings} onSettingsChange={handleSettingsChange} />
        </Suspense>
      )}
        {nav === 'admin' && (
          <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
            <AdminScreen user={user} wallet={wallet} onWallet={setWallet} onNav={navigate} />
          </Suspense>
        )}
        {nav === 'legal' && (
          <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
            <LegalScreen onNav={navigate} />
          </Suspense>
        )}
        {nav === 'settings' && (
          <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
          <SettingsScreen
            settings={settings}
            onChange={handleSettingsChange}
            user={user}
            isSyncing={isSyncing}
            syncMessage={syncMessage}
            unlockedThemes={{ GOLD: wallet.goldUnlocked, ROSE: wallet.roseUnlocked }}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSyncNow={handleSyncNow}
            onNav={navigate}
            onCleared={() => {
              game.refreshStats()
              game.setStats(loadStats())
            }}
            streak={game.streak}
            freezes={game.freezes}
            lastSuccessDay={lastSuccessDay}
            flags={config.flags}
          />
          </Suspense>
        )}
      </div>
    </main>
  )
}
