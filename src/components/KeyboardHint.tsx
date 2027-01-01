import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Keyboard } from 'lucide-react'

/**
 * Fiziksel klavye kısayolları ipucu.
 *
 * Varsayılan olarak sade tek satırlık bir düğme; tıklanınca kısayol listesi
 * yumuşak bir açılma animasyonuyla görünür. Dokunmatik cihazlarda CSS
 * (.keyboard-hint) gizler.
 */
export function KeyboardHint() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <div className="kb-hint keyboard-hint">
      <button type="button" className="kb-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Keyboard size={14} />
        <span>{t('game.kbShortcuts')}</span>
        <ChevronDown size={13} className={open ? 'kb-chev open' : 'kb-chev'} />
      </button>
      <div className={open ? 'kb-panel open' : 'kb-panel'} aria-hidden={!open}>
        <div className="kb-panel-inner">
          <div className="kb-grid">
            <div className="kb-item">
              <span className="kb-keys">
                <kbd>1</kbd>
                <span className="kb-dash">–</span>
                <kbd>9</kbd>
              </span>
              <span>{t('game.kbType')}</span>
            </div>
            <div className="kb-item">
              <span className="kb-keys">
                <kbd>←</kbd>
                <kbd>↑</kbd>
                <kbd>↓</kbd>
                <kbd>→</kbd>
              </span>
              <span>{t('game.kbSelect')}</span>
            </div>
            <div className="kb-item">
              <span className="kb-keys">
                <kbd>⌫</kbd>
              </span>
              <span>{t('game.kbErase')}</span>
            </div>
            <div className="kb-item">
              <span className="kb-keys">
                <kbd>U</kbd>
              </span>
              <span>{t('game.kbUndo')}</span>
            </div>
            <div className="kb-item">
              <span className="kb-keys">
                <kbd>⌘Z</kbd>
                <kbd>⇧⌘Z</kbd>
              </span>
              <span>{t('game.kbRedo')}</span>
            </div>
            <div className="kb-item">
              <span className="kb-keys">
                <kbd>H</kbd>
              </span>
              <span>{t('game.kbHint')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
