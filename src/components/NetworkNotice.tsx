import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WifiOff } from 'lucide-react'

/**
 * "Bu ağda ana adres düzgün çalışmıyor" bilgilendirmesi.
 * Kısa bir geri sayımdan sonra alternatif alan adına geçilir; kullanıcı
 * isterse "burada kal" diyerek bu sekmede geçişi durdurabilir.
 */
export function NetworkNotice({
  seconds = 2,
  onStay,
}: {
  seconds?: number
  onStay: () => void
}) {
  const { t } = useTranslation()
  const [left, setLeft] = useState(seconds)

  useEffect(() => {
    if (left <= 0) return
    const timer = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [left])

  return (
    <div className="overlay net-overlay" role="alertdialog" aria-live="assertive">
      <div className="dialog net-dialog">
        <div className="net-icon">
          <WifiOff size={26} />
        </div>
        <h2>{t('net.title')}</h2>
        <p>{t('net.body')}</p>
        <p className="net-hint">{t('net.switching', { seconds: Math.max(left, 0) })}</p>
        <button className="btn ghost" onClick={onStay}>
          {t('net.stay')}
        </button>
      </div>
    </div>
  )
}
