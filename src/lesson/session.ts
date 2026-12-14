// A lesson session: the queue of exercises and the mistake re-queue (Exercise Spec, Mistakes).
//
// - A wrong exercise comes back later in the same lesson, at least three exercises on.
// - It comes back at most twice. After a third miss it is flagged for early review instead.
// - The lesson ends when the queue is used up: every exercise answered right once,
//   or missed three times.

import type { ResultKind } from '../lib/checker.ts'
import type { Exercise } from './exercises.ts'

export const REQUEUE_GAP = 3
export const MAX_MISSES = 3

export interface Attempt {
  uid: string
  key: string
  kind: Exercise['kind']
  targets: string[]
  right: boolean
  /** The checker's verdict, for typed or built answers. */
  result?: ResultKind
  /** Match pairs: the kupu matched wrongly at first. */
  missed?: string[]
  /** This exercise's first attempt in the session. */
  first: boolean
}

export interface SessionState {
  queue: Exercise[]
  /** Index of the current exercise. */
  index: number
  attempts: Attempt[]
  /** Misses per exercise key. */
  misses: Record<string, number>
  /** Keys missed three times: early review (milestone 5 schedules them). */
  flagged: string[]
}

export type Outcome = Pick<Attempt, 'right' | 'result' | 'missed'>

export type AfterAnswer = 'done' | 'comes-back' | 'early-review'

export function startSession(exercises: Exercise[]): SessionState {
  return { queue: exercises, index: 0, attempts: [], misses: {}, flagged: [] }
}

export function current(state: SessionState): Exercise | undefined {
  return state.queue[state.index]
}

export function isFinished(state: SessionState): boolean {
  return state.index >= state.queue.length
}

/**
 * Record the answer to the current exercise. On a miss, `rebuild` makes the copy that
 * comes back later. Doesn't move on: call `advance` when the learner taps Continue.
 */
export function recordAnswer(
  state: SessionState,
  outcome: Outcome,
  rebuild: (exercise: Exercise, missed: string[]) => Exercise,
): { state: SessionState; after: AfterAnswer } {
  const exercise = current(state)
  if (!exercise) throw new Error('The session is finished')
  const first = !state.attempts.some((a) => a.key === exercise.key)
  const attempt: Attempt = {
    uid: exercise.uid,
    key: exercise.key,
    kind: exercise.kind,
    targets: exercise.targets,
    first,
    ...outcome,
  }
  const attempts = [...state.attempts, attempt]
  if (outcome.right) return { state: { ...state, attempts }, after: 'done' }

  const missCount = (state.misses[exercise.key] ?? 0) + 1
  const misses = { ...state.misses, [exercise.key]: missCount }
  if (missCount >= MAX_MISSES) {
    return {
      state: { ...state, attempts, misses, flagged: [...state.flagged, exercise.key] },
      after: 'early-review',
    }
  }
  const copy = rebuild(exercise, outcome.missed ?? [])
  const queue = [...state.queue]
  queue.splice(Math.min(state.index + REQUEUE_GAP, queue.length), 0, copy)
  return { state: { ...state, attempts, misses, queue }, after: 'comes-back' }
}

export function advance(state: SessionState): SessionState {
  return { ...state, index: state.index + 1 }
}

export interface SessionSummary {
  /** Distinct exercises (re-queued copies not counted). */
  exercises: number
  rightFirstTime: number
  macronErrors: number
  flagged: string[]
}

export function summarise(state: SessionState): SessionSummary {
  const firsts = state.attempts.filter((a) => a.first)
  return {
    exercises: firsts.length,
    rightFirstTime: firsts.filter((a) => a.right).length,
    macronErrors: state.attempts.filter((a) => a.result === 'macron-error').length,
    flagged: state.flagged,
  }
}
