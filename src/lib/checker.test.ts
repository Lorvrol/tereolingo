import { describe, expect, it } from 'vitest'
import sentences from '../../public/content/sentences.json'
import kupuFile from '../../public/content/kupu.json'
import listsFile from '../../public/content/lists.json'
import type { Kupu, Lists, Sentence } from '../content/types.ts'
import { createChecker, editDistance, type AnswerTarget, type CheckResult } from './checker.ts'
import { stripMacrons } from './text.ts'

// All te reo here comes from the content sheet (sentences, kupu and the two lists).
const check = createChecker({
  equivalences: [['ahau', 'au']],
  doubleVowelWords: ['whakaahua', 'ātaahua'],
})

const mi = (main: string, alternatives: string[] = [], noEquivalence = false): AnswerTarget => ({
  main,
  alternatives,
  lang: 'mi',
  noEquivalence,
})
const en = (main: string, alternatives: string[] = []): AnswerTarget => ({ main, alternatives, lang: 'en' })

/** Show highlights as [brackets] in the expected answer. */
function marked(r: CheckResult): string {
  let out = ''
  let at = 0
  for (const h of r.highlights) {
    out += r.expected.slice(at, h.start) + '[' + r.expected.slice(h.start, h.end) + ']'
    at = h.end
  }
  return out + r.expected.slice(at)
}

describe('te reo: before comparing', () => {
  it('accepts a macron typed as a combining mark (NFC)', () => {
    const typed = 'Tēnā koe'
    expect(typed).not.toBe('Tēnā koe')
    expect(check(typed, mi('Tēnā koe.')).kind).toBe('correct')
  })

  it('accepts an answer stored with combining marks', () => {
    expect(check('Tēnā koe', mi('Tēnā koe.')).kind).toBe('correct')
  })

  it('ignores case, extra spaces, commas and final punctuation', () => {
    expect(check('  tēnā   KOE ', mi('Tēnā koe.')).kind).toBe('correct')
    expect(check('TĒNĀ KOE!', mi('Tēnā koe.')).kind).toBe('correct')
    expect(check('Kia ora e hoa', mi('Kia ora, e hoa.')).kind).toBe('correct')
    expect(check('Ko wai tō ingoa', mi('Ko wai tō ingoa?')).kind).toBe('correct')
    expect(check('Ko wai tō ingoa.', mi('Ko wai tō ingoa?')).kind).toBe('correct')
  })

  it('ignores punctuation between sentences (Word tiles drop it)', () => {
    const target = mi('Ko Hēmi ahau. Nō Kirikiriroa ahau.')
    expect(check('ko Hēmi ahau nō Kirikiriroa ahau', target).kind).toBe('correct')
  })

  it('treats a hyphen and a space as the same', () => {
    const target = mi('Nō Te Whanganui-a-Tara ahau.')
    expect(check('Nō Te Whanganui a Tara ahau', target).kind).toBe('correct')
    expect(check('nō te whanganui-a-tara ahau', target).kind).toBe('correct')
  })

  it('does not accept words run together', () => {
    expect(check('Tēnākoe', mi('Tēnā koe.')).kind).toBe('wrong')
  })
})

describe('te reo: doubled vowels', () => {
  it('turns doubled vowels into macrons', () => {
    expect(check('Teenaa koe', mi('Tēnā koe.')).kind).toBe('correct')
    expect(check('Tēnaa koe', mi('Tēnā koe.')).kind).toBe('correct')
    expect(check('Moorena', mi('Mōrena.')).kind).toBe('correct')
    expect(check('kaakaa', mi('kākā')).kind).toBe('correct')
    expect(check('paapaa', mi('pāpā')).kind).toBe('correct')
    expect(check('TEENAA KOE', mi('Tēnā koe.')).kind).toBe('correct')
  })

  it('works word by word', () => {
    expect(check('Ka kite anoo au i a koe', mi('Ka kite anō au i a koe.')).kind).toBe('correct')
  })

  it('leaves words on the double-vowel list alone', () => {
    expect(check('whakaahua', mi('whakaahua')).kind).toBe('correct')
    expect(check('ātaahua', mi('ātaahua')).kind).toBe('correct')
  })

  it('recognises a double-vowel-list word typed with the aa shortcut', () => {
    expect(check('aataahua', mi('ātaahua')).kind).toBe('correct')
  })

  it('still finds a missing macron in a double-vowel-list word', () => {
    const r = check('ataahua', mi('ātaahua'))
    expect(r.kind).toBe('macron-error')
    expect(marked(r)).toBe('[ā]taahua')
  })

  it('takes the list from the content files', () => {
    // With the list, ātaahua keeps its two a's, so ātāhua is not the same word.
    expect(check('ātāhua', mi('ātaahua')).isRight).toBe(false)
    // Without it, both sides become ātāhua and the misspelling slips through.
    const noList = createChecker({ equivalences: [], doubleVowelWords: [] })
    expect(noList('ātāhua', mi('ātaahua')).isRight).toBe(true)
  })
})

describe('te reo: macron errors', () => {
  it('missing macrons are a macron error, not correct', () => {
    const r = check('Tena koe', mi('Tēnā koe.'))
    expect(r.kind).toBe('macron-error')
    expect(r.isRight).toBe(false)
    expect(marked(r)).toBe('T[ē]n[ā] koe.')
  })

  it('highlights only the wrong vowel', () => {
    expect(marked(check('Tēna koe', mi('Tēnā koe.')))).toBe('Tēn[ā] koe.')
  })

  it('an extra macron is a macron error', () => {
    const r = check('Kia ōra', mi('Kia ora.'))
    expect(r.kind).toBe('macron-error')
    expect(marked(r)).toBe('Kia [o]ra.')
  })

  it('a macron on the wrong vowel is a macron error', () => {
    const r = check('Kō Hemi tōku ingoa', mi('Ko Hēmi tōku ingoa.'))
    expect(r.kind).toBe('macron-error')
    expect(marked(r)).toBe('K[o] H[ē]mi tōku ingoa.')
  })

  it('a half-converted doubled vowel is a macron error', () => {
    expect(check('kakaa', mi('kākā')).kind).toBe('macron-error')
  })

  it('distinguishes minimal pairs', () => {
    expect(check('keke', mi('kēkē')).kind).toBe('macron-error')
    expect(check('kēkē', mi('keke')).kind).toBe('macron-error')
    expect(check('wahine', mi('wāhine')).kind).toBe('macron-error')
  })

  it('reports the alternative it matched, when only an alternative fits', () => {
    const r = check('Ka kite ano', mi('Ka kite anō au i a koe.', ['Ka kite anō.']))
    expect(r.kind).toBe('macron-error')
    expect(r.expected).toBe('Ka kite anō.')
    expect(r.main).toBe('Ka kite anō au i a koe.')
    expect(marked(r)).toBe('Ka kite an[ō].')
  })

  it('a macron error alongside a wrong word is just wrong', () => {
    expect(check('Tena kōrua', mi('Tēnā koe.')).kind).toBe('wrong')
  })
})

describe('te reo: equivalences and alternatives', () => {
  it('ahau and au match each other', () => {
    expect(check('Ko Aroha au', mi('Ko Aroha ahau.')).kind).toBe('correct')
    expect(check('Ko Tama ahau', mi('Ko Tama au.')).kind).toBe('correct')
  })

  it('a sentence can opt out of the equivalence list', () => {
    expect(check('Ko Aroha au', mi('Ko Aroha ahau.', [], true)).kind).toBe('wrong')
    expect(check('Ko Aroha ahau', mi('Ko Aroha ahau.', [], true)).kind).toBe('correct')
  })

  it('equivalences never make a different word right', () => {
    expect(check('Ko Aroha koe', mi('Ko Aroha ahau.')).kind).toBe('wrong')
  })

  it('a listed alternative is correct, other form, and gives the main answer', () => {
    const r = check('Ka kite anō', mi('Ka kite anō au i a koe.', ['Ka kite anō.']))
    expect(r.kind).toBe('correct-other-form')
    expect(r.isRight).toBe(true)
    expect(r.main).toBe('Ka kite anō au i a koe.')
  })

  it('a macron error is found with the equivalence applied', () => {
    expect(check('Ko Aroha āu', mi('Ko Aroha ahau.')).kind).toBe('macron-error')
  })
})

describe('te reo: wrong answers', () => {
  it('has no typo allowance', () => {
    expect(check('Tēnā koa', mi('Tēnā koe.')).kind).toBe('wrong')
    expect(check('Kei te ngnge ahau', mi('Kei te ngenge ahau.')).kind).toBe('wrong')
  })

  it('highlights the words that differ', () => {
    expect(marked(check('Tēnā kōrua', mi('Tēnā koe.')))).toBe('Tēnā [koe].')
    expect(marked(check('Ko Mere tōku ingoa', mi('Ko Mere tōna ingoa.')))).toBe('Ko Mere [tōna] ingoa.')
  })

  it('word order matters', () => {
    const r = check('Hēmi ko tōku ingoa', mi('Ko Hēmi tōku ingoa.'))
    expect(r.kind).toBe('wrong')
    expect(r.highlights.length).toBe(1)
  })

  it('missing and extra words are wrong', () => {
    expect(marked(check('Ka kite au i a koe', mi('Ka kite anō au i a koe.')))).toBe('Ka kite [anō] au i a koe.')
    expect(check('Kia ora koutou e hoa', mi('Kia ora koutou.')).kind).toBe('wrong')
  })

  it('an empty answer is wrong and highlights everything', () => {
    const r = check('   ', mi('Tēnā koe.'))
    expect(r.kind).toBe('wrong')
    expect(marked(r)).toBe('[Tēnā] [koe].')
  })

  it('highlights cover a whole hyphenated place name word by word', () => {
    expect(marked(check('Nō Ōtautahi ahau', mi('Nō Te Whanganui-a-Tara ahau.')))).toBe(
      'Nō [Te] [Whanganui]-[a]-[Tara] ahau.',
    )
  })
})

describe('English answers', () => {
  it('accepts the main answer, ignoring case and punctuation', () => {
    expect(check('hello everyone', en('Hello, everyone.')).kind).toBe('correct')
  })

  it('accepts listed alternatives as correct, other form', () => {
    const r = check('Hi, everyone', en('Hello, everyone.', ['Hi, everyone.', 'Hello, all.']))
    expect(r.kind).toBe('correct-other-form')
    expect(r.main).toBe('Hello, everyone.')
  })

  it('treats contractions as their full forms', () => {
    expect(check('I am well', en("I'm well.")).kind).toBe('correct')
    expect(check("I'm well", en('I am well.')).kind).toBe('correct')
    expect(check('I’m well', en("I'm well.")).kind).toBe('correct')
    expect(check('What is your name', en('What is your name?')).kind).toBe('correct')
    expect(check("What's your name", en('What is your name?')).kind).toBe('correct')
    expect(check('She is happy', en("She's happy.")).kind).toBe('correct')
    expect(check('I will see you again', en("I'll see you again.")).kind).toBe('correct')
  })

  it('allows one typo in a word of five or more letters', () => {
    const r = check('I am hungy', en("I'm hungry."))
    expect(r.kind).toBe('correct')
    expect(r.typo).toBe(true)
    expect(check('I am hugnry', en("I'm hungry.")).typo).toBe(true)
  })

  it('a typo against an alternative is correct, other form', () => {
    const r = check('She is hapy', en('He/she is happy.', ['She is happy.']))
    expect(r.kind).toBe('correct-other-form')
    expect(r.typo).toBe(true)
  })

  it('allows no typo in short words', () => {
    expect(check('I am wel', en("I'm well.")).kind).toBe('wrong')
    expect(check('Who is he/sh', en('Who is he/she?')).kind).toBe('wrong')
  })

  it('allows only one typo in the whole answer', () => {
    expect(check('Gretings to yuo two', en('Greetings to you two.')).kind).toBe('wrong')
    expect(check('Greetngs to you twoo', en('Greetings to you two.')).kind).toBe('wrong')
  })

  it('makes a bracketed note optional', () => {
    expect(check('Greetings to you', en('Greetings to you (one person).')).kind).toBe('correct')
    expect(check('Greetings to you one person', en('Greetings to you (one person).')).kind).toBe('correct')
    expect(check('Goodbye', en('Goodbye (to someone leaving).')).kind).toBe('correct')
  })

  it('handles he/she', () => {
    expect(check('he/she is happy', en('He/she is happy.')).kind).toBe('correct')
  })

  it('does not apply te reo equivalences to English', () => {
    expect(check('Ko Aroha au', en('Ko Aroha ahau')).kind).toBe('wrong')
  })

  it('highlights the words that differ', () => {
    expect(marked(check('See you two later', en('See you two again.')))).toBe('See you two [again].')
  })
})

describe('editDistance', () => {
  it('counts insertions, deletions, substitutions and swaps as one', () => {
    expect(editDistance('hungry', 'hungry')).toBe(0)
    expect(editDistance('hungry', 'hungy')).toBe(1)
    expect(editDistance('hungry', 'hungryy')).toBe(1)
    expect(editDistance('hungry', 'hungri')).toBe(1)
    expect(editDistance('hungry', 'hugnry')).toBe(1)
    expect(editDistance('hungry', 'hngy')).toBe(2)
  })
})

// The real content: every answer the sheet gives must mark the way the spec says.
describe('the content sheet', () => {
  const all = sentences as Sentence[]
  const kupu = kupuFile as Kupu[]
  const lists = listsFile as Lists
  const real = createChecker({ equivalences: lists.equivalences, doubleVowelWords: lists.double_vowel_words })

  it('has content to test', () => {
    expect(all.length).toBeGreaterThan(0)
  })

  it.each(all.map((s) => [s.id, s] as const))('%s: main answer is correct', (_id, s) => {
    expect(real(s.maori, mi(s.maori, s.alternatives)).kind).toBe('correct')
    expect(real(s.english, en(s.english, s.english_alternatives)).kind).toBe('correct')
  })

  it.each(all.map((s) => [s.id, s] as const))('%s: alternatives are right', (_id, s) => {
    for (const alt of s.alternatives) expect(real(alt, mi(s.maori, s.alternatives)).isRight).toBe(true)
    for (const alt of s.english_alternatives) expect(real(alt, en(s.english, s.english_alternatives)).isRight).toBe(true)
  })

  it.each(all.filter((s) => s.maori !== stripMacrons(s.maori)).map((s) => [s.id, s] as const))(
    '%s: dropping every macron is a macron error',
    (_id, s) => {
      expect(real(stripMacrons(s.maori), mi(s.maori, s.alternatives)).kind).toBe('macron-error')
    },
  )

  it.each(kupu.filter((k) => k.maori !== stripMacrons(k.maori)).map((k) => [k.id, k] as const))(
    '%s: typing long vowels as double letters is correct',
    (_id, k) => {
      const doubled = k.maori.normalize('NFD').replace(/([aeiouAEIOU])̄/g, '$1$1')
      expect(real(doubled, mi(k.maori, k.alternatives)).kind).toBe('correct')
    },
  )
})
