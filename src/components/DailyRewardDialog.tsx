import { useTranslation } from 'react-i18next'
import { Coins, Flame, Gift, Snowflake, Sparkles } from 'lucide-react'
import { FoxLogo } from './FoxLogo'
import type { AccessorySlot } from '../domain/accessories'
import { giftLabel, MILESTONES, type DailyResult } from '../store/dailyLogin'

/**
 * Günlük giriş ödülü penceresi.
 *
 * Metin her gün değişir: başlık `streak`e göre dönen 5 varyanttan seçilir.
 * Böylece kullanıcı her açılışta aynı cümleyi okumaz.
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
  // 5 varyant, giriş serisine göre döner (her gün başka cümle, sayfa yenilenince değişmez).
  const variant = ((Math.max(1, result.streak) - 1) % 5) + 1
  const gift = result.gift ? giftLabel(result.gift) : null
  const giftText = gift ? String(t(gift.key, gift.params as never)) : null

  return (
    <div className="overlay daily-overlay">
      <div className="dialog daily-dialog">
        <div className="daily-glow" aria-hidden />
        <div className="daily-fox">
          <FoxLogo size={84} equipped={equipped} />
        </div>

        <h2 className="daily-title">{t(`daily.title${variant}`)}</h2>

        <div className="daily-coins-row">
          <div className="daily-coins">
            <Coins size={22} />
            <span>+{result.coins}</span>
            <em>{t('daily.coinsLabel')}</em>
          </div>
          <div className="daily-streak">
            <Flame size={14} />
            {t('daily.loginStreak', { days: result.streak })}
          </div>
        </div>

        {result.missedYesterday && result.freezesUsed > 0 && (
          <div className="daily-note freeze">
            <Snowflake size={14} />
            {t('daily.missedSaved', { days: result.freezesUsed })}
          </div>
        )}
        {result.missedYesterday && result.freezesUsed === 0 && (
          <div className="daily-note missed">{t('daily.missedReset')}</div>
        )}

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

        {!result.gift && result.nextGiftIn !== null && (
          <div className="daily-next">
            {t('daily.nextGift', { days: result.nextGiftIn, day: nextMilestone(result.streak) })}
          </div>
        )}

        <button className="btn daily-btn" onClick={onClose}>
          {t('daily.collect')}
        </button>
      </div>
    </div>
  )
}

function nextMilestone(streak: number): number {
  return MILESTONES.find((m) => streak < m) ?? MILESTONES[MILESTONES.length - 1]!
}
