// Milestone 1: a page to check the imported content and try the answer checker.
// The lesson player replaces this in milestone 2.

import { useEffect, useMemo, useRef, useState } from 'react'
import { loadContent } from './content/load.ts'
import { LIVE_STATUSES, type ContentFiles, type Sentence } from './content/types.ts'
import { createChecker, type CheckResult, type Lang } from './lib/checker.ts'

const MACRON_KEYS = ['ā', 'ē', 'ī', 'ō', 'ū']

export default function App() {
  const [content, setContent] = useState<ContentFiles | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    loadContent().then(setContent, (e: unknown) => setLoadError(String(e)))
  }, [])

  return (
    <main className="page">
      <header className="masthead">
        <p className="eyebrow">Milestone 1</p>
        <h1>Te Reo Lingo</h1>
        <p className="muted">Content import and the answer checker. Lessons arrive in milestone 2.</p>
      </header>
      {loadError && <p className="error-text">{loadError}</p>}
      {!content && !loadError && <p className="muted">Loading content…</p>}
      {content && (
        <>
          <ContentSummary content={content} />
          <CheckerTryout content={content} />
        </>
      )}
    </main>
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

function CheckerTryout({ content }: { content: ContentFiles }) {
  const check = useMemo(
    () =>
      createChecker({
        equivalences: content.lists.equivalences,
        doubleVowelWords: content.lists.double_vowel_words,
      }),
    [content],
  )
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
