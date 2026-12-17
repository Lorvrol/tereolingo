// The four exercise screens for milestone 2. Each one reports an answer through
// `onReady` (Check button) or, for Match pairs, `onComplete`.

import { useEffect, useRef, useState } from 'react'
import { ListenPanel } from '../audio/AudioButtons.tsx'
import { playClip } from '../audio/player.ts'
import type {
  FillGapExercise,
  LessonContext,
  ListenPickExercise,
  MatchPairsExercise,
  WordTilesExercise,
} from './exercises.ts'
import { joinTiles } from './exercises.ts'
import { meaningVerdict, teReoVerdict, type Verdict } from './verdict.ts'

export interface ViewProps<E> {
  exercise: E
  ctx: LessonContext
  /** After Check: answers can no longer change. */
  locked: boolean
  verdict: Verdict | null
  /** Give the parent a way to mark the answer, or null while there's nothing to check. */
  onReady: (evaluate: (() => Verdict) | null) => void
}

// ---------------------------------------------------------------------------
// Listen and pick (read and pick until audio is approved)

export function ListenPickView({ exercise, ctx, locked, verdict, onReady }: ViewProps<ListenPickExercise>) {
  const [chosen, setChosen] = useState<number | null>(null)
  const sentence = ctx.sentence(exercise.sentenceId)

  useEffect(() => {
    onReady(chosen === null ? null : () => meaningVerdict(exercise.options[chosen].sentenceId === sentence.id, sentence))
  }, [chosen, exercise, sentence, onReady])

  return (
    <>
      {exercise.mode === 'read' ? (
        <p className="read-text" lang="mi">
          {sentence.maori}
        </p>
      ) : (
        <>
          <ListenPanel path={sentence.audio} />
          <p className="hint left">No te reo is shown: listen only.</p>
        </>
      )}
      <div className="options" role="radiogroup" aria-label="Meanings">
        {exercise.options.map((option, i) => {
          const state = optionState(locked, verdict, chosen === i, option.sentenceId === sentence.id)
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={chosen === i}
              className={`option ${state}`}
              disabled={locked}
              onClick={() => setChosen(i)}
            >
              {option.text}
            </button>
          )
        })}
      </div>
    </>
  )
}

/** How a choice looks: chosen before Check; right or wrong after. */
function optionState(locked: boolean, verdict: Verdict | null, chosen: boolean, correct: boolean): string {
  if (!locked || !verdict) return chosen ? 'chosen' : ''
  if (chosen) return verdict.feedback.right ? 'right' : 'wrong'
  return correct && !verdict.feedback.right ? 'answer' : ''
}

// ---------------------------------------------------------------------------
// Fill the gap

export function FillGapView({ exercise, ctx, locked, verdict, onReady }: ViewProps<FillGapExercise>) {
  const [chosen, setChosen] = useState<number | null>(null)
  const sentence = ctx.sentence(exercise.sentenceId)

  useEffect(() => {
    onReady(
      chosen === null
        ? null
        : () => {
            const answer = exercise.before + exercise.options[chosen] + exercise.after
            const target = { main: sentence.maori, alternatives: sentence.alternatives, lang: 'mi' as const }
            return teReoVerdict(ctx.check(answer, target), sentence)
          },
    )
  }, [chosen, exercise, sentence, ctx, onReady])

  const filled = chosen === null ? null : exercise.options[chosen]
  return (
    <>
      <p className="gap-sentence" lang="mi">
        {exercise.before}
        <span className={`gap ${filled ? 'filled' : ''} ${locked && verdict && !verdict.feedback.right ? 'wrong' : ''}`}>
          {filled ?? '\u00a0'}
        </span>
        {exercise.after}
      </p>
      <div className="options inline" role="radiogroup" aria-label="Choose the missing word">
        {exercise.options.map((option, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={chosen === i}
            className={`option tile-like ${optionState(locked, verdict, chosen === i, option === exercise.answer)}`}
            disabled={locked}
            lang="mi"
            onClick={() => setChosen(i)}
          >
            {option}
          </button>
        ))}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Word tiles

export function WordTilesView({ exercise, ctx, locked, verdict, onReady }: ViewProps<WordTilesExercise>) {
  const [placed, setPlaced] = useState<string[]>([])
  const sentence = ctx.sentence(exercise.sentenceId)
  const textOf = (id: string) => tileText(exercise, id)

  useEffect(() => {
    onReady(
      placed.length === 0
        ? null
        : () => {
            const answer = joinTiles(placed.map((id) => tileText(exercise, id)))
            const target = { main: sentence.maori, alternatives: sentence.alternatives, lang: 'mi' as const }
            return teReoVerdict(ctx.check(answer, target), sentence)
          },
    )
  }, [placed, exercise, sentence, ctx, onReady])

  const wrongAt = (i: number) =>
    locked && verdict && !verdict.feedback.right && textOf(placed[i]).toLowerCase() !== exercise.answerTiles[i]?.toLowerCase()

  return (
    <>
      <div className="answer-line" aria-label="Your sentence" lang="mi">
        {placed.map((id, i) => (
          <button
            key={id}
            type="button"
            className={`tile ${wrongAt(i) ? 'wrong' : ''}`}
            disabled={locked}
            onClick={() => setPlaced(placed.filter((p) => p !== id))}
          >
            {i === 0 ? capitalise(textOf(id)) : textOf(id)}
          </button>
        ))}
      </div>
      <div className="tile-bank" aria-label="Tiles" lang="mi">
        {exercise.tiles.map((tile) =>
          placed.includes(tile.id) ? (
            <span key={tile.id} className="tile-slot" aria-hidden="true">
              {tile.text}
            </span>
          ) : (
            <button
              key={tile.id}
              type="button"
              className="tile"
              disabled={locked}
              onClick={() => setPlaced([...placed, tile.id])}
            >
              {tile.text}
            </button>
          ),
        )}
      </div>
      <p className="hint">Tap a tile to place it; tap a placed tile to send it back.</p>
    </>
  )
}

function tileText(exercise: WordTilesExercise, id: string): string {
  return exercise.tiles.find((t) => t.id === id)!.text
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// ---------------------------------------------------------------------------
// Match pairs

export interface MatchPairsProps {
  exercise: MatchPairsExercise
  onComplete: (verdict: Verdict) => void
}

type Side = 'left' | 'right'

export function MatchPairsView({ exercise, onComplete }: MatchPairsProps) {
  const [selected, setSelected] = useState<{ side: Side; id: string } | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  const [missed, setMissed] = useState<string[]>([])
  const [flash, setFlash] = useState<{ left: string; right: string } | null>(null)
  const done = useRef(false)

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 600)
    return () => clearTimeout(t)
  }, [flash])

  function tap(side: Side, id: string) {
    if (matched.includes(id) || flash) return
    const audio = side === 'left' ? exercise.pairs.find((p) => p.id === id)?.audio : null
    if (audio) void playClip(audio)
    if (!selected || selected.side === side) {
      setSelected(selected?.side === side && selected.id === id ? null : { side, id })
      return
    }
    const left = side === 'left' ? id : selected.id
    const right = side === 'right' ? id : selected.id
    setSelected(null)
    if (left === right) {
      const nowMatched = [...matched, left]
      setMatched(nowMatched)
      if (nowMatched.length === exercise.pairs.length && !done.current) {
        done.current = true
        onComplete(pairsVerdict(exercise, missed))
      }
    } else {
      // The te reo card's kupu was matched wrongly.
      if (!missed.includes(left)) setMissed([...missed, left])
      setFlash({ left, right })
    }
  }

  const stateOf = (side: Side, id: string) => {
    if (matched.includes(id)) return 'matched'
    if (flash && flash[side] === id) return 'wrong'
    if (selected?.side === side && selected.id === id) return 'chosen'
    return ''
  }
  const english = (id: string) => exercise.pairs.find((p) => p.id === id)!.english

  return (
    <div className="pairs">
      <div className="pair-column" lang="mi">
        {exercise.pairs.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`option pair ${stateOf('left', p.id)}`}
            aria-pressed={selected?.side === 'left' && selected.id === p.id}
            disabled={matched.includes(p.id)}
            onClick={() => tap('left', p.id)}
          >
            {p.maori}
          </button>
        ))}
      </div>
      <div className="pair-column" lang="en">
        {exercise.rightOrder.map((id) => (
          <button
            key={id}
            type="button"
            className={`option pair ${stateOf('right', id)}`}
            aria-pressed={selected?.side === 'right' && selected.id === id}
            disabled={matched.includes(id)}
            onClick={() => tap('right', id)}
          >
            {english(id)}
          </button>
        ))}
      </div>
    </div>
  )
}

function pairsVerdict(exercise: MatchPairsExercise, missed: string[]): Verdict {
  const right = missed.length === 0
  return {
    outcome: { right, missed },
    feedback: {
      right,
      title: right ? 'All matched' : 'Matched, with a slip',
      pairs: exercise.pairs.filter((p) => missed.includes(p.id)).map(({ maori, english }) => ({ maori, english })),
      reportId: missed[0] ?? exercise.pairs[0].id,
    },
  }
}
