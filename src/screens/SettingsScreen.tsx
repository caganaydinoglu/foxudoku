import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, BarChart3, BellRing, Cloud, Download, ExternalLink, Lock, LogOut, RefreshCw, Scale, Upload } from 'lucide-react'
import { SUPPORTED_LANGUAGES, getStoredLang, setStoredLang, loadLanguage, type LangCode } from '../i18n'
import i18n from '../i18n'
import type { AppSettings, ThemeColor, ThemeMode } from '../store/settings'
import { GOLD_PRICE, ROSE_PRICE } from '../store/wallet'
import { isFirebaseConfigured, refreshGoogleProfile, type AuthUser } from '../store/firebase'
import { isAdminUser } from '../store/admin'
import { GoogleLogo } from '../components/GoogleLogo'
import { usePhotoUrl, initialOf, isDefaultAvatar, clearPhotoCache } from '../components/usePhotoUrl'
import { clearStats } from '../store/stats'
import { exportBackup, importBackup } from '../store/backup'
import { useEscapeKey } from '../components/a11y'
import type { FeatureFlags } from '../store/appConfig'
import { snapReminderTime } from '../domain/streakReminder'
import {
  disablePush,
  isIos,
  isIosStandalone,
  isPushSupported,
  showTestNotification,
  subscribeToPush,
} from '../store/push'

type Nav = 'game' | 'streak' | 'stats' | 'settings' | 'badges' | 'shop' | 'admin' | 'legal' | 'lessons'

// Gizli test girişi yalnızca geliştirme derlemesine girer; canlı pakete dahil edilmez.
const DevTestLoginDialog = import.meta.env.DEV
  ? lazy(() => import('../components/TestLoginDialog').then((m) => ({ default: m.TestLoginDialog })))
  : null

function GitHubMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  )
}

const COLORS: { id: ThemeColor; hex: string; price?: number; key?: 'GOLD' | 'ROSE' }[] = [
  { id: 'ORANGE', hex: '#FF8C00' },
  { id: 'CYAN', hex: '#00B8D4' },
  { id: 'EMERALD', hex: '#00E676' },
  { id: 'PURPLE', hex: '#A55EEA' },
  { id: 'GOLD', hex: '#FFD60A', price: GOLD_PRICE, key: 'GOLD' },
  { id: 'ROSE', hex: '#FF5FA2', price: ROSE_PRICE, key: 'ROSE' },
]

export function SettingsScreen({
  settings,
  onChange,
  user,
  isSyncing,
  syncMessage,
  unlockedThemes,
  onSignIn,
  onSignOut,
  onSyncNow,
  onNav,
  onCleared,
  streak,
  freezes,
  lastSuccessDay,
  flags,
}: {
  settings: AppSettings
  onChange: (s: AppSettings) => void
  user: AuthUser | null
  isSyncing: boolean
  syncMessage: string | null
  unlockedThemes: { GOLD: boolean; ROSE: boolean }
  onSignIn: () => void
  onSignOut: () => void
  onSyncNow: () => void
  onNav: (n: Nav) => void
  onCleared: () => void
  /** Akşam hatırlatıcısı kaydına yazılacak güncel seri bilgisi. */
  streak: number
  freezes: number
  lastSuccessDay: string | null
  flags: FeatureFlags
}) {
  // Profil fotoğrafı engelli ağlarda yüklenmeyebilir: baş harfe düşeriz.
  const avatar = usePhotoUrl(user?.photoUrl, user?.uid)
  const [showDelete, setShowDelete] = useState(false)
  const [lang, setLang] = useState<LangCode>(() => getStoredLang())
  const [showTestLogin, setShowTestLogin] = useState(false)
  // Profil fotoğrafı tanılama: Google hesabında fotoğraf olup olmadığını
  // kullanıcıya dürüstçe söylemek için son tazeleme sonucu tutulur.
  const [photoState, setPhotoState] = useState<'idle' | 'checking' | 'ok' | 'none' | 'error'>('idle')
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [backupPrompt, setBackupPrompt] = useState<'export' | 'import' | null>(null)
  // Esc: açık diyalogları kapatır (onaylamaz — güvenli taraf).
  useEscapeKey(() => setBackupPrompt(null), backupPrompt !== null)
  useEscapeKey(() => setShowDelete(false), showDelete)
  const backupInputRef = useRef<HTMLInputElement | null>(null)
  const [pushMsg, setPushMsg] = useState<string | null>(null)
  const [pushBusy, setPushBusy] = useState(false)
  // Geliştirmede gizli test girişi: "© 2026 FOXUDOKU" satırına 2 saniye içinde 5 kez
  // dokunulunca açılır. Canlı derlemede bu kod ve diyalog pakete girmez.
  const testTaps = useRef({ n: 0, t: 0 })
  const onCopyrightTap = () => {
    if (!import.meta.env.DEV) return
    const now = Date.now()
    if (now - testTaps.current.t > 2000) testTaps.current.n = 0
    testTaps.current.n += 1
    testTaps.current.t = now
    if (testTaps.current.n >= 5) {
      testTaps.current.n = 0
      setShowTestLogin(true)
    }
  }

  const { t } = useTranslation()

  const isAdminAccount = isAdminUser(user)
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => onChange({ ...settings, [k]: v })

  // Akşam hatırlatıcısı: izin + push aboneliği yalnızca kullanıcı hareketiyle
  // (toggle tıklaması) kurulur. Tarayıcı bunu zorunlu kılar.
  const pushPrefs = () => ({
    reminderTime: settings.streakReminderTime,
    language: i18n.language,
    streak,
    freezes,
    lastSuccessDay,
  })

  const toggleReminder = async (next: boolean) => {
    if (pushBusy) return
    setPushMsg(null)
    if (!next) {
      set('streakReminderEnabled', false)
      setPushBusy(true)
      await disablePush()
      setPushBusy(false)
      return
    }
    setPushBusy(true)
    const result = await subscribeToPush(pushPrefs())
    setPushBusy(false)
    if (result === 'granted') {
      set('streakReminderEnabled', true)
      setPushMsg(t('settings.streakReminderEnabledMsg'))
      return
    }
    set('streakReminderEnabled', false)
    if (result === 'denied') setPushMsg(t('settings.streakReminderDenied'))
    else if (result === 'unsupported') setPushMsg(t('settings.streakReminderUnsupported'))
    else setPushMsg(t('settings.streakReminderError'))
  }

  // Ayar açık ama tarayıcı izni sonradan geri alınmışsa kullanıcıyı uyar.
  useEffect(() => {
    if (!settings.streakReminderEnabled) return
    if (!isPushSupported()) {
      setPushMsg(t('settings.streakReminderUnsupported'))
      return
    }
    if (Notification.permission !== 'granted') {
      setPushMsg(t('settings.streakReminderDenied'))
    } else if (isIos() && !isIosStandalone()) {
      setPushMsg(t('settings.streakReminderIosHint'))
    }
  }, [settings.streakReminderEnabled, t])

  const themeModeLabel = (m: ThemeMode) =>
    m === 'SYSTEM' ? t('settings.themeSystem') : m === 'LIGHT' ? t('settings.themeLight') : t('settings.themeDark')

  const doExport = () => {
    try {
      const json = exportBackup()
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `foxudoku-yedek-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      setBackupMsg({ ok: true, text: t('settings.backupExportDone') })
    } catch {
      setBackupMsg({ ok: false, text: t('settings.backupError') })
    }
  }

  const onImportFile = async (file: File | null | undefined) => {
    if (!file) return
    try {
      const text = await file.text()
      const res = importBackup(text)
      if (res.ok) {
        setBackupMsg({ ok: true, text: t('settings.backupImportDone', { fields: res.fields }) })
        // Tüm ekranlar yeni verilerle açılsın.
        window.setTimeout(() => window.location.reload(), 900)
      } else {
        setBackupMsg({ ok: false, text: res.error === 'version' ? t('settings.backupVersion') : t('settings.backupInvalid') })
      }
    } catch {
      setBackupMsg({ ok: false, text: t('settings.backupInvalid') })
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = ''
    }
  }

  /**
   * Google hesabındaki güncel fotoğraf adresini tazeler.
   * `reload()` Firebase'in bayat kaydını döndürür; bu yüzden Google ile kısa bir
   * yeniden doğrulama (popup) yapılır ve gelen taze photoURL uygulanır.
   */
  const refreshPhoto = async () => {
    setPhotoState('checking')
    const res = await refreshGoogleProfile()
    if (res.status === 'cancelled') {
      setPhotoState('idle')
      return
    }
    if (res.status === 'error') {
      setPhotoState('error')
      return
    }
    if (res.status === 'ok' && !isDefaultAvatar(res.photoUrl)) {
      clearPhotoCache(user?.uid)
      setPhotoState('ok')
      // Yeni adresi göstermek için sayfayı tazele (Firebase oturumu korunur).
      window.setTimeout(() => window.location.reload(), 600)
    } else {
      setPhotoState('none')
    }
  }

  return (
    <>
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="icon-btn" onClick={() => onNav('game')} title={t('common.back')}>            <ArrowLeft size={20} />
          </button>
          <h1 className="page-title">{t('settings.title')}</h1>
        </div>
      </header>

      <div className="page settings">
        <div className="set-grid">
          <div className="set-col">
        <div className="center">
          <h3 style={{ margin: '8px 0' }}>{t('settings.languageTitle')}</h3>
          <div className="card" style={{ textAlign: 'left' }}>
            <div className="hl">{t('settings.interfaceLanguage')}</div>
            <select
              value={lang}
              onChange={(e) => {
                const code = e.target.value as LangCode
                setLang(code)
                void loadLanguage(code).then(() => {
                  i18n.changeLanguage(code)
                  setStoredLang(code)
                })
              }}
              style={{
                width: '100%',
                marginTop: 8,
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--bg)',
                color: 'var(--on-bg)',
                border: '1px solid var(--border-soft)',
                fontFamily: 'inherit',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
            <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--on-surface-variant)' }}>
              {t('settings.languageNote')}
            </p>
          </div>
        </div>
        <div className="center">
          <h3 style={{ margin: '8px 0' }}>{t('settings.signInTitle')}</h3>
          <div className="card" style={{ textAlign: 'left' }}>
            {!isFirebaseConfigured ? (
              <>
                <div className="hl">{t('settings.cloudOff')}</div>
                <p style={{ margin: '8px 0' }}>
                  {t('settings.cloudOffDesc')}
                </p>
                <p style={{ margin: 0, fontSize: 13 }}>
                  {t('settings.cloudOffHint')}
                </p>
              </>
            ) : user ? (
              <>
                <div className="acct-row">
                  <div className="avatar-lg">
                    {avatar.src ? (
                      <img src={avatar.src} alt="" width={52} height={52} style={{ display: 'block', borderRadius: '50%' }} onError={avatar.markFailed} />
                    ) : (
                      initialOf(user.displayName)
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ color: 'var(--on-bg)', display: 'block' }}>{user.displayName ?? t('auth.googleUser')}</b>
                    {user.email && (
                      <span style={{ fontSize: 12, wordBreak: 'break-all' }}>{user.email}</span>
                    )}
                    <div className="acct-status">
                      <Cloud size={13} className="acct-status-ico" />
                      <span>{isSyncing ? t('settings.syncing') : syncMessage || t('settings.cloudActiveShort')}</span>
                    </div>
                  </div>
                  <button
                    className="icon-btn acct-photo-btn"
                    onClick={() => void refreshPhoto()}
                    disabled={photoState === 'checking'}
                    title={t('settings.photoRefresh')}
                    aria-label={t('settings.photoRefresh')}
                  >
                    <RefreshCw size={15} className={photoState === 'checking' ? 'spin' : undefined} />
                  </button>
                </div>
                {photoState !== 'idle' && (
                  <p className={`photo-note${photoState === 'none' || photoState === 'error' ? ' warn' : ''}`}>
                    {photoState === 'checking' && t('settings.photoChecking')}
                    {photoState === 'ok' && t('settings.photoFound')}
                    {photoState === 'none' && t('settings.photoNone')}
                    {photoState === 'error' && t('settings.photoError')}
                  </p>
                )}
                <div className="btn-row">
                  <button className="btn" style={{ marginTop: 12 }} disabled={isSyncing} onClick={onSyncNow}>
                    <RefreshCw size={16} className={isSyncing ? 'spin' : undefined} />
                    {isSyncing ? t('settings.syncing') : t('settings.syncBtn')}
                  </button>
                  <button className="btn ghost" style={{ marginTop: 12 }} onClick={onSignOut}>
                    <LogOut size={16} /> {t('settings.signOut')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="hl">{t('settings.backupTitle')}</div>
                <p style={{ margin: '8px 0' }}>
                  {t('settings.backupDesc')}
                </p>
                {syncMessage && <div className="sync-msg">{syncMessage}</div>}
                <button className="btn" disabled={isSyncing} onClick={onSignIn}>
                  {!isSyncing && <GoogleLogo size={17} />} {isSyncing ? t('settings.signingIn') : t('settings.signInBtn')}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="center">
          <h3>{t('settings.appearance')}</h3>
          <div className="seg">
            {(['SYSTEM', 'LIGHT', 'DARK'] as ThemeMode[]).map((m) => (
              <button
                key={m}
                className={settings.themeMode === m ? 'sel' : ''}
                onClick={() => set('themeMode', m)}
              >
                {themeModeLabel(m)}
              </button>
            ))}
          </div>
        </div>

        <div className="center">
          <h3>{t('settings.themeColorTitle')}</h3>
          <div className="color-row">
            {COLORS.map((c) => {
              const locked = c.key ? !unlockedThemes[c.key] : false
              return (
                <button
                  key={c.id}
                  className={settings.themeColor === c.id && !locked ? 'color-dot sel' : 'color-dot'}
                  style={{ background: locked ? 'var(--secondary-btn)' : c.hex }}
                  onClick={() => {
                    if (locked) onNav('shop')
                    else set('themeColor', c.id)
                  }}
                  title={locked ? t('settings.themeLocked', { price: c.price }) : c.id}
                  aria-label={c.id}
                >
                  {locked && <Lock size={18} color="var(--on-surface-variant)" />}
                </button>
              )
            })}
          </div>
          <div style={{ fontSize: 12, color: 'var(--on-surface-variant)', marginTop: 8 }}>
            {t('settings.themeLockedNote')}
          </div>
        </div>

        <Toggle
          title={t('settings.relaxationTitle')}
          sub={t('settings.relaxationSub')}
          checked={settings.relaxationMode}
          onChange={(v) => set('relaxationMode', v)}
        />
        <Toggle
          title={t('settings.hapticTitle')}
          sub={t('settings.hapticSub')}
          checked={settings.vibrationEnabled}
          onChange={(v) => set('vibrationEnabled', v)}
        />
        <Toggle
          title={t('settings.hardcoreTitle')}
          sub={t('settings.hardcoreSub')}
          checked={settings.hardcoreMode}
          onChange={(v) => set('hardcoreMode', v)}
        />
        <Toggle
          title={t('settings.streakReminderTitle')}
          sub={t('settings.streakReminderSub')}
          checked={settings.streakReminderEnabled}
          onChange={(v) => void toggleReminder(v)}
        />
        {settings.streakReminderEnabled && (
          <div style={{ padding: '4px 0 8px 28px' }}>
            <label
              htmlFor="streak-reminder-time"
              style={{ fontSize: 13, color: 'var(--on-surface-variant)' }}
            >
              {t('settings.streakReminderTime')}
            </label>
            <input
              id="streak-reminder-time"
              className="duel-input"
              type="time"
              step={1800}
              value={settings.streakReminderTime}
              onChange={(e) => set('streakReminderTime', snapReminderTime(e.target.value))}
              style={{ display: 'block', marginTop: 4, width: 160, fontSize: 16 }}
            />
            <button
              className="btn ghost"
              style={{ marginTop: 8 }}
              onClick={async () => {
                const ok = await showTestNotification(
                  t('reminder.pushTitle'),
                  t('settings.streakReminderTestBody'),
                )
                setPushMsg(
                  ok ? t('settings.streakReminderTestSent') : t('settings.streakReminderError'),
                )
              }}
            >
              <BellRing size={16} /> {t('settings.streakReminderTest')}
            </button>
          </div>
        )}
        {pushBusy && (
          <div style={{ fontSize: 12, color: 'var(--on-surface-variant)', padding: '0 0 8px 4px' }}>
            {t('settings.streakReminderSettingUp')}
          </div>
        )}
        {pushMsg && (
          <div style={{ fontSize: 12, color: 'var(--on-surface-variant)', padding: '0 0 8px 4px' }}>
            {pushMsg}
          </div>
        )}
        {flags.statsEnabled && (
          <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => onNav('stats')}>
            <BarChart3 size={18} /> {t('settings.viewStats')}
          </button>
        )}
        <button
          className="btn"
          style={{ background: 'color-mix(in srgb, var(--error) 18%, transparent)', color: 'var(--error)' }}
          onClick={() => setShowDelete(true)}
        >
          {t('settings.deleteProgress')}
        </button>

        {/* Neden FOXUDOKU? — klasik sudokudan farkları kısa maddelerle */}
        <div className="center">
          <h3 style={{ margin: '8px 0' }}>{t('settings.whyTitle')}</h3>
          <div className="card why-card" style={{ textAlign: 'left' }}>
            {(['1', '2', '3', '4', '5'] as const).map((n) => (
              <div className="why-item" key={n}>
                <b className="hl">{t(`settings.why${n}Title`)}</b>
                <span>{t(`settings.why${n}Desc`)}</span>
              </div>
            ))}
          </div>
        </div>
          </div>
          <div className="set-col">
        <div className="center">
          <h3 style={{ margin: '8px 0' }}>{t('settings.backupSectionTitle')}</h3>
          <div className="card" style={{ textAlign: 'left' }}>
            <div className="hl">{t('settings.backupSectionHeading')}</div>
            <p style={{ margin: '6px 0 0', fontSize: 13 }}>{t('settings.backupSectionDesc')}</p>
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button className="btn ghost" onClick={() => (user ? doExport() : setBackupPrompt('export'))}>
                <Download size={16} /> {t('settings.backupExport')}
              </button>
              <button
                className="btn ghost"
                onClick={() => (user ? backupInputRef.current?.click() : setBackupPrompt('import'))}
              >
                <Upload size={16} /> {t('settings.backupImport')}
              </button>
            </div>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => void onImportFile(e.target.files?.[0])}
            />
            {backupMsg && (
              <p className={`photo-note${backupMsg.ok ? '' : ' warn'}`} style={{ marginTop: 8 }}>
                {backupMsg.text}
              </p>
            )}
          </div>
        </div>

        {backupPrompt && (
          <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) setBackupPrompt(null) }}>
            <div className="dialog" role="dialog" aria-modal="true" aria-label={t('settings.backupPromptTitle')}>
              <h2>{t('settings.backupPromptTitle')}</h2>
              <p className="backup-prompt-text">{t('settings.backupPromptBody')}</p>
              <button
                className="btn"
                onClick={() => {
                  const action = backupPrompt
                  setBackupPrompt(null)
                  onSignIn()
                  // Giriş başarılı olursa kullanıcı zaten dosyayı istediği işlem için tekrar basar;
                  // burada sadece yönlendirme yapıyoruz.
                  void action
                }}
              >
                <GoogleLogo size={17} /> {t('settings.backupPromptSignIn')}
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  const action = backupPrompt
                  setBackupPrompt(null)
                  if (action === 'export') doExport()
                  else backupInputRef.current?.click()
                }}
              >
                {backupPrompt === 'export' ? t('settings.backupPromptAnywayExport') : t('settings.backupPromptAnywayImport')}
              </button>
              <button className="btn ghost" onClick={() => setBackupPrompt(null)}>
                {t('settings.cancelBtn')}
              </button>
            </div>
          </div>
        )}

        <InstallSection />

        <div className="center">
          <h3>GITHUB</h3>
          <a
            className="card gh-card"
            href="https://github.com/caganaydinoglu"
            target="_blank"
            rel="noopener noreferrer"
          >
            <GitHubMark size={28} />
            <div className="gh-card-text">
              <b>@caganaydinoglu</b>
              <span>github.com/caganaydinoglu</span>
            </div>
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>

        <div className="center">
          <h3>{t('settings.scanFromPhone')}</h3>
          <div className="card qr-card">
            <img src="/qr-site.png" alt={t('settings.qrAlt')} width={180} height={180} className="qr-img" />
            <div style={{ textAlign: 'left' }}>
              <div className="hl">{t('settings.qrHeading')}</div>
              <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                {t('settings.qrDesc')}
              </p>
            </div>
          </div>
        </div>

        <div className="center">
          <h3 style={{ margin: '8px 0' }}>{t('settings.howToPlay')}</h3>
          <div className="card" style={{ textAlign: 'left' }}>
            <div>• {t('settings.htp1')}</div>
            <div>• {t('settings.htp2')}</div>
            <div>• {t('settings.htp3')}</div>
            <div>• {t('settings.htp4')}</div>
          </div>

          <h3 style={{ margin: '18px 0 8px' }}>{t('settings.scoring')}</h3>
          <div className="card" style={{ textAlign: 'left' }}>
            <div className="hl">{t('settings.scoringWin')}</div>
            <div>• {t('settings.scoringBase1')}</div>
            <div>• {t('settings.scoringBase2')}</div>
            <div>• {t('settings.scoringTime')}</div>
            <div>• {t('settings.scoringHint')}</div>
            <div style={{ marginTop: 6 }} className="bad-t">
              {t('settings.scoringLose')}
            </div>
            <div>• {t('settings.scoringLose1')}</div>
            <div>• {t('settings.scoringLose2')}</div>
          </div>

          <button
            className="btn ghost"
            style={{ width: '100%', marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            onClick={() => onNav('legal')}
          >
            <Scale size={16} /> {t('legal.button')} {t('legal.buttonSub')}
          </button>
        </div>
          </div>
        </div>

        <div className="credits">
          <b
            style={{ cursor: isAdminAccount ? 'pointer' : 'default', userSelect: 'none' }}
            onClick={() => {
              if (isAdminAccount) onNav('admin')
            }}
            title={isAdminAccount ? t('settings.adminPanel') : undefined}
          >
            {t('settings.credits')}
          </b>
          <div>cagandev@icloud.com</div>
          <div onClick={onCopyrightTap} style={{ color: 'var(--on-surface-variant)', marginTop: 8, userSelect: 'none' }}>
            {t('settings.copyright')}
          </div>
          <div style={{ color: 'var(--on-surface-variant)', fontSize: 12 }}>
            {user ? `${user.email ?? ''} • ${t('settings.footerCloud')}` : t('settings.footerLocal')}
          </div>
          <div style={{ color: 'var(--on-surface-variant)', fontSize: 11, marginTop: 4 }}>
            {t('settings.version', { version: __APP_VERSION__ })}
          </div>
        </div>
      </div>

      {showDelete && (
        <div className="overlay">
          <div className="dialog">
            <h2>{t('settings.deleteTitle')}</h2>
            <p style={{ color: 'var(--on-surface-variant)' }}>
              {t('settings.deleteBody')}
              {user && ` ${t('settings.deleteBodyCloud')}`}
            </p>
            <button
              className="btn"
              style={{ background: 'var(--error)', color: '#fff' }}
              onClick={() => {
                clearStats()
                onCleared()
                setShowDelete(false)
              }}
            >
              {t('settings.deleteBtn')}
            </button>
            <button className="btn ghost" onClick={() => setShowDelete(false)}>
              {t('settings.cancelBtn')}
            </button>
          </div>
        </div>
      )}
      {DevTestLoginDialog && showTestLogin && (
        <Suspense fallback={null}>
          <DevTestLoginDialog onClose={() => setShowTestLogin(false)} />
        </Suspense>
      )}
    </>
  )
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function InstallSection() {
  const { t } = useTranslation()
  const [promptEvt, setPromptEvt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(
    () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true,
  )

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault()
      setPromptEvt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', h)
    return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])

  const install = async () => {
    if (!promptEvt) return
    await promptEvt.prompt()
    const choice = await promptEvt.userChoice
    if (choice.outcome === 'accepted') {
      setInstalled(true)
      setPromptEvt(null)
    }
  }

  return (
    <div className="center">
      <h3>{t('settings.installTitle')}</h3>
      <div className="card" style={{ textAlign: 'left' }}>
        {installed ? (
          <div className="hl">{t('settings.installed')}</div>
        ) : promptEvt ? (
          <>
            <p style={{ margin: '0 0 12px' }}>
              {t('settings.installDesc')}
            </p>
            <button className="btn" style={{ marginTop: 0 }} onClick={install}>
              <Download size={18} /> {t('settings.installBtn')}
            </button>
          </>
        ) : (
          <p style={{ margin: 0, fontSize: 13 }}>
            {t('settings.installIos')}<br />
            {t('settings.installAndroid')}<br />
            {t('settings.installMac')}
          </p>
        )}
        {/* Android APK (GitHub Releases): Play Store dışı doğrudan kurulum */}
        <a
          className="btn ghost install-apk"
          href="https://github.com/caganaydinoglu/foxudoku/releases/latest/download/FOXUDOKU.apk?download=1"
          target="_blank"
          rel="noopener noreferrer"
          style={{ marginTop: 12, textDecoration: 'none', boxSizing: 'border-box' }}
        >
          <Download size={18} /> {t('settings.installApk')}
        </a>
        <p style={{ margin: '6px 0 0', fontSize: 11.5, color: 'var(--on-surface-variant)' }}>
          {t('settings.installApkNote')}
        </p>
      </div>
    </div>
  )
}

function Toggle({
  title,
  sub,
  checked,
  onChange,
}: {
  title: string
  sub: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="toggle-row">
      <div className="tx">
        <b>{title}</b>
        <span>{sub}</span>
      </div>
      <button className={checked ? 'switch on' : 'switch'} onClick={() => onChange(!checked)} aria-pressed={checked} />
    </div>
  )
}
