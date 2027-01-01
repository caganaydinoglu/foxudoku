import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, GraduationCap, Lock, Star } from 'lucide-react'
import { FoxLogo } from '../components/FoxLogo'
import { LESSONS } from '../domain/lessons/positions'
import { completeLesson, completedCount, loadProgress, starTotals } from '../store/lessons'
import { useBackHandler } from '../components/a11y'
import type { LessonProgress } from '../domain/lessons/types'
import { LessonPlayer } from './LessonPlayer'

const TEACHER_OUTFIT = {
  hat: 'hatMortarboard',
  glasses: 'glassesRound',
  scarf: 'scarfBowtie',
} as const

/**
 * Eğitmen yolu: 8 bölüm, 50 ders. chess.com'un "Learn Path" modeli gibi
 * sıralı açılır ama tamamlanmış dersler tekrar oynanabilir.
 */
export function LessonsScreen({
  progress,
  onProgress,
  onNav,
  signedIn,
}: {
  progress: LessonProgress
  onProgress: (p: LessonProgress) => void
  onNav: (n: 'game') => void
  signedIn: boolean
}) {
  const { t } = useTranslation()
  const [playing, setPlaying] = useState<number | null>(null)
  // Android geri tuşu: ders oynatıcıdayken önce ders listesine döner.
  useBackHandler(() => {
    if (playing !== null) setPlaying(null)
    else onNav('game')
  }, true)
  const [notice, setNotice] = useState<string | null>(null)

  const chapters = useMemo(() => {
    const map = new Map<number, { lesson: (typeof LESSONS)[number]; index: number }[]>()
    LESSONS.forEach((lesson, index) => {
      const list = map.get(lesson.chapter) ?? []
      list.push({ lesson, index })
      map.set(lesson.chapter, list)
    })
    return [...map.entries()].sort((a, b) => a[0] - b[0])
  }, [])

  // Aynı teknik birden fazla derste geçebilir (uygulama/pekiştirme).
  // Karo başlığında bunu ayırt etmek için teknik içindeki sıra numarası verilir.
  const variants = useMemo(() => {
    const seen = new Map<string, number>()
    const out = new Map<string, number>()
    for (const l of LESSONS) {
      const n = (seen.get(l.tech) ?? 0) + 1
      seen.set(l.tech, n)
      out.set(l.id, n)
    }
    return out
  }, [])

  const done = completedCount(progress)
  const stars = starTotals(progress)

  if (playing !== null) {
    const lesson = LESSONS[playing]!
    return (
      <LessonPlayer
        key={lesson.id}
        lesson={lesson}
        index={playing}
        total={LESSONS.length}
        onClose={() => setPlaying(null)}
        onComplete={(stars) => {
          // Bölüm bitişini kayıttan ÖNCE ölç: completeLesson yazdıktan sonra
          // okunursa "önce de bitmiş miydi" her zaman evet çıkar ve kutlama hiç görünmez.
          const chapterItems = LESSONS.filter((l) => l.chapter === lesson.chapter)
          const wasChapterDone = chapterItems.every((l) => loadProgress().results[l.id]?.done)
          // Yıldızlar yalnızca yükselirse yazılır; tekrar oynamak eskiyi bozmaz.
          const next = completeLesson(lesson.id, stars)
          onProgress(next)
          const chapterDone = chapterItems.every((l) => next.results[l.id]?.done)
          const hasNext = playing + 1 < LESSONS.length
          if (chapterDone && !wasChapterDone) {
            setNotice(t('lessons.chapterDone', { name: t(`lessons.chapter.${lesson.chapter}`) }))
            window.setTimeout(() => setNotice(null), 4200)
            setPlaying(null)
          } else if (hasNext) {
            // Sıradaki ders açıldıysa doğrudan ona geç (akış kesilmesin).
            setPlaying(playing + 1)
          } else {
            setPlaying(null)
            setNotice(t('lessons.doneNotice'))
            window.setTimeout(() => setNotice(null), 3200)
          }
        }}
      />
    )
  }

  return (
    <>
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="icon-btn" onClick={() => onNav('game')} title={t('common.back')}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="page-title">{t('lessons.title')}</h1>
        </div>
        <div className="coach-score">
          <Star size={14} /> {stars.earned}
          <span className="coach-total">/{stars.total}</span>
        </div>
      </header>

      <div className="page lessons-page">
        <div className="coach-hero">
          <div className="coach-glow" aria-hidden />
          <FoxLogo size={92} equipped={TEACHER_OUTFIT} />
          <div className="coach-hero-text">
            <div className="coach-name">{t('lessons.coachName')}</div>
            <div className="coach-line">{t('lessons.coachIntro')}</div>
            {done < LESSONS.length && (() => {
              // Sıradaki ders: kilitli olmayan ilk tamamlanmamış ders (yoksa son açılan).
              const nextIdx = LESSONS.findIndex((l, i) => !progress.results[l.id]?.done && i <= progress.unlocked)
              const idx = nextIdx >= 0 ? nextIdx : Math.min(progress.unlocked, LESSONS.length - 1)
              return (
                <button className="btn coach-continue" onClick={() => setPlaying(idx)}>
                  <GraduationCap size={17} /> {t('lessons.continue', { n: idx + 1 })}
                </button>
              )
            })()}
          </div>
        </div>

        <div className="coach-progress">
          <div className="coach-bar">
            <span style={{ width: `${Math.round((done / LESSONS.length) * 100)}%` }} />
          </div>
          <div className="coach-meta">
            {t('lessons.completedOf', { done, total: LESSONS.length })}
            {!signedIn && <span className="coach-sync">{t('lessons.loginHint')}</span>}
          </div>
        </div>

        {notice && <div className="sync-msg">{notice}</div>}

        {chapters.map(([chapterId, items]) => {
          const chapterDone = items.filter((x) => progress.results[x.lesson.id]?.done).length
          return (
            <section key={chapterId} className={`chapter ch-${chapterId}`}>
              <div className="chapter-head">
                <span className="chapter-badge">
                  {chapterDone === items.length ? <GraduationCap size={15} /> : chapterId}
                </span>
                <span className="chapter-name">{t(`lessons.chapter.${chapterId}`)}</span>
                <span className="chapter-count">
                  {chapterDone}/{items.length}
                </span>
              </div>
              <div className="lesson-grid">
                {items.map(({ lesson, index }) => {
                  const result = progress.results[lesson.id]
                  const isDone = !!result?.done
                  const locked = index > progress.unlocked && !isDone
                  return (
                    <button
                      key={lesson.id}
                      className={`lesson-tile${isDone ? ' done' : ''}${locked ? ' locked' : ''}${index === progress.unlocked && !isDone ? ' current' : ''}`}
                      disabled={locked}
                      onClick={() => {
                        if (locked) {
                          setNotice(t('lessons.lockedNotice'))
                          window.setTimeout(() => setNotice(null), 2600)
                          return
                        }
                        setPlaying(index)
                      }}
                      title={
                        locked
                          ? t('lessons.locked')
                          : (variants.get(lesson.id) ?? 1) > 1
                            ? `${t(`lessons.tech.${lesson.tech}.name`)} — ${t('lessons.repeat', { n: variants.get(lesson.id) })}`
                            : t(`lessons.tech.${lesson.tech}.name`)
                      }
                    >
                      <span className="lt-num">{index + 1}</span>
                      <span className="lt-name">{t(`lessons.tech.${lesson.tech}.name`)}</span>
                      {(variants.get(lesson.id) ?? 1) > 1 && (
                        <span className="lt-sub">{t('lessons.repeat', { n: variants.get(lesson.id) })}</span>
                      )}
                      {locked ? (
                        <Lock size={13} className="lt-lock" />
                      ) : (
                        <span className="lt-stars">
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              size={10}
                              className={isDone && n <= (result?.stars ?? 0) ? 'star filled' : 'star'}
                            />
                          ))}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}
