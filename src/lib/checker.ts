// The shared answer checker (Exercise Spec, Shared rules). Every typed or chosen
// answer goes through it, so all exercise types mark the same way.
//
// Te reo is marked strictly: macrons count. English is marked leniently.
//
// One deliberate widening of the spec: the spec ignores commas and the *final* . ? !
// Here all punctuation is ignored, because Word tiles drop punctuation and the
// assembled sentence must still match a two-sentence answer such as
// "Ko Hēmi ahau. Nō Kirikiriroa ahau."

import {
  doubleVowelsToMacrons,
  doubledSpellings,
  nfc,
  stripMacrons,
  tokenize,
  type Token,
} from './text.ts'

export type Lang = 'mi' | 'en'

export interface AnswerTarget {
  /** The main answer, shown in feedback. */
  main: string
  /** Other forms that also count (Correct, other form). */
  alternatives?: readonly string[]
  lang: Lang
  /** Te reo only: the sentence opts out of the equivalence list (ahau = au). */
  noEquivalence?: boolean
}

export interface CheckLists {
  /** Groups of te reo words that match each other, e.g. [['ahau', 'au']]. */
  equivalences: readonly (readonly string[])[]
  /** Words that really contain two identical vowels, e.g. whakaahua. */
  doubleVowelWords: readonly string[]
}

export type ResultKind = 'correct' | 'correct-other-form' | 'macron-error' | 'wrong'

/** A span of `expected` to highlight, in UTF-16 offsets. */
export interface Range {
  start: number
  end: number
}

export interface CheckResult {
  kind: ResultKind
  /** Counts as right for scoring (correct or correct-other-form). */
  isRight: boolean
  /** The main answer (NFC), for "Also: …" after a correct other form. */
  main: string
  /**
   * The answer to show in feedback (NFC). The main answer, except for a macron error
   * against an alternative, where it is that alternative.
   */
  expected: string
  /** Macron error: the wrong vowels. Wrong: the words that differ. Otherwise empty. */
  highlights: Range[]
  /** English only: accepted with one typo. */
  typo: boolean
}

interface Key {
  /** Compared for an exact match. */
  strict: string
  /** Compared for a macron error: any shared value means "same once macrons are ignored". */
  loose: readonly string[]
  /** The word as written, lower case, double vowels converted, before equivalences. */
  form: string
  /** The word as written, lower case. */
  raw: string
  /** Index of the token this key came from. */
  source: number
}

interface Prepared {
  display: string
  tokens: Token[]
  keys: Key[]
}

export type Checker = (answer: string, target: AnswerTarget) => CheckResult

export function createChecker(lists: CheckLists): Checker {
  const dvWords = new Set<string>()
  const dvTyped = new Map<string, string>()
  for (const raw of lists.doubleVowelWords) {
    const word = nfc(raw).toLowerCase()
    dvWords.add(word)
    for (const typed of doubledSpellings(word)) dvTyped.set(typed, word)
  }

  const equiv = new Map<string, string>()
  const equivLoose = new Map<string, string>()
  for (const group of lists.equivalences) {
    const canonical = nfc(group[0]).toLowerCase()
    for (const member of group) {
      const m = nfc(member).toLowerCase()
      equiv.set(m, canonical)
      equivLoose.set(stripMacrons(m), stripMacrons(canonical))
    }
  }

  function convertDoubles(lower: string): string {
    if (dvWords.has(lower)) return lower
    return dvTyped.get(lower) ?? doubleVowelsToMacrons(lower)
  }

  function miKeys(tokens: Token[], useEquiv: boolean): Key[] {
    return tokens.map((token, source) => {
      const lower = token.text.toLowerCase()
      const form = convertDoubles(lower)
      const strict = useEquiv ? (equiv.get(form) ?? form) : form
      const looseOf = (w: string) => {
        const s = stripMacrons(w)
        return useEquiv ? (equivLoose.get(s) ?? s) : s
      }
      return { strict, loose: unique([looseOf(form), looseOf(lower)]), form, raw: lower, source }
    })
  }

  function prepare(text: string, lang: Lang, useEquiv: boolean): Prepared {
    const display = nfc(text)
    const tokens = tokenize(display)
    const keys = lang === 'mi' ? miKeys(tokens, useEquiv) : enKeys(tokens)
    return { display, tokens, keys }
  }

  return function check(answer, target) {
    const { lang } = target
    const useEquiv = lang === 'mi' && !target.noEquivalence
    const variantsOf = (text: string) =>
      (lang === 'en' ? englishVariants(text) : [text]).map((v) => prepare(v, lang, useEquiv))

    const main = prepare(target.main, lang, useEquiv)
    const mainVariants = variantsOf(target.main)
    const alts = (target.alternatives ?? []).map((text) => ({
      display: nfc(text),
      variants: variantsOf(text),
      full: prepare(text, lang, useEquiv),
    }))
    const user = prepare(answer, lang, useEquiv).keys

    const result = (
      kind: ResultKind,
      expected: Prepared = main,
      highlights: Range[] = [],
      typo = false,
    ): CheckResult => ({
      kind,
      isRight: kind === 'correct' || kind === 'correct-other-form',
      main: main.display,
      expected: expected.display,
      highlights,
      typo,
    })

    if (mainVariants.some((v) => strictEqual(v.keys, user))) return result('correct')
    if (alts.some((a) => a.variants.some((v) => strictEqual(v.keys, user)))) {
      return result('correct-other-form')
    }

    if (lang === 'mi') {
      const candidates = [main, ...alts.map((a) => a.full)]
      for (const c of candidates) {
        if (looseEqual(c.keys, user)) return result('macron-error', c, macronHighlights(c, user))
      }
    } else {
      if (mainVariants.some((v) => oneTypo(v.keys, user))) {
        return result('correct', main, [], true)
      }
      if (alts.some((a) => a.variants.some((v) => oneTypo(v.keys, user)))) {
        return result('correct-other-form', main, [], true)
      }
    }

    return result('wrong', main, differenceHighlights(main, user))
  }
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)]
}

function strictEqual(a: Key[], b: Key[]): boolean {
  return a.length === b.length && a.every((k, i) => k.strict === b[i].strict)
}

function looseEqual(a: Key[], b: Key[]): boolean {
  return a.length === b.length && a.every((k, i) => k.loose.some((l) => b[i].loose.includes(l)))
}

/** The vowels whose macrons are wrong, as ranges in the expected answer. */
function macronHighlights(expected: Prepared, user: Key[]): Range[] {
  const ranges: Range[] = []
  expected.keys.forEach((key, i) => {
    if (key.strict === user[i].strict) return
    const token = expected.tokens[key.source]
    const shown = token.text.toLowerCase()
    // Compare as converted (kaaka → kāka) or, failing that, as typed (ataahua).
    const typed = [user[i].form, user[i].raw].find((t) => t.length === shown.length)
    if (typed === undefined) {
      ranges.push({ start: token.start, end: token.end })
      return
    }
    for (let c = 0; c < shown.length; c++) {
      if (shown[c] !== typed[c]) ranges.push({ start: token.start + c, end: token.start + c + 1 })
    }
  })
  return ranges
}

/** The words of the expected answer that the learner's answer doesn't have, in order. */
function differenceHighlights(expected: Prepared, user: Key[]): Range[] {
  const a = expected.keys.map((k) => k.strict)
  const b = user.map((k) => k.strict)
  const matched = lcsMatches(a, b)
  const wrongTokens = new Set<number>()
  expected.keys.forEach((key, i) => {
    if (!matched.has(i)) wrongTokens.add(key.source)
  })
  return [...wrongTokens]
    .sort((x, y) => x - y)
    .map((t) => ({ start: expected.tokens[t].start, end: expected.tokens[t].end }))
}

/** Indices of `a` that are part of a longest common subsequence with `b`. */
function lcsMatches(a: string[], b: string[]): Set<number> {
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }
  const matched = new Set<number>()
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      matched.add(i)
      i++
      j++
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i++
    } else {
      j++
    }
  }
  return matched
}

// ---------------------------------------------------------------------------
// English

const MIN_TYPO_WORD = 5

const WHOLE_CONTRACTIONS: Readonly<Record<string, string[]>> = {
  "can't": ['can', 'not'],
  cannot: ['can', 'not'],
  "won't": ['will', 'not'],
  "shan't": ['shall', 'not'],
  "let's": ['let', 'us'],
}

const SUFFIXES: ReadonlyArray<[string, string]> = [
  ["n't", 'not'],
  ["'re", 'are'],
  ["'ve", 'have'],
  ["'ll", 'will'],
  ["'d", 'would'],
  ["'m", 'am'],
]

/** Words where 's means "is" (he's = he is). Anywhere else it's a possessive. */
const IS_STEMS = new Set(['he', 'she', 'it', 'that', 'what', 'who', 'where', 'how', 'there', 'here', 'when', 'why'])

function expandContraction(word: string): string[] {
  const whole = WHOLE_CONTRACTIONS[word]
  if (whole) return whole
  for (const [suffix, full] of SUFFIXES) {
    if (word.endsWith(suffix) && word.length > suffix.length) {
      return [word.slice(0, -suffix.length), full]
    }
  }
  if (word.endsWith("'s")) {
    const stem = word.slice(0, -2)
    if (IS_STEMS.has(stem)) return [stem, 'is']
  }
  return [word]
}

function enKeys(tokens: Token[]): Key[] {
  const keys: Key[] = []
  tokens.forEach((token, source) => {
    const lower = token.text.toLowerCase().replace(/’/g, "'")
    for (const part of expandContraction(lower)) {
      const word = part.replace(/'/g, '')
      if (word) keys.push({ strict: word, loose: [word], form: word, raw: word, source })
    }
  })
  return keys
}

/**
 * A bracketed note in an English answer is optional:
 * "Greetings to you (one person)." also accepts "Greetings to you."
 */
function englishVariants(text: string): string[] {
  const without = text.replace(/\s*\([^)]*\)/g, '')
  return without === text ? [text] : [text, without]
}

/** Exactly one word differs, by one typo, and that word has at least five letters. */
function oneTypo(expected: Key[], user: Key[]): boolean {
  if (expected.length !== user.length) return false
  let typos = 0
  for (let i = 0; i < expected.length; i++) {
    const want = expected[i].strict
    const got = user[i].strict
    if (want === got) continue
    if ([...want].length < MIN_TYPO_WORD || editDistance(want, got) !== 1) return false
    typos++
  }
  return typos === 1
}

/** Optimal string alignment distance: insert, delete, substitute, swap two neighbours. */
export function editDistance(a: string, b: string): number {
  const s = [...a]
  const t = [...b]
  const d: number[][] = Array.from({ length: s.length + 1 }, (_, i) =>
    Array.from({ length: t.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[s.length][t.length]
}
