// Text helpers shared by the answer checker and the content import script.
// Te reo spelling rules (macrons, NFC) live here so both sides agree.

export const MACRON_OF: Readonly<Record<string, string>> = {
  a: 'ā', e: 'ē', i: 'ī', o: 'ō', u: 'ū',
  A: 'Ā', E: 'Ē', I: 'Ī', O: 'Ō', U: 'Ū',
}

const COMBINING_MACRON = /̄/g

/** Unicode NFC, so a vowel plus a combining macron becomes one precomposed letter. */
export function nfc(text: string): string {
  return text.normalize('NFC')
}

/** Remove macrons only (not other marks): ā → a. */
export function stripMacrons(text: string): string {
  return text.normalize('NFD').replace(COMBINING_MACRON, '').normalize('NFC')
}

export function hasMacron(text: string): boolean {
  return text.normalize('NFD').includes('̄')
}

export interface Token {
  /** The token exactly as it appears in the source string. */
  text: string
  /** Offsets into the string that was tokenised. */
  start: number
  end: number
}

// A word is a run of letters, combining marks, digits and (for English) apostrophes.
// Everything else (spaces, hyphens, slashes, punctuation) separates words, so
// "Whanganui-a-Tara" and "Whanganui a Tara" give the same words.
const WORD = /[\p{L}\p{M}\p{N}'’]+/gu

export function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  for (const m of text.matchAll(WORD)) {
    const start = m.index ?? 0
    tokens.push({ text: m[0], start, end: start + m[0].length })
  }
  return tokens
}

/** Words of a te reo string, lower case, NFC, punctuation dropped. */
export function words(text: string): string[] {
  return tokenize(nfc(text)).map((t) => t.text.toLowerCase())
}

/**
 * Turn doubled vowels into macrons (aa → ā), word by word.
 * Words on the double-vowel list really contain two identical vowels and are left alone.
 * `lowerWord` must already be lower case and NFC.
 */
export function doubleVowelsToMacrons(lowerWord: string): string {
  return lowerWord.replace(/([aeiou])\1/g, (_m, v: string) => MACRON_OF[v])
}

/**
 * All the ways a word could be typed with doubled vowels standing in for some or all
 * of its macrons: ātaahua → ātaahua, aataahua. Used so that a double-vowel-list word
 * typed with the aa shortcut is still recognised.
 */
export function doubledSpellings(lowerWord: string): string[] {
  const chars = [...lowerWord]
  let results = ['']
  for (const ch of chars) {
    const plain = stripMacrons(ch)
    const options = plain !== ch && 'aeiou'.includes(plain) ? [ch, plain + plain] : [ch]
    results = results.flatMap((r) => options.map((o) => r + o))
  }
  return results
}

/** Letters of the Māori alphabet, including macron vowels. */
const MAORI_LETTER = /^[aeiouāēīōūhkmnprtwg]$/
const LATIN_LETTER = /^[a-z]$/

export type LetterProblem = { char: string; index: number; kind: 'not-maori' | 'odd-diacritic' }

/**
 * Letters in a te reo string that are outside the Māori alphabet.
 * 'odd-diacritic' means an accented letter that isn't a macron vowel (ä, à, â…),
 * usually a macron typed the wrong way. 'not-maori' means a plain letter such as s or z.
 */
export function letterProblems(text: string): LetterProblem[] {
  const problems: LetterProblem[] = []
  let index = 0
  for (const ch of nfc(text)) {
    const lower = ch.toLowerCase()
    if (/\p{L}/u.test(ch) && !MAORI_LETTER.test(lower)) {
      problems.push({ char: ch, index, kind: LATIN_LETTER.test(lower) ? 'not-maori' : 'odd-diacritic' })
    }
    index += ch.length
  }
  return problems
}

/** Does `phrase` appear in `text` as whole words? Case, punctuation and hyphens ignored. */
export function containsWords(text: string, phrase: string): boolean {
  const hay = words(text)
  const needle = words(phrase)
  if (needle.length === 0) return false
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((w, j) => hay[i + j] === w)) return true
  }
  return false
}
