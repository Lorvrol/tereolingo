// What an answered exercise reports: the outcome for the session, and what the
// feedback panel shows (Exercise Spec, "Every feedback panel").

import type { Sentence } from '../content/types.ts'
import type { CheckResult, Range } from '../lib/checker.ts'
import type { Outcome } from './session.ts'

export interface ShownText {
  text: string
  lang: 'mi' | 'en'
  highlights?: Range[]
  /** How highlights look: macron vowels, or words that differ. */
  highlightKind?: 'macron' | 'diff'
}

export interface Feedback {
  right: boolean
  title: string
  /** The correct answer. */
  answer?: ShownText
  /** Correct, other form: "Also: <main answer>". */
  also?: ShownText
  /** The meaning, and a teaching note if there is one. */
  meaning?: ShownText
  note?: string | null
  /** Match pairs: the pairs to look at again. */
  pairs?: { maori: string; english: string }[]
  /** The item a "Report a problem" refers to. */
  reportId: string
  /** The answer's clip, when its audio is approved. */
  audio?: string
}

export interface Verdict {
  outcome: Outcome
  feedback: Feedback
}

const TITLES: Record<CheckResult['kind'], string> = {
  correct: 'Correct',
  'correct-other-form': 'Correct',
  'macron-error': 'Check the macrons',
  wrong: 'Not quite',
}

/** A verdict for an answer marked by the checker against a sentence's te reo. */
export function teReoVerdict(result: CheckResult, sentence: Sentence): Verdict {
  return {
    outcome: { right: result.isRight, result: result.kind },
    feedback: {
      right: result.isRight,
      title: TITLES[result.kind],
      answer: {
        text: result.expected,
        lang: 'mi',
        highlights: result.isRight ? [] : result.highlights,
        highlightKind: result.kind === 'macron-error' ? 'macron' : 'diff',
      },
      also: result.kind === 'correct-other-form' ? { text: result.main, lang: 'mi' } : undefined,
      meaning: { text: sentence.english, lang: 'en' },
      note: sentence.note,
      reportId: sentence.id,
      audio: playable(sentence),
    },
  }
}

/** A verdict for picking a sentence's English meaning. */
export function meaningVerdict(right: boolean, sentence: Sentence): Verdict {
  return {
    outcome: { right },
    feedback: {
      right,
      title: right ? 'Correct' : 'Not quite',
      answer: { text: sentence.english, lang: 'en' },
      meaning: { text: sentence.maori, lang: 'mi' },
      note: sentence.note,
      reportId: sentence.id,
      audio: playable(sentence),
    },
  }
}

/** An item's clip, if it may be played (Exercise Spec, Audio rule 5). */
export function playable(item: { audio: string; audio_ok: boolean }): string | undefined {
  return item.audio_ok ? item.audio : undefined
}
