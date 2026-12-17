// Builds exercises from content, following the Exercise Spec ("Wrong options and tiles"
// and "The nine exercise types"). Pure functions: the player only renders what these return.
//
// Rules applied to every multiple-choice option and wrong tile:
//  1. Only items the learner has already met (this lesson or an earlier one).
//  2. The answer's contrast set first, then the same category (kupu topic).
//  3. Never a correct answer as a wrong one: every candidate goes through the checker.
//  4. At most one macron twin (the answer with one macron removed or added).
//  5. Three options in Stage 1, four from Stage 2, shuffled every time.

import { LIVE_STATUSES, type ContentFiles, type Kupu, type Sentence } from '../content/types.ts'
import type { Checker } from '../lib/checker.ts'
import { MACRON_OF, hasMacron, nfc, stripMacrons, tokenize, words } from '../lib/text.ts'
import { shuffle, type Rng } from './random.ts'

export type ExerciseKind = 'match-pairs' | 'listen-pick' | 'fill-gap' | 'word-tiles'

/** Easier types first. A re-queued mistake comes back in an easier or equal type. */
export const DIFFICULTY: Record<ExerciseKind, number> = {
  'match-pairs': 1,
  'listen-pick': 1,
  'fill-gap': 2,
  'word-tiles': 3,
}

interface ExerciseBase {
  /** Unique within a session. */
  uid: string
  /** Same for an exercise and its re-queued copies. */
  key: string
  /** Item ids graded by this exercise. */
  targets: string[]
  unit: string
}

export interface MatchPair {
  id: string
  maori: string
  english: string
  /** Played when the te reo card is tapped, if the clip is approved. */
  audio: string | null
}

export interface MatchPairsExercise extends ExerciseBase {
  kind: 'match-pairs'
  /** Left column (te reo), in display order. */
  pairs: MatchPair[]
  /** Right column (English): pair ids in display order. */
  rightOrder: string[]
}

export interface ListenPickExercise extends ExerciseBase {
  kind: 'listen-pick'
  sentenceId: string
  /** 'read' shows the te reo instead of playing it: used when the audio isn't approved. */
  mode: 'listen' | 'read'
  /** English meanings; the one from `sentenceId` is right. */
  options: { text: string; sentenceId: string }[]
}

export interface FillGapExercise extends ExerciseBase {
  kind: 'fill-gap'
  sentenceId: string
  /** The sentence around the gap. */
  before: string
  after: string
  /** The word that fills the gap, as written in the sentence. */
  answer: string
  /** Includes the answer. */
  options: string[]
}

export interface Tile {
  id: string
  text: string
}

export interface WordTilesExercise extends ExerciseBase {
  kind: 'word-tiles'
  sentenceId: string
  /** The answer's tiles plus wrong tiles, shuffled. */
  tiles: Tile[]
  /** The answer's tile texts, in order. */
  answerTiles: string[]
}

export type Exercise = MatchPairsExercise | ListenPickExercise | FillGapExercise | WordTilesExercise

// ---------------------------------------------------------------------------
// Context

export interface LessonContext {
  content: ContentFiles
  lessonId: string
  stage: number
  check: Checker
  rng: Rng
  sentence(id: string): Sentence
  kupu(id: string): Kupu
  /** Ids of items introduced in this lesson or an earlier one. */
  met: ReadonlySet<string>
  isLive(item: { status: Sentence['status'] }): boolean
  nextUid(prefix: string): string
}

export interface ContextOptions {
  check: Checker
  rng: Rng
  /** Dev mode: offer Draft and Auto-checked items too. */
  includeDrafts?: boolean
}

export function createLessonContext(content: ContentFiles, lessonId: string, options: ContextOptions): LessonContext {
  const lessonIndex = content.lessons.findIndex((l) => l.id === lessonId)
  if (lessonIndex < 0) throw new Error(`No lesson ${lessonId}`)
  const lesson = content.lessons[lessonIndex]
  const unit = content.units.find((u) => u.id === lesson.unit)
  const sentences = new Map(content.sentences.map((s) => [s.id, s]))
  const kupu = new Map(content.kupu.map((k) => [k.id, k]))
  const isLive = (item: { status: Sentence['status'] }) =>
    options.includeDrafts === true || LIVE_STATUSES.includes(item.status)

  // Lessons are taken in sheet order, so everything listed up to this one has been met.
  const met = new Set(content.lessons.slice(0, lessonIndex + 1).flatMap((l) => l.new_items))
  let counter = 0

  return {
    content,
    lessonId,
    stage: unit?.stage ?? Number(lesson.unit.split('.')[0]),
    check: options.check,
    rng: options.rng,
    sentence(id) {
      const s = sentences.get(id)
      if (!s) throw new Error(`No sentence ${id}`)
      return s
    },
    kupu(id) {
      const k = kupu.get(id)
      if (!k) throw new Error(`No kupu ${id}`)
      return k
    },
    met,
    isLive,
    nextUid: (prefix) => `${prefix}#${++counter}`,
  }
}

const optionCount = (ctx: LessonContext) => (ctx.stage === 1 ? 3 : 4)
const pairCount = (ctx: LessonContext) => (ctx.stage === 1 ? 4 : 5)
const wrongTileCount = (ctx: LessonContext) => (ctx.stage === 1 ? 2 : 3)

function metSentences(ctx: LessonContext): Sentence[] {
  return ctx.content.sentences.filter((s) => ctx.met.has(s.id) && ctx.isLive(s))
}

function metKupu(ctx: LessonContext): Kupu[] {
  return ctx.content.kupu.filter((k) => ctx.met.has(k.id) && ctx.isLive(k))
}

function sameWords(a: string, b: string): boolean {
  const x = words(a)
  const y = words(b)
  return x.length === y.length && x.every((w, i) => w === y[i])
}

/** Has the learner met this te reo form, as a kupu or sentence (or one of their alternatives)? */
function formIsMet(ctx: LessonContext, form: string): boolean {
  return [...metKupu(ctx), ...metSentences(ctx)].some((item) =>
    [item.maori, ...item.alternatives].some((t) => sameWords(t, form)),
  )
}

/** Candidates in tier order, shuffled within each tier, without repeats. */
function tiered<T>(tiers: T[][], rng: Rng, keyOf: (item: T) => string): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const tier of tiers) {
    for (const item of shuffle(tier, rng)) {
      const key = keyOf(item)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(item)
    }
  }
  return out
}

/**
 * The word with one macron removed or, failing that, one added: tōku → toku.
 * Deliberately misspelled, as the spec asks, so the learner has to look at the macrons.
 */
export function macronTwin(word: string, rng: Rng): string | null {
  const chars = [...nfc(word)]
  const withMacron = chars.flatMap((c, i) => (hasMacron(c) ? [i] : []))
  if (withMacron.length) {
    const i = withMacron[Math.floor(rng() * withMacron.length)]
    chars[i] = stripMacrons(chars[i])
    return chars.join('')
  }
  const vowels = chars.flatMap((c, i) => (MACRON_OF[c] ? [i] : []))
  if (!vowels.length) return null
  const i = vowels[Math.floor(rng() * vowels.length)]
  chars[i] = MACRON_OF[chars[i]]
  return chars.join('')
}

/** Kupu whose te reo is this form, preferring ones already met. */
function kupuForForm(ctx: LessonContext, form: string): Kupu | undefined {
  const all = ctx.content.kupu.filter((k) => sameWords(k.maori, form))
  return all.find((k) => ctx.met.has(k.id)) ?? all[0]
}

/** Te reo forms from the sentence's contrast set (met ones only), then from the same kupu topic. */
function contrastForms(ctx: LessonContext, sentence: Sentence, around: string[]): string[] {
  const set = ctx.content.contrast_sets.find((s) => s.id === sentence.contrast_set)
  const setForms = (set?.members ?? []).flat().filter((f) => formIsMet(ctx, f))
  const topics = new Set(around.map((w) => kupuForForm(ctx, w)?.topic).filter(Boolean))
  const topicForms = metKupu(ctx)
    .filter((k) => topics.has(k.topic))
    .map((k) => k.maori)
  return tiered([setForms, topicForms], ctx.rng, (f) => words(f).join(' '))
}

/** Choose `count` wrong options: maybe one macron twin, the rest from the pool. */
function chooseWrong(ctx: LessonContext, pool: string[], twin: string | null, count: number): string[] {
  const useTwin = twin !== null && (pool.length < count || ctx.rng() < 0.5)
  const chosen = useTwin ? [twin!] : []
  for (const option of pool) {
    if (chosen.length >= count) break
    if (!chosen.some((c) => sameWords(c, option))) chosen.push(option)
  }
  return chosen
}

// ---------------------------------------------------------------------------
// Listen and pick

export function buildListenPick(ctx: LessonContext, sentenceId: string, key?: string): ListenPickExercise {
  const s = ctx.sentence(sentenceId)
  const target = { main: s.english, alternatives: s.english_alternatives, lang: 'en' as const }
  const others = metSentences(ctx).filter((o) => o.id !== s.id && !ctx.check(o.english, target).isRight)
  const candidates = tiered(
    [
      others.filter((o) => s.contrast_set && o.contrast_set === s.contrast_set),
      others.filter((o) => o.pattern === s.pattern),
      others.filter((o) => o.unit === s.unit),
      others,
    ],
    ctx.rng,
    (o) => o.english.toLowerCase(),
  )
  const wrong = candidates.slice(0, optionCount(ctx) - 1)
  return {
    kind: 'listen-pick',
    uid: ctx.nextUid(`listen-pick:${s.id}`),
    key: key ?? `listen-pick:${s.id}`,
    targets: [s.id],
    unit: s.unit,
    sentenceId: s.id,
    mode: s.audio_ok ? 'listen' : 'read',
    options: shuffle([s, ...wrong], ctx.rng).map((o) => ({ text: o.english, sentenceId: o.id })),
  }
}

// ---------------------------------------------------------------------------
// Fill the gap

/** Where a phrase sits in a sentence, as offsets into the sentence text. */
export function findPhrase(sentence: string, phrase: string): { start: number; end: number } | null {
  const tokens = tokenize(sentence)
  const want = words(phrase)
  for (let i = 0; i + want.length <= tokens.length; i++) {
    if (want.every((w, j) => tokens[i + j].text.toLowerCase() === w)) {
      return { start: tokens[i].start, end: tokens[i + want.length - 1].end }
    }
  }
  return null
}

export function buildFillGap(ctx: LessonContext, sentenceId: string, gap?: string, key?: string): FillGapExercise {
  const s = ctx.sentence(sentenceId)
  const word = gap ?? s.gaps[0]
  if (!word) throw new Error(`${s.id} has no gaps`)
  const at = findPhrase(s.maori, word)
  if (!at) throw new Error(`Gap "${word}" isn't in ${s.id}`)
  const before = s.maori.slice(0, at.start)
  const after = s.maori.slice(at.end)
  const answer = s.maori.slice(at.start, at.end)
  const target = { main: s.maori, alternatives: s.alternatives, lang: 'mi' as const }
  const fits = (option: string) => ctx.check(before + option + after, target).isRight

  const pool = contrastForms(ctx, s, [answer]).filter((f) => !fits(f))
  const twin = macronTwin(answer, ctx.rng)
  const wrong = chooseWrong(ctx, pool, twin && !fits(twin) ? twin : null, optionCount(ctx) - 1)
  return {
    kind: 'fill-gap',
    uid: ctx.nextUid(`fill-gap:${s.id}`),
    key: key ?? `fill-gap:${s.id}`,
    targets: [s.id],
    unit: s.unit,
    sentenceId: s.id,
    before,
    after,
    answer,
    options: shuffle([answer, ...wrong], ctx.rng),
  }
}

// ---------------------------------------------------------------------------
// Word tiles

const EDGE_PUNCTUATION = /^[\s.,?!;:"“”‘’()]+|[\s.,?!;:"“”‘’()]+$/g

/**
 * A sentence's tiles: split on spaces, punctuation removed, chunks kept as one tile,
 * lower case except proper nouns.
 */
export function sentenceTiles(ctx: LessonContext, s: Sentence): string[] {
  const raw = s.maori.split(/\s+/).filter(Boolean)
  const parts = raw.map((w, i) => ({
    text: w.replace(EDGE_PUNCTUATION, ''),
    starts: i === 0 || /[.?!]$/.test(raw[i - 1]),
  }))
  const tiles: { text: string; starts: boolean }[] = []
  for (let i = 0; i < parts.length; ) {
    const chunk = s.chunks.find((c) => {
      const n = c.split(/\s+/).length
      return n > 1 && sameWords(parts.slice(i, i + n).map((p) => p.text).join(' '), c)
    })
    const n = chunk ? chunk.split(/\s+/).length : 1
    tiles.push({ text: parts.slice(i, i + n).map((p) => p.text).join(' '), starts: parts[i].starts })
    i += n
  }
  return tiles.filter((t) => t.text).map((t) => (t.starts && !isProperNoun(ctx, t.text) ? lowerFirst(t.text) : t.text))
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** Written with a capital in the content where a sentence doesn't start: a name or place. */
function isProperNoun(ctx: LessonContext, text: string): boolean {
  if (text.charAt(0) === text.charAt(0).toLowerCase()) return false
  if (ctx.content.kupu.some((k) => k.maori === text)) return true
  return ctx.content.sentences.some((s) => {
    const at = findPhrase(s.maori, text)
    return (
      at !== null &&
      at.start > 0 &&
      s.maori.slice(at.start, at.end) === text &&
      !/[.?!]\s*$/.test(s.maori.slice(0, at.start))
    )
  })
}

export function buildWordTiles(ctx: LessonContext, sentenceId: string, key?: string): WordTilesExercise {
  const s = ctx.sentence(sentenceId)
  const answerTiles = sentenceTiles(ctx, s)
  const inAnswer = (f: string) => answerTiles.some((t) => sameWords(t, f))
  const pool = contrastForms(ctx, s, s.gaps.length ? s.gaps : answerTiles).filter((f) => !inAnswer(f))
  const twinSource = [...s.gaps, ...answerTiles].find((t) => hasMacron(t)) ?? s.gaps[0]
  const twin = twinSource ? macronTwin(twinSource, ctx.rng) : null
  const wrong = chooseWrong(ctx, pool, twin && !inAnswer(twin) ? twin : null, wrongTileCount(ctx))
  const uid = ctx.nextUid(`word-tiles:${s.id}`)
  return {
    kind: 'word-tiles',
    uid,
    key: key ?? `word-tiles:${s.id}`,
    targets: [s.id],
    unit: s.unit,
    sentenceId: s.id,
    answerTiles,
    tiles: shuffle([...answerTiles, ...wrong], ctx.rng).map((text, i) => ({ id: `${uid}/${i}`, text })),
  }
}

/** The learner's tiles joined into an answer for the checker. */
export function joinTiles(tiles: string[]): string {
  return tiles.join(' ')
}

// ---------------------------------------------------------------------------
// Match pairs

export function buildMatchPairs(ctx: LessonContext, kupuIds: string[], key?: string): MatchPairsExercise {
  const chosen: Kupu[] = []
  // Two pairs may not share their te reo (wai, wai) or their English (I, me).
  const clashes = (k: Kupu) =>
    chosen.some(
      (c) =>
        sameWords(c.maori, k.maori) ||
        c.english.toLowerCase() === k.english.toLowerCase() ||
        [c.maori, ...c.alternatives].some((t) => [k.maori, ...k.alternatives].some((u) => sameWords(t, u))),
    )
  const lesson = ctx.content.lessons.find((l) => l.id === ctx.lessonId)!
  const fillers = tiered(
    [
      metKupu(ctx).filter((k) => lesson.new_items.includes(k.id)),
      metKupu(ctx).filter((k) => k.unit === lesson.unit),
      metKupu(ctx),
    ],
    ctx.rng,
    (k) => k.id,
  )
  for (const k of [...kupuIds.map((id) => ctx.kupu(id)), ...fillers]) {
    if (chosen.length >= pairCount(ctx)) break
    if (!chosen.includes(k) && !clashes(k)) chosen.push(k)
  }
  const pairs = shuffle(chosen, ctx.rng).map((k) => ({
    id: k.id,
    maori: k.maori,
    english: k.english,
    audio: k.audio_ok ? k.audio : null,
  }))
  return {
    kind: 'match-pairs',
    uid: ctx.nextUid('match-pairs'),
    key: key ?? `match-pairs:${kupuIds.join('+')}`,
    targets: pairs.map((p) => p.id),
    unit: ctx.content.lessons.find((l) => l.id === ctx.lessonId)!.unit,
    pairs,
    rightOrder: shuffle(pairs.map((p) => p.id), ctx.rng),
  }
}

// ---------------------------------------------------------------------------
// Rebuilding a mistake

/**
 * A fresh copy of an exercise for the mistake re-queue: same type and target,
 * options reshuffled. A Match pairs copy leads with the kupu that were missed.
 */
export function rebuild(ctx: LessonContext, exercise: Exercise, missed: string[] = []): Exercise {
  switch (exercise.kind) {
    case 'match-pairs':
      return buildMatchPairs(ctx, missed.length ? missed : exercise.targets, exercise.key)
    case 'listen-pick':
      return buildListenPick(ctx, exercise.sentenceId, exercise.key)
    case 'fill-gap':
      return buildFillGap(ctx, exercise.sentenceId, exercise.answer, exercise.key)
    case 'word-tiles':
      return buildWordTiles(ctx, exercise.sentenceId, exercise.key)
  }
}
