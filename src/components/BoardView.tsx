import { memo } from 'react'
import { boxDims, type SudokuCell } from '../domain/sudoku'
import { useTranslation } from 'react-i18next'

interface Props {
  board: SudokuCell[][]
  selectedRow: number
  selectedCol: number
  errorRow: number
  errorCol: number
  hideError: boolean
  won: boolean
  onCell: (r: number, c: number) => void
  /**
   * Ortak çözüm: hücreyi dolduran oyuncunun rengi (kim neyi yazdı görünsün).
   * Verilmezse klasik görünüm (tek renk) korunur.
   */
  ownerColor?: (r: number, c: number) => string | null
  /** Ortak çözüm: arkadaşın seçili hücresi (halka ile işaretlenir) */
  peerRow?: number
  peerCol?: number
  /** Ortak çözüm: arkadaşın rengi */
  peerColor?: string
  /**
   * Eğitmen dersleri: vurgulanacak hücreler (öğretilen desen).
   * Tahtayı kilitlemez; yalnızca görsel işaret koyar.
   */
  highlight?: [number, number][]
}

function BoardViewInner({ board, selectedRow, selectedCol, errorRow, errorCol, hideError, won, onCell, ownerColor, peerRow, peerCol, peerColor, highlight }: Props) {
  const { t } = useTranslation()
  const size = board.length
  const { boxWidth, boxHeight } = boxDims(size)
  const showError = !hideError && errorRow >= 0
  const showPeer = peerColor !== undefined && peerRow !== undefined && peerCol !== undefined
  const hl = highlight && highlight.length > 0 ? new Set(highlight.map(([hr, hc]) => `${hr},${hc}`)) : null

  return (
    <div className={won ? 'board won' : 'board'}>
      <div className="board-inner">
        {board.map((row, r) => (
          <div key={r} className="b-row-wrap">
            <div className="b-row">
              {row.map((cell, c) => {
                const boxR = Math.floor(r / boxHeight)
                const boxC = Math.floor(c / boxWidth)
                const alt = (boxR + boxC) % 2 !== 0
                const isSel = r === selectedRow && c === selectedCol
                const isErr = showError && r === errorRow && c === errorCol
                const isPeer = showPeer && r === peerRow && c === peerCol
                const isHl = !!hl && hl.has(`${r},${c}`)
                const owner = ownerColor ? ownerColor(r, c) : null
                const corner =
                  r === 0 && c === 0
                    ? ' corner-tl'
                    : r === 0 && c === size - 1
                      ? ' corner-tr'
                      : r === size - 1 && c === 0
                        ? ' corner-bl'
                        : r === size - 1 && c === size - 1
                          ? ' corner-br'
                          : ''
                const lastInBoxH = c % boxWidth === boxWidth - 1 && c !== size - 1
                const lastCol = c === size - 1
                return (
                  <div key={c} style={{ display: 'contents' }}>
                    <button
                      className={`cell deal${corner}${alt ? ' alt' : ''}${isSel ? ' selected' : ''}${isErr ? ' error-cell' : ''}${isPeer ? ' peer' : ''}${isHl ? ' hl' : ''}`}
                      style={{
                        animationDelay: `${(r * size + c) * 10}ms`,
                        ...(isPeer && peerColor ? { boxShadow: `inset 0 0 0 2px ${peerColor}` } : {}),
                      }}
                      onClick={() => onCell(r, c)}
                      aria-label={t('game.cellAria', { row: r + 1, col: c + 1 })}
                    >
                      {cell.value !== 0 && (
                        <span className={cell.isFixed ? 'v-fixed' : 'v-user'} style={owner ? { color: owner } : undefined}>
                          {cell.value}
                        </span>
                      )}
                    </button>
                    {!lastCol && <div className={lastInBoxH ? 'vline box' : 'vline soft'} />}
                  </div>
                )
              })}
            </div>
            {r !== size - 1 && (
              <div className={r % boxHeight === boxHeight - 1 ? 'hline box' : 'hline soft'} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Tahta 81 (9x9) / 36 (6x6) hücre çizer; saniyelik süre güncellemelerinde
 * gereksiz yere yeniden çizilmesin diye memo'lanır. `onCell` her çizimde
 * yeni bir kapanış olabilir; davranışı değişmediği için karşılaştırmada yok sayılır.
 */
export const BoardView = memo(BoardViewInner, (a, b) =>
  a.board === b.board &&
  a.selectedRow === b.selectedRow &&
  a.selectedCol === b.selectedCol &&
  a.errorRow === b.errorRow &&
  a.errorCol === b.errorCol &&
  a.hideError === b.hideError &&
  a.won === b.won &&
  a.ownerColor === b.ownerColor &&
  a.peerRow === b.peerRow &&
  a.peerCol === b.peerCol &&
  a.peerColor === b.peerColor &&
  a.highlight === b.highlight,
)
