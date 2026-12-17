// Audio check: listen to every generated clip before it is used (Exercise Spec, Audio
// rule 5). Clips play here whether or not they're approved; the lessons only play
// clips marked Audio OK in the content sheet.

import { useState } from 'react'
import type { ContentFiles, MinimalPair } from '../content/types.ts'
import { AudioButtons } from './AudioButtons.tsx'
import { audioCounts, type Clip } from './clips.ts'

export function AudioCheck({ content, onBack }: { content: ContentFiles; onBack: () => void }) {
  const [onlyWaiting, setOnlyWaiting] = useState(true)
  const { present, approved } = audioCounts(content)
  const show = (approvedClip: boolean) => !onlyWaiting || !approvedClip

  const pairs = content.minimal_pairs.filter((p) => (p.short.has_audio || p.long.has_audio) && show(p.audio_ok))
  const sentences = content.sentences.filter((s) => s.has_audio && show(s.audio_ok))
  const kupu = content.kupu.filter((k) => k.has_audio && show(k.audio_ok))

  return (
    <main className="page">
      <header className="masthead">
        <button type="button" className="back-link" onClick={onBack}>
          ← Home
        </button>
        <h1>Audio check</h1>
        <p className="muted">
          {present === 0
            ? 'No clips yet.'
            : `${present} ${present === 1 ? 'clip' : 'clips'}, ${approved} approved, ${present - approved} waiting for a listen.`}
        </p>
      </header>

      <section className="card stack">
        <p>
          Listen to each clip at both speeds. If it sounds right, set <strong>Audio OK</strong> to TRUE on its row in the
          content sheet. If a word is said wrongly, add a <strong>Say as</strong> column to that tab and write a respelling
          for the voice; the learner never sees it. Then download the sheet and run <code>npm run import-content</code>.
        </p>
        <p className="muted">
          A minimal pair has one Audio OK for both words, so check that the long vowel really sounds long.
        </p>
        {present > 0 && (
          <label className="check-row">
            <input type="checkbox" checked={onlyWaiting} onChange={(e) => setOnlyWaiting(e.target.checked)} />
            Only clips waiting for a listen
          </label>
        )}
      </section>

      {present === 0 && (
        <section className="card stack">
          <h2>Make the clips</h2>
          <p>
            Audio is made on your PC, where your ElevenLabs key is kept. In the project folder, after the one-time setup
            in <code>tools/AUDIO_SETUP.md</code>:
          </p>
          <pre className="command">
            python3 tools/generate_audio_elevenlabs.py tools/items.csv public/audio --only mp-
          </pre>
          <p>
            That makes the minimal pairs first (about 60 credits). Then run <code>npm run import-content</code> and come
            back here to listen.
          </p>
        </section>
      )}

      {pairs.length > 0 && (
        <section className="card" aria-labelledby="pairs-heading">
          <h2 id="pairs-heading">Minimal pairs</h2>
          <ul className="clip-list">
            {pairs.map((p) => (
              <PairRow key={p.id} pair={p} />
            ))}
          </ul>
        </section>
      )}
      {sentences.length > 0 && <ClipSection title="Sentences" clips={sentences.map(asClip)} />}
      {kupu.length > 0 && <ClipSection title="Kupu" clips={kupu.map(asClip)} />}
      {present > 0 && pairs.length + sentences.length + kupu.length === 0 && (
        <p className="muted">Every clip has been approved.</p>
      )}
    </main>
  )
}

function asClip(item: { id: string; maori: string; english: string; audio: string; audio_ok: boolean }): Clip {
  return { id: item.id, maori: item.maori, english: item.english, audio: item.audio, approved: item.audio_ok }
}

function ClipSection({ title, clips }: { title: string; clips: Clip[] }) {
  return (
    <section className="card" aria-label={title}>
      <h2>{title}</h2>
      <ul className="clip-list">
        {clips.map((c) => (
          <li key={c.id} className="clip-row">
            <ClipText clip={c} />
            <AudioButtons path={c.audio} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function ClipText({ clip }: { clip: Clip }) {
  return (
    <div className="clip-text">
      <span className="clip-maori" lang="mi">
        {clip.maori}
      </span>
      <span className="muted">{clip.english}</span>
      <span className={`chip ${clip.approved ? 'ok' : ''}`}>
        {clip.id} · {clip.approved ? 'Approved' : 'Not checked'}
      </span>
    </div>
  )
}

function PairRow({ pair }: { pair: MinimalPair }) {
  return (
    <li className="clip-row pair-row">
      {[pair.short, pair.long].map((w) => (
        <div key={w.id} className="pair-half">
          <ClipText clip={{ id: w.id, maori: w.maori, english: w.english, audio: w.audio, approved: pair.audio_ok }} />
          {w.has_audio ? <AudioButtons path={w.audio} /> : <span className="muted">No clip yet</span>}
        </div>
      ))}
    </li>
  )
}
