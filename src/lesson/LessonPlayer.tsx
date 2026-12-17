// The lesson player: header with progress, the current exercise, Check, the feedback
// panel and Continue. Nothing advances on a timer.

import { useCallback, useMemo, useState } from 'react'
import { AudioButtons } from '../audio/AudioButtons.tsx'
import type { ContentFiles } from '../content/types.ts'
import type { Checker } from '../lib/checker.ts'
import { createLessonContext, rebuild, type Exercise, type LessonContext } from './exercises.ts'
import { buildPlan, type PlanStep } from './plans.ts'
import { seededRng } from './random.ts'
import {
  advance,
  current,
  isFinished,
  recordAnswer,
  startSession,
  summarise,
  type AfterAnswer,
  type SessionState,
} from './session.ts'
import type { Feedback, ShownText, Verdict } from './verdict.ts'
import { FillGapView, ListenPickView, MatchPairsView, WordTilesView } from './views.tsx'
import { isReported, reportProblem } from './reports.ts'

interface Props {
  content: ContentFiles
  check: Checker
  lessonId: string
  plan: PlanStep[]
  onExit: () => void
}

export function LessonPlayer({ content, check, lessonId, plan, onExit }: Props) {
  // Each run of the lesson gets its own seed, so options are shuffled afresh.
  const [seed, setSeed] = useState(() => Date.now())
  return (
    <LessonRun
      key={seed}
      seed={seed}
      content={content}
      check={check}
      lessonId={lessonId}
      plan={plan}
      onExit={onExit}
      onAgain={() => setSeed(Date.now())}
    />
  )
}

function LessonRun({ content, check, lessonId, plan, onExit, onAgain, seed }: Props & { onAgain: () => void; seed: number }) {
  const ctx = useMemo(
    () => createLessonContext(content, lessonId, { check, rng: seededRng(seed) }),
    [content, check, lessonId, seed],
  )
  const [session, setSession] = useState<SessionState>(() => startSession(buildPlan(ctx, plan)))
  const [evaluate, setEvaluate] = useState<(() => Verdict) | null>(null)
  const [answered, setAnswered] = useState<{ verdict: Verdict; after: AfterAnswer } | null>(null)

  const lesson = content.lessons.find((l) => l.id === lessonId)!
  const exercise = current(session)

  // Views hand over a function; wrap it so React stores the function itself.
  const onReady = useCallback((fn: (() => Verdict) | null) => setEvaluate(() => fn), [])

  function submit(verdict: Verdict) {
    const r = recordAnswer(session, verdict.outcome, (ex, missed) => rebuild(ctx, ex, missed))
    setSession(r.state)
    setAnswered({ verdict, after: r.after })
  }

  function next() {
    setSession(advance(session))
    setAnswered(null)
    setEvaluate(null)
  }

  if (isFinished(session) || !exercise) {
    return <LessonDone session={session} focus={`${lesson.id} · ${lesson.focus}`} onAgain={onAgain} onExit={onExit} />
  }

  const total = session.queue.length
  const done = session.index + (answered ? 1 : 0)

  return (
    <div className="lesson">
      <header className="lesson-header">
        <button type="button" className="icon-button" aria-label="Leave lesson" onClick={onExit}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div
          className="progress"
          role="progressbar"
          aria-label="Lesson progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
        >
          <div style={{ width: `${(done / total) * 100}%` }} />
        </div>
        <span className="progress-count">
          {Math.min(session.index + 1, total)} / {total}
        </span>
      </header>

      <main className="lesson-body">
        <ExerciseHeading exercise={exercise} ctx={ctx} lessonLine={`Lesson ${lesson.id} · ${lesson.focus}`} />
        <ExerciseView
          key={exercise.uid}
          exercise={exercise}
          ctx={ctx}
          locked={answered !== null}
          verdict={answered?.verdict ?? null}
          onReady={onReady}
          onComplete={submit}
        />
      </main>

      {answered ? (
        <FeedbackPanel feedback={answered.verdict.feedback} after={answered.after} onContinue={next} />
      ) : (
        exercise.kind !== 'match-pairs' && (
          <footer className="lesson-footer">
            <button type="button" className="primary wide" disabled={!evaluate} onClick={() => evaluate && submit(evaluate())}>
              Check
            </button>
          </footer>
        )
      )}
    </div>
  )
}

const EYEBROWS: Record<Exercise['kind'], string> = {
  'match-pairs': 'Match pairs',
  'listen-pick': 'Listen and pick',
  'fill-gap': 'Fill the gap',
  'word-tiles': 'Build the sentence',
}

function ExerciseHeading({ exercise, ctx, lessonLine }: { exercise: Exercise; ctx: LessonContext; lessonLine: string }) {
  let eyebrow = EYEBROWS[exercise.kind]
  let title: string
  switch (exercise.kind) {
    case 'match-pairs':
      title = 'Tap the matching pairs'
      break
    case 'listen-pick':
      if (exercise.mode === 'read') eyebrow = 'Read and pick'
      title = 'What does it mean?'
      break
    case 'fill-gap':
    case 'word-tiles':
      title = ctx.sentence(exercise.sentenceId).english
      break
  }
  return (
    <div className="exercise-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="lesson-line">{lessonLine}</p>
    </div>
  )
}

function ExerciseView(props: {
  exercise: Exercise
  ctx: LessonContext
  locked: boolean
  verdict: Verdict | null
  onReady: (fn: (() => Verdict) | null) => void
  onComplete: (verdict: Verdict) => void
}) {
  const { exercise, onComplete, ...rest } = props
  switch (exercise.kind) {
    case 'match-pairs':
      return <MatchPairsView exercise={exercise} onComplete={onComplete} />
    case 'listen-pick':
      return <ListenPickView exercise={exercise} {...rest} />
    case 'fill-gap':
      return <FillGapView exercise={exercise} {...rest} />
    case 'word-tiles':
      return <WordTilesView exercise={exercise} {...rest} />
  }
}

// ---------------------------------------------------------------------------
// Feedback panel

const AFTER_NOTES: Record<AfterAnswer, string | null> = {
  done: null,
  'comes-back': 'This one comes back later in the lesson.',
  'early-review': 'This one goes to early review.',
}

function FeedbackPanel({ feedback, after, onContinue }: { feedback: Feedback; after: AfterAnswer; onContinue: () => void }) {
  const [reported, setReported] = useState(() => isReported(feedback.reportId))
  const tone = feedback.right ? 'right' : 'wrong'
  return (
    <section className={`feedback-panel ${tone}`} aria-live="polite">
      <div className="feedback-head">
        <span className="feedback-icon" aria-hidden="true">
          {feedback.right ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          )}
        </span>
        <h2>{feedback.title}</h2>
      </div>

      {feedback.answer && (
        <div>
          {!feedback.right && <p className="feedback-label">Correct answer</p>}
          <p className="feedback-answer">
            <Shown shown={feedback.answer} />
          </p>
        </div>
      )}
      {feedback.also && (
        <p className="feedback-meaning">
          Also: <Shown shown={feedback.also} />
        </p>
      )}
      {feedback.pairs && feedback.pairs.length > 0 && (
        <ul className="feedback-pairs">
          {feedback.pairs.map((p) => (
            <li key={p.maori}>
              <span lang="mi">{p.maori}</span> = {p.english}
            </li>
          ))}
        </ul>
      )}
      {(feedback.meaning || feedback.note) && (
        <p className="feedback-meaning">
          {feedback.meaning && <Shown shown={feedback.meaning} />}
          {feedback.meaning && feedback.note && ' · '}
          {feedback.note}
        </p>
      )}

      <div className="feedback-actions">
        {/* A right answer plays its audio (Exercise Spec, Result categories). */}
        {feedback.audio && <AudioButtons path={feedback.audio} autoPlay={feedback.right} />}
        <button
          type="button"
          className="link-button"
          disabled={reported}
          onClick={() => {
            reportProblem(feedback.reportId)
            setReported(true)
          }}
        >
          {reported ? 'Reported' : 'Report a problem'}
        </button>
      </div>
      {AFTER_NOTES[after] && <p className="feedback-after">{AFTER_NOTES[after]}</p>}
      <button type="button" className={`primary wide ${tone}`} onClick={onContinue} autoFocus>
        Continue
      </button>
    </section>
  )
}

function Shown({ shown }: { shown: ShownText }) {
  const { text, highlights = [], highlightKind = 'diff' } = shown
  const parts: React.ReactNode[] = []
  let at = 0
  highlights.forEach((h, i) => {
    parts.push(text.slice(at, h.start))
    parts.push(
      <mark key={i} className={highlightKind}>
        {text.slice(h.start, h.end)}
      </mark>,
    )
    at = h.end
  })
  parts.push(text.slice(at))
  return <span lang={shown.lang}>{parts}</span>
}

// ---------------------------------------------------------------------------
// End of lesson (the full summary comes in milestone 4)

function LessonDone({ session, focus, onAgain, onExit }: { session: SessionState; focus: string; onAgain: () => void; onExit: () => void }) {
  const s = summarise(session)
  return (
    <div className="lesson done">
      <main className="lesson-body centred">
        <h1>Lesson complete</h1>
        <p className="lesson-line">{focus}</p>
        <dl className="stats two">
          <div>
            <dt>exercises</dt>
            <dd>{s.exercises}</dd>
          </div>
          <div>
            <dt>right first time</dt>
            <dd>{s.rightFirstTime}</dd>
          </div>
        </dl>
        {s.macronErrors > 0 && (
          <p className="muted">
            {s.macronErrors} macron {s.macronErrors === 1 ? 'slip' : 'slips'}: worth a second look.
          </p>
        )}
      </main>
      <footer className="lesson-footer stacked">
        <button type="button" className="primary wide" onClick={onExit}>
          Continue
        </button>
        <button type="button" className="secondary wide" onClick={onAgain}>
          Practise again
        </button>
      </footer>
    </div>
  )
}
