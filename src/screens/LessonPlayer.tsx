import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Check, Star, X } from 'lucide-react'
import { BoardView } from '../components/BoardView'
import { FoxLogo } from '../components/FoxLogo'
import { SpeechBubble, Typewriter } from '../components/SpeechBubble'
import { boxDims, type SudokuCell } from '../domain/sudoku'
import { buildSteps, checkPlace, checkQuiz, starsFor } from '../domain/lessons/runner'
import type { Lesson } from '../domain/lessons/types'

/** Eğitmen dersinde tilkinin sabit kıyafeti: kep + yuvarlak gözlük + papyon. */
const TEACHER_OUTFIT = {
  hat: 'hatMortarboard',
  glasses: 'glassesRound',
  scarf: 'scarfBowtie',
} as const

export function LessonPlayer({
  lesson,
  index,
  total,
  onClose,
  onComplete,
}: {
  lesson: Lesson
  /** Global ders sırası (0 tabanlı) — başlıkta "Ders 7" için. */
  index: number
  total: number
  onClose: () => void
  /** Ders bitince çağrılır (yıldız 1..3). */
  onComplete: (stars: number) => void
}) {
  const { t } = useTranslation()
  const steps = useMemo(() => buildSteps(lesson), [lesson])
  const [stepIndex, setStepIndex] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [written, setWritten] = useState<Record<string, number>>({})
  const [selected, setSelected] = useState<[number, number] | null>(null)
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | 'focus' | null>(null)
  const [finished, setFinished] = useState(false)
  const [chosen, setChosen] = useState<number | null>(null)

  const step = steps[stepIndex]
  const highlight = step && step.kind === 'highlight' ? step.cells : lesson.pattern

  // Tahta: verilen sayılar sabit, oyuncunun yazdıkları kullanıcı değeri.
  const board = useMemo<SudokuCell[][]>(() => {
    const size = lesson.size
    return Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => {
        const given = lesson.givens[r]?.[c] ?? 0
        const user = written[`${r},${c}`] ?? 0
        return {
          row: r,
          col: c,
          value: given || user,
          isFixed: given !== 0,
        }
      }),
    )
  }, [lesson, written])

  const { boxWidth } = boxDims(lesson.size)
  const digits = Array.from({ length: lesson.size }, (_, i) => i + 1)

  const next = () => {
    setFeedback(null)
    setChosen(null)
    if (stepIndex >= steps.length - 1) {
      setFinished(true)
      return
    }
    setStepIndex((i) => i + 1)
  }

  const onCell = (r: number, c: number) => {
    if (!step || step.kind !== 'place') return
    setSelected([r, c])
    setFeedback(null)
  }

  const onDigit = (v: number) => {
    if (!step || step.kind !== 'place') return
    if (!selected) {
      setFeedback('focus')
      return
    }
    const [r, c] = selected
    // Vurgulanan hücre dışına yazmaya çalışmak ceza değil, sadece yönlendirme.
    if (r !== step.cell[0] || c !== step.cell[1]) {
      setFeedback('focus')
      return
    }
    if (checkPlace(step, v)) {
      setWritten((w) => ({ ...w, [`${r},${c}`]: v }))
      setFeedback('correct')
    } else {
      setWrong((n) => n + 1)
      setFeedback('wrong')
    }
  }

  const onQuiz = (i: number) => {
    if (!step || step.kind !== 'quiz') return
    setChosen(i)
    if (checkQuiz(step, i)) {
      setFeedback('correct')
    } else {
      setWrong((n) => n + 1)
      setFeedback('wrong')
    }
  }

  const solvedStep =
    !!step && ((step.kind === 'place' && feedback === 'correct') || (step.kind === 'quiz' && feedback === 'correct'))
  const canContinue = !step || step.kind === 'say' || step.kind === 'highlight' || solvedStep

  const stars = starsFor(wrong)

  /** Adım parametrelerinde `name` bir çeviri anahtarıdır; burada çözülür. */
  const resolveParams = (params?: Record<string, string | number>) => {
    if (!params) return params
    const out: Record<string, string | number> = { ...params }
    if (typeof params.name === 'string') out.name = String(t(params.name))
    return out
  }

  const body = () => {
    if (!step) return null
    switch (step.kind) {
      case 'say':
        return <Typewriter key={`s-${stepIndex}`} text={String(t(step.textKey, resolveParams(step.params) as never))} />
      case 'highlight':
        return (
          <>
            <Typewriter key={`h-${stepIndex}`} text={String(t(step.textKey, resolveParams(step.params) as never))} />
            <div className="lesson-legend">{t('lessons.highlighted')}</div>
          </>
        )
      case 'place':
        return <Typewriter key={`p-${stepIndex}`} text={String(t(step.textKey, resolveParams(step.params) as never))} />
      case 'quiz':
        return <Typewriter key={`q-${stepIndex}`} text={String(t(step.textKey, resolveParams(step.params) as never))} />
      default:
        return null
    }
  }

  return (
    <>
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="icon-btn" onClick={onClose} title={t('common.back')}>
            <ArrowLeft size={20} />
          </button>
          <div style={{ minWidth: 0 }}>
            <h1 className="page-title" style={{ fontSize: 17 }}>
              {t('lessons.lessonNo', { n: index + 1 })}
            </h1>
            <div className="lesson-subtitle">{t(`lessons.tech.${lesson.tech}.name`)}</div>
          </div>
        </div>
        <div className="lesson-steps" aria-label={t('lessons.stepOf', { n: stepIndex + 1, total: steps.length })}>
          {steps.map((_, i) => (
            <span key={i} className={i < stepIndex ? 'ls done' : i === stepIndex ? 'ls on' : 'ls'} />
          ))}
        </div>
      </header>

      <div className="page lesson-page">
        <div className="lesson-stage">
          <div className="lesson-fox">
            <FoxLogo size={72} equipped={TEACHER_OUTFIT} />
          </div>
          <SpeechBubble resetKey={stepIndex} tail="left">
            {body()}
          </SpeechBubble>
        </div>

        <div className="lesson-board">
          <BoardView
            board={board}
            selectedRow={selected?.[0] ?? -1}
            selectedCol={selected?.[1] ?? -1}
            errorRow={-1}
            errorCol={-1}
            hideError
            won={false}
            onCell={onCell}
            highlight={highlight}
          />
        </div>

        {step?.kind === 'place' && (
          <div className={`pad2 lesson-pad${lesson.size === 6 ? ' pad6' : ''}`}>
            {digits.map((v) => (
              <button key={v} className="num-btn" onClick={() => onDigit(v)}>
                {v}
              </button>
            ))}
            <div className="pad-spacer" style={{ display: lesson.size === 9 ? 'block' : 'none' }} />
          </div>
        )}

        {step?.kind === 'quiz' && (
          <div className="lesson-options" role="group">
            {step.options.map((v, i) => {
              const state = chosen === i ? (i === step.correct ? 'ok' : 'bad') : ''
              return (
                <button
                  key={`${v}-${i}`}
                  className={`lesson-opt ${state}`}
                  onClick={() => onQuiz(i)}
                  aria-pressed={chosen === i}
                >
                  {v}
                </button>
              )
            })}
          </div>
        )}

        <div className="lesson-feedback" aria-live="polite">
          {feedback === 'correct' && (
            <span className="lf ok">
              <Check size={15} /> {t('lessons.correct')}
            </span>
          )}
          {feedback === 'wrong' && (
            <span className="lf bad">
              <X size={15} /> {t('lessons.tryAgain')}
            </span>
          )}
          {feedback === 'focus' && <span className="lf">{t('lessons.focusCell')}</span>}
        </div>

        {finished ? (
          <div className="lesson-finish">
            <div className="lesson-stars">
              {[1, 2, 3].map((n) => (
                <Star key={n} size={26} className={n <= stars ? 'star filled' : 'star'} />
              ))}
            </div>
            <p>{t('lessons.finished', { name: t(`lessons.tech.${lesson.tech}.name`) })}</p>
            <button className="btn" onClick={() => onComplete(stars)}>
              {t('lessons.finish')}
            </button>
          </div>
        ) : (
          <button className="btn lesson-continue" disabled={!canContinue} onClick={next}>
            {stepIndex >= steps.length - 1 ? t('lessons.finish') : t('lessons.next')}
          </button>
        )}
      </div>
    </>
  )
}
