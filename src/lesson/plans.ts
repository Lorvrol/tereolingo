// Hard-wired lesson plans, until lessons are assembled from data (milestone 4).
// Plans name item ids only: every word shown comes from the content files.

import {
  buildFillGap,
  buildListenPick,
  buildMatchPairs,
  buildWordTiles,
  type Exercise,
  type LessonContext,
} from './exercises.ts'

export type PlanStep =
  | { kind: 'match-pairs'; kupu: string[] }
  | { kind: 'listen-pick'; sentence: string }
  | { kind: 'fill-gap'; sentence: string; gap?: string }
  | { kind: 'word-tiles'; sentence: string }

/** Lesson 1.3.1, Asking a name: recognise, then substitute, then build. */
export const LESSON_1_3_1: PlanStep[] = [
  { kind: 'match-pairs', kupu: ['k-wai-who', 'k-to', 'k-toku', 'k-ingoa'] },
  { kind: 'listen-pick', sentence: 's-1.3-001' },
  { kind: 'listen-pick', sentence: 's-1.3-002' },
  { kind: 'fill-gap', sentence: 's-1.3-001' },
  { kind: 'fill-gap', sentence: 's-1.3-002' },
  { kind: 'word-tiles', sentence: 's-1.3-001' },
  { kind: 'word-tiles', sentence: 's-1.3-002' },
]

export function buildPlan(ctx: LessonContext, plan: PlanStep[]): Exercise[] {
  return plan.map((step) => {
    switch (step.kind) {
      case 'match-pairs':
        return buildMatchPairs(ctx, step.kupu)
      case 'listen-pick':
        return buildListenPick(ctx, step.sentence)
      case 'fill-gap':
        return buildFillGap(ctx, step.sentence, step.gap)
      case 'word-tiles':
        return buildWordTiles(ctx, step.sentence)
    }
  })
}
