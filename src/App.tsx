// Home for milestone 3: start the hard-wired lesson 1.3.1, check the audio, see the
// imported content and try the answer checker. The home path replaces this in milestone 5.

import { useEffect, useMemo, useRef, useState } from 'react'
import { AudioCheck } from './audio/AudioCheck.tsx'
import { audioCounts } from './audio/clips.ts'
import { loadContent } from './content/load.ts'
import { LIVE_STATUSES, type ContentFiles, type Sentence } from './content/types.ts'
import { createChecker, type Checker, type CheckResult, type Lang } from './lib/checker.ts'
import { LessonPlayer } from './lesson/LessonPlayer.tsx'
import { LESSON_1_3_1 } from './lesson/plans.ts'

const MACRON_KEYS = ['ā', 'ē', 'ī', 'ō', 'ū']
const TRY_LESSON = '1.3.1'

export default function App() {
  const [content, setContent] = useState<ContentFiles | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [view, setView] = useState<'home' | 'lesson' | 'audio'>('home')

  useEffect(() => {
    loadContent().then(setContent, (e: unknown) => setLoadError(String(e)))
  }, [])

  const check = useMemo(
    () =>
      content &&
      createChecker({
        equivalences: content.lists.equivalences,
        doubleVowelWords: content.lists.double_vowel_words,
      }),
    [content],
  )

  const home = () => setView('home')
  if (content && check && view === 'lesson') {
    return <LessonPlayer content={content} check={check} lessonId={TRY_LESSON} plan={LESSON_1_3_1} onExit={home} />
  }
  if (content && view === 'audio') return <AudioCheck content={content} onBack={home} />

  return (
    <main className="page">
      <header className="masthead">
        <p className="eyebrow">Milestone 3</p>
        <h1>Te Reo Lingo</h1>
        <p className="muted">The lesson player with lesson {TRY_LESSON}, and audio once clips are made and approved.</p>
      </header>
      {loadError && <p className="error-text">{loadError}</p>}
      {!content && !loadError && <p className="muted">Loading content…</p>}
      {content && check && (
        <>
          <TryLesson content={content} onStart={() => setView('lesson')} />
          <AudioCard content={content} onOpen={() => setView('audio')} />
          <ContentSummary content={content} />
          <CheckerTryout content={content} check={check} />
        </>
      )}
    </main>
  )
}

function AudioCard({ content, onOpen }: { content: ContentFiles; onOpen: () => void }) {
  const { present, approved } = audioCounts(content)
  const waiting = present - approved
  return (
    <section className="card lesson-card" aria-labelledby="audio-heading">
      <p className="eyebrow">Audio</p>
      <h2 id="audio-heading">Audio check</h2>
      <p className="muted">
        {present === 0
          ? 'No clips yet. Lessons use read and pick until clips are made and approved.'
          : `${approved} of ${present} clips approved${waiting ? `; ${waiting} waiting for a listen` : ''}.`}
      </p>
      <button type="button" className="secondary" onClick={onOpen}>
        {present === 0 ? 'How to make clips' : 'Listen and check'}
      </button>
    </section>
  )
}

function TryLesson({ content, onStart }: { content: ContentFiles; onStart: () => void }) {
  const lesson = content.lessons.find((l) => l.id === TRY_LESSON)
  const unit = content.units.find((u) => u.id === lesson?.unit)
  if (!lesson) return <p className="error-text">Lesson {TRY_LESSON} isn't in the content.</p>
  return (
    <section className="card lesson-card" aria-labelledby="try-heading">
      <p className="eyebrow">
        Unit {unit?.id} · {unit?.title_en}
      </p>
      <h2 id="try-heading">
        {lesson.id} {lesson.focus}
      </h2>
      <button type="button" className="primary" onClick={onStart}>
        Start lesson
      </button>
    </section>
  )
}

function ContentSummary({ content }: { content: ContentFiles }) {
  const stats = [
    ['Units', content.units.length],
    ['Lessons', content.lessons.length],
    ['Sentences', content.sentences.length],
    ['Kupu', content.kupu.length],
    ['Minimal pairs', content.minimal_pairs.length],
    ['Exchanges', content.exchanges.length],
  ] as const
  return (
    <section className="card" aria-labelledby="content-heading">
      <h2 id="content-heading">Content</h2>
      <dl className="stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function CheckerTryout({ content, check }: { content: ContentFiles; check: Checker }) {
  const live = content.sentences.filter((s) => LIVE_STATUSES.includes(s.status))
  const [sentenceId, setSentenceId] = useState(live[0]?.id ?? '')
  const [lang, setLang] = useState<Lang>('mi')
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<CheckResult | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const sentence = live.find((s) => s.id === sentenceId)

  function reset() {
    setAnswer('')
    setResult(null)
  }

  function insert(letter: string) {
    const el = input.current
    const start = el?.selectionStart ?? answer.length
    const end = el?.selectionEnd ?? answer.length
    setAnswer(answer.slice(0, start) + letter + answer.slice(end))
    setResult(null)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + letter.length, start + letter.length)
    })
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!sentence) return
    setResult(
      check(
        answer,
        lang === 'mi'
          ? { main: sentence.maori, alternatives: sentence.alternatives, lang }
          : { main: sentence.english, alternatives: sentence.english_alternatives, lang },
      ),
    )
  }

  return (
    <section className="card" aria-labelledby="checker-heading">
      <h2 id="checker-heading">Try the answer checker</h2>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Sentence</span>
          <select
            value={sentenceId}
            onChange={(e) => {
              setSentenceId(e.target.value)
              reset()
            }}
          >
            {content.units.map((unit) => (
              <optgroup key={unit.id} label={`${unit.id} ${unit.title_en}`}>
                {live
                  .filter((s) => s.unit === unit.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.english}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>

        <fieldset className="segmented">
          <legend>Type the answer in</legend>
          {(
            [
              ['mi', 'Te reo'],
              ['en', 'English'],
            ] as const
          ).map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="lang"
                value={value}
                checked={lang === value}
                onChange={() => {
                  setLang(value)
                  reset()
                }}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>

        {sentence && <Prompt sentence={sentence} lang={lang} />}

        <label className="field">
          <span>Your answer</span>
          <input
            ref={input}
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value)
              setResult(null)
            }}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            lang={lang === 'mi' ? 'mi' : 'en'}
          />
        </label>
        {lang === 'mi' && (
          <div className="macron-row" aria-label="Macron letters">
            {MACRON_KEYS.map((letter) => (
              <button key={letter} type="button" className="key" onClick={() => insert(letter)}>
                {letter}
              </button>
            ))}
          </div>
        )}
        <button type="submit" className="primary" disabled={!sentence}>
          Check
        </button>
      </form>
      {result && sentence && <Feedback result={result} sentence={sentence} lang={lang} />}
    </section>
  )
}

function Prompt({ sentence, lang }: { sentence: Sentence; lang: Lang }) {
  return (
    <div className="prompt">
      <p className="eyebrow">{lang === 'mi' ? 'Say it in te reo' : 'What does this mean?'}</p>
      <p className="prompt-text" lang={lang === 'mi' ? 'en' : 'mi'}>
        {lang === 'mi' ? sentence.english : sentence.maori}
      </p>
    </div>
  )
}

const TITLES: Record<CheckResult['kind'], string> = {
  correct: 'Correct',
  'correct-other-form': 'Correct',
  'macron-error': 'Check the macrons',
  wrong: 'Not quite',
}

function Feedback({ result, sentence, lang }: { result: CheckResult; sentence: Sentence; lang: Lang }) {
  const tone = result.isRight ? 'right' : 'wrong'
  const meaning = lang === 'mi' ? sentence.english : sentence.maori
  return (
    <div className={`feedback ${tone}`} role="status">
      <p className="feedback-title">{TITLES[result.kind]}</p>
      {result.kind === 'correct-other-form' && (
        <p className="feedback-note">
          Also: <span lang={lang}>{result.main}</span>
        </p>
      )}
      {result.typo && <p className="feedback-note">Accepted with one typo.</p>}
      {!result.isRight && (
        <>
          <p className="feedback-label">Correct answer</p>
          <p className="feedback-answer" lang={lang}>
            <Highlighted text={result.expected} ranges={result.highlights} kind={result.kind} />
          </p>
        </>
      )}
      <p className="feedback-meaning" lang={lang === 'mi' ? 'en' : 'mi'}>
        {meaning}
        {sentence.note && <> · {sentence.note}</>}
      </p>
      <p className="feedback-debug">Result: {result.kind}</p>
    </div>
  )
}

function Highlighted({ text, ranges, kind }: { text: string; ranges: CheckResult['highlights']; kind: CheckResult['kind'] }) {
  const parts: React.ReactNode[] = []
  let at = 0
  ranges.forEach((r, i) => {
    parts.push(text.slice(at, r.start))
    parts.push(
      <mark key={i} className={kind === 'macron-error' ? 'macron' : 'diff'}>
        {text.slice(r.start, r.end)}
      </mark>,
    )
    at = r.end
  })
  parts.push(text.slice(at))
  return <>{parts}</>
}
