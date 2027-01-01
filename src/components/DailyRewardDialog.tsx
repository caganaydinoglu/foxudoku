import { useTranslation } from 'react-i18next'
import { Coins, Flame, Gift, Sparkles } from 'lucide-react'
import { FoxLogo } from './FoxLogo'
import { useEscapeKey } from './a11y'
import type { AccessorySlot } from '../domain/accessories'
import { giftLabel, type DailyResult } from '../store/dailyLogin'

/**
 * Günlük giriş ödülü penceresi.
 *
 * Sade düzen: başlık → verilen para → giriş serisi ve sonraki hediye →
 * (varsa) günün hediyesi → tek buton.
 */
export function DailyRewardDialog({
  result,
  equipped,
  onClose,
}: {
  result: DailyResult
  equipped: Partial<Record<AccessorySlot, string | null>>
  onClose: () => void
}) {
  const { t } = useTranslation()
  useEscapeKey(onClose)
  const gift = result.gift ? giftLabel(result.gift) : null
  const giftText = gift ? String(t(gift.key, gift.params as never)) : null

  return (
    <div className="overlay daily-overlay">
      <div className="dialog daily-dialog">
        <div className="daily-glow" aria-hidden />
        <div className="daily-fox">
          <FoxLogo size={84} equipped={equipped} />
        </div>

        <h2 className="daily-title">{t('daily.title')}</h2>

        <div className="daily-coins-row">
          <div className="daily-coins">
            <Coins size={22} />
            <span>+{result.coins}</span>
            <em>{t('daily.coinsLabel')}</em>
          </div>
          <div className="daily-streak">
            <Flame size={14} />
            <span>{t('daily.loginStreak', { days: result.streak })}</span>
            {result.nextGiftIn !== null && (
              <>
                <span className="daily-sep" aria-hidden="true">•</span>
                <span>{t('daily.nextGift', { days: result.nextGiftIn })}</span>
              </>
            )}
          </div>
        </div>

        {result.missedYesterday && <div className="daily-note missed">{t('daily.missedReset')}</div>}

        {result.gift && (
          <div className="daily-gift">
            <div className="daily-gift-badge">
              <Gift size={18} />
              <span>{t('daily.giftTitle', { day: result.giftDay ?? 0 })}</span>
            </div>
            <div className="daily-gift-name">
              <Sparkles size={15} />
              {giftText}
            </div>
          </div>
        )}

        <button className="btn daily-btn" onClick={onClose}>
          {t('daily.collect')}
        </button>
      </div>
    </div>
  )
}
