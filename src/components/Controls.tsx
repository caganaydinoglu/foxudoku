import { memo } from 'react'
import { Eraser, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function NumberPadInner({ size, onNumber }: { size: number; onNumber: (n: number) => void }) {
  if (size === 9) {
    return (
      <div className="pad2">
        <div className="pad-row">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className="num-btn" data-n={n} onClick={() => onNumber(n)}>
              {n}
            </button>
          ))}
        </div>
        <div className="pad-row">
          {[6, 7, 8, 9].map((n) => (
            <button key={n} className="num-btn" data-n={n} onClick={() => onNumber(n)}>
              {n}
            </button>
          ))}
          <div className="pad-spacer" />
        </div>
      </div>
    )
  }
  return (
    <div className="pad2">
      <div className="pad-row">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button key={n} className="num-btn" data-n={n} onClick={() => onNumber(n)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}

function ActionBarInner({
  canUndo,
  canErase,
  hints,
  hintsTotal,
  freeHints = 0,
  onUndo,
  onErase,
  onHint,
}: {
  canUndo: boolean
  canErase: boolean
  hints: number
  hintsTotal: number
  /** Elde kalan ücretsiz ipucu sayısı; normal hak bitse de buton açık kalır. */
  freeHints?: number
  onUndo: () => void
  onErase: () => void
  onHint: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="action-row">
      <button className="action-btn" data-act="undo" disabled={!canUndo} onClick={onUndo}>
        <Undo2 size={22} />
        {t('controls.undo')}
      </button>
      <button className="action-btn" data-act="erase" disabled={!canErase} onClick={onErase}>
        <Eraser size={22} />
        {t('controls.erase')}
      </button>
      <button className="action-btn primary" data-act="hint" disabled={hints <= 0 && freeHints <= 0} onClick={onHint}>
        <span className="dots">
          {Array.from({ length: hintsTotal }, (_, i) => (
            <span key={i} className={i < hints ? 'dot on' : 'dot'} />
          ))}
        </span>
        {t('controls.hint')}
      </button>
    </div>
  )
}

// Saniyelik süre güncellemelerinde tuş takımı ve eylem çubuğu yeniden çizilmesin.
export const NumberPad = memo(NumberPadInner, (a, b) => a.size === b.size)
export const ActionBar = memo(
  ActionBarInner,
  (a, b) =>
    a.canUndo === b.canUndo &&
    a.canErase === b.canErase &&
    a.hints === b.hints &&
    a.hintsTotal === b.hintsTotal &&
    a.freeHints === b.freeHints,
)
