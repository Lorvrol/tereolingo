import { describe, expect, it } from 'vitest'
import contrastSets from '../../public/content/contrast_sets.json'
import exchanges from '../../public/content/exchanges.json'
import kupu from '../../public/content/kupu.json'
import lessons from '../../public/content/lessons.json'
import lists from '../../public/content/lists.json'
import minimalPairs from '../../public/content/minimal_pairs.json'
import sentences from '../../public/content/sentences.json'
import units from '../../public/content/units.json'
import type { ContentFiles } from '../content/types.ts'
import { createChecker } from '../lib/checker.ts'
import {
  buildFillGap,
  buildListenPick,
  buildMatchPairs,
  buildWordTiles,
  createLessonContext,
  findPhrase,
  joinTiles,
  macronTwin,
  rebuild,
  sentenceTiles,
} from './exercises.ts'
import { LESSON_1_3_1, buildPlan } from './plans.ts'
import { seededRng } from './random.ts'

const content = {
  sentences,
  kupu,
  minimal_pairs: minimalPairs,
  exchanges,
  contrast_sets: contrastSets,
  lists,
  units,
  lessons,
} as ContentFiles
const check = createChecker({ equivalences: lists.equivalences, doubleVowelWords: lists.double_vowel_words })
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1)

function ctxFor(lessonId: string, seed = 1, includeDrafts = false) {
  return createLessonContext(content, lessonId, { check, rng: seededRng(seed), includeDrafts })
}

/** Lessons whose sentences have gaps, for sweeping the builders over real content. */
const sentenceLessons = content.lessons.filter((l) => l.new_items.some((id) => id.startsWith('s-')))

describe('macronTwin', () => {
  it('removes one macron', () => {
    expect(macronTwin('tō', seededRng(1))).toBe('to')
    const twins = new Set(SEEDS.map((seed) => macronTwin('tēnā', seededRng(seed))))
    expect(twins).toEqual(new Set(['tenā', 'tēna']))
  })

  it('adds a macron when there is none to remove', () => {
    expect(macronTwin('ko', seededRng(1))).toBe('kō')
  })

  it('returns NFC', () => {
    const twin = macronTwin('kōrua', seededRng(1))!
    expect(twin).toBe(twin.normalize('NFC'))
  })
})

describe('findPhrase', () => {
  it('finds whole words, ignoring case and punctuation', () => {
    expect(findPhrase('Ko wai tō ingoa?', 'tō')).toEqual({ start: 7, end: 9 })
    expect(findPhrase('Nō Te Whanganui-a-Tara ahau.', 'Te Whanganui-a-Tara')).toEqual({ start: 3, end: 22 })
    expect(findPhrase('Ko wai tōna ingoa?', 'tō')).toBeNull()
  })
})

describe('Listen and pick', () => {
  it('uses read and pick while the audio is not approved', () => {
    expect(buildListenPick(ctxFor('1.3.1'), 's-1.3-001').mode).toBe('read')
  })

  it.each(SEEDS)('seed %i: three options, one right, no other accepted meaning', (seed) => {
    for (const lesson of sentenceLessons) {
      const ctx = ctxFor(lesson.id, seed)
      for (const id of lesson.new_items.filter((i) => i.startsWith('s-'))) {
        const ex = buildListenPick(ctx, id)
        const s = ctx.sentence(id)
        expect(ex.options.length).toBeLessThanOrEqual(3)
        expect(ex.options.length).toBeGreaterThanOrEqual(2)
        expect(ex.options.filter((o) => o.sentenceId === id)).toHaveLength(1)
        const target = { main: s.english, alternatives: s.english_alternatives, lang: 'en' as const }
        for (const o of ex.options.filter((o) => o.sentenceId !== id)) {
          expect(check(o.text, target).isRight, `${id}: "${o.text}"`).toBe(false)
          expect(ctx.met.has(o.sentenceId)).toBe(true)
        }
        expect(new Set(ex.options.map((o) => o.text.toLowerCase())).size).toBe(ex.options.length)
      }
    }
  })

  it('prefers sentences from the same contrast set', () => {
    // In 1.3.1 the only other met possessive-sg sentence is s-1.3-002.
    for (const seed of SEEDS) {
      const ex = buildListenPick(ctxFor('1.3.1', seed), 's-1.3-001')
      expect(ex.options.map((o) => o.sentenceId)).toContain('s-1.3-002')
    }
  })
})

describe('Fill the gap', () => {
  it('blanks the gap word', () => {
    const ex = buildFillGap(ctxFor('1.3.1'), 's-1.3-001')
    expect(ex.before + ex.answer + ex.after).toBe('Ko wai tō ingoa?')
    expect(ex.answer).toBe('tō')
  })

  it.each(SEEDS)('seed %i: three options, exactly one fits, at most one macron twin', (seed) => {
    for (const lesson of sentenceLessons) {
      const ctx = ctxFor(lesson.id, seed)
      for (const id of lesson.new_items.filter((i) => i.startsWith('s-'))) {
        const s = ctx.sentence(id)
        if (!s.gaps.length) continue
        const ex = buildFillGap(ctx, id)
        const target = { main: s.maori, alternatives: s.alternatives, lang: 'mi' as const }
        const results = ex.options.map((o) => check(ex.before + o + ex.after, target).kind)
        expect(ex.options.length).toBeLessThanOrEqual(3)
        expect(ex.options.length, `${id}: ${ex.options.join(', ')}`).toBeGreaterThanOrEqual(2)
        expect(results.filter((r) => r === 'correct' || r === 'correct-other-form'), `${id}: ${ex.options.join(', ')}`).toHaveLength(1)
        expect(results.filter((r) => r === 'macron-error').length).toBeLessThanOrEqual(1)
      }
    }
  })

  it('never offers au when the answer is ahau', () => {
    for (const seed of SEEDS) {
      const ex = buildFillGap(ctxFor('1.3.3', seed), 's-1.3-006')
      expect(ex.answer).toBe('ahau')
      expect(ex.options).not.toContain('au')
    }
  })

  it('only offers words already met', () => {
    // tōna is in possessive-sg but isn't taught until 1.3.5.
    for (const seed of SEEDS) {
      expect(buildFillGap(ctxFor('1.3.1', seed), 's-1.3-001').options).not.toContain('tōna')
    }
    const later = SEEDS.flatMap((seed) => buildFillGap(ctxFor('1.3.5', seed), 's-1.3-001').options)
    expect(later).toContain('tōna')
  })
})

describe('Word tiles', () => {
  it('splits on spaces, drops punctuation, lower-cases all but names', () => {
    const ctx = ctxFor('1.3.1')
    expect(sentenceTiles(ctx, ctx.sentence('s-1.3-001'))).toEqual(['ko', 'wai', 'tō', 'ingoa'])
    expect(sentenceTiles(ctx, ctx.sentence('s-1.3-002'))).toEqual(['ko', 'Hēmi', 'tōku', 'ingoa'])
  })

  it('keeps place names and other chunks as one tile', () => {
    const ctx = ctxFor('1.4.6')
    expect(sentenceTiles(ctx, ctx.sentence('s-1.4-003'))).toEqual(['nō', 'Te Whanganui-a-Tara', 'ahau'])
    expect(sentenceTiles(ctx, ctx.sentence('s-1.4-014'))).toEqual(['ko', 'Hēmi', 'ahau', 'nō', 'Kirikiriroa', 'ahau'])
    expect(sentenceTiles(ctx, ctx.sentence('s-1.3-013'))).toEqual(['kia ora', 'ko', 'Hēmi', 'ahau'])
  })

  it.each(SEEDS)('seed %i: the answer tiles build the sentence; wrong tiles are extra', (seed) => {
    for (const lesson of sentenceLessons) {
      const ctx = ctxFor(lesson.id, seed)
      for (const id of lesson.new_items.filter((i) => i.startsWith('s-'))) {
        const s = ctx.sentence(id)
        const ex = buildWordTiles(ctx, id)
        const target = { main: s.maori, alternatives: s.alternatives, lang: 'mi' as const }
        expect(check(joinTiles(ex.answerTiles), target).kind).toBe('correct')
        expect(ex.tiles.length).toBeGreaterThanOrEqual(ex.answerTiles.length)
        expect(ex.tiles.length).toBeLessThanOrEqual(ex.answerTiles.length + 2)
        expect(new Set(ex.tiles.map((t) => t.id)).size).toBe(ex.tiles.length)
        // Every answer tile is in the bank.
        const bank = ex.tiles.map((t) => t.text)
        for (const t of ex.answerTiles) expect(bank).toContain(t)
      }
    }
  })
})

describe('Match pairs', () => {
  it('makes four pairs in Stage 1, led by the kupu asked for', () => {
    const ex = buildMatchPairs(ctxFor('1.3.1'), ['k-wai-who', 'k-to'])
    expect(ex.pairs).toHaveLength(4)
    expect(ex.targets).toEqual(expect.arrayContaining(['k-wai-who', 'k-to']))
    expect([...ex.rightOrder].sort()).toEqual([...ex.targets].sort())
  })

  it.each(SEEDS)('seed %i: no two pairs share their te reo or their English', (seed) => {
    for (const lesson of content.lessons) {
      const ctx = ctxFor(lesson.id, seed)
      const kupuIds = lesson.new_items.filter((i) => i.startsWith('k-'))
      if (!kupuIds.length) continue
      const ex = buildMatchPairs(ctx, kupuIds)
      const maori = ex.pairs.map((p) => p.maori.toLowerCase())
      const english = ex.pairs.map((p) => p.english.toLowerCase())
      expect(new Set(maori).size).toBe(maori.length)
      expect(new Set(english).size).toBe(english.length)
      for (const p of ex.pairs) expect(ctx.met.has(p.id)).toBe(true)
    }
  })

  it('does not pair wai (who) with wai (water)', () => {
    for (const seed of SEEDS) {
      const ids = buildMatchPairs(ctxFor('1.3.1', seed), ['k-wai-who', 'k-wai-water']).targets
      expect(ids).toContain('k-wai-who')
      expect(ids).not.toContain('k-wai-water')
    }
  })
})

describe('the 1.3.1 plan', () => {
  it('builds seven exercises from content', () => {
    const exercises = buildPlan(ctxFor('1.3.1'), LESSON_1_3_1)
    expect(exercises.map((e) => e.kind)).toEqual([
      'match-pairs',
      'listen-pick',
      'listen-pick',
      'fill-gap',
      'fill-gap',
      'word-tiles',
      'word-tiles',
    ])
    expect(new Set(exercises.map((e) => e.uid)).size).toBe(7)
  })

  it('rebuilds a mistake as the same type, with the same key and a new uid', () => {
    const ctx = ctxFor('1.3.1')
    for (const ex of buildPlan(ctx, LESSON_1_3_1)) {
      const copy = rebuild(ctx, ex, ex.kind === 'match-pairs' ? [ex.targets[0]] : [])
      expect(copy.kind).toBe(ex.kind)
      expect(copy.key).toBe(ex.key)
      expect(copy.uid).not.toBe(ex.uid)
      if (copy.kind === 'match-pairs') expect(copy.targets).toContain(ex.targets[0])
    }
  })

  it('hides items that are not Reviewed or Verified unless drafts are on', () => {
    const drafty = {
      ...content,
      sentences: content.sentences.map((s) => (s.id === 's-1.3-002' ? { ...s, status: 'draft' as const } : s)),
    }
    for (const seed of SEEDS) {
      const ctx = createLessonContext(drafty, '1.3.1', { check, rng: seededRng(seed) })
      expect(buildListenPick(ctx, 's-1.3-001').options.map((o) => o.sentenceId)).not.toContain('s-1.3-002')
    }
    const dev = createLessonContext(drafty, '1.3.1', { check, rng: seededRng(1), includeDrafts: true })
    expect(buildListenPick(dev, 's-1.3-001').options.map((o) => o.sentenceId)).toContain('s-1.3-002')
  })
})
