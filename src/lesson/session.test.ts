import { describe, expect, it } from 'vitest'
import type { Exercise } from './exercises.ts'
import { MAX_MISSES, REQUEUE_GAP, advance, current, isFinished, recordAnswer, startSession, summarise } from './session.ts'

// Session logic doesn't look inside exercises, so plain stand-ins are enough.
function fake(key: string, copy = 0): Exercise {
  return {
    kind: 'listen-pick',
    uid: `${key}#${copy}`,
    key,
    targets: [key],
    unit: '1.3',
    sentenceId: key,
    mode: 'read',
    options: [],
  }
}

let copies = 0
const rebuild = (ex: Exercise) => fake(ex.key, ++copies)
const keys = (s: ReturnType<typeof startSession>) => s.queue.map((e) => e.key)

function answer(state: ReturnType<typeof startSession>, right: boolean) {
  const r = recordAnswer(state, { right }, rebuild)
  return { state: advance(r.state), after: r.after }
}

describe('lesson session', () => {
  it('runs through the queue when everything is right', () => {
    let s = startSession(['a', 'b', 'c'].map((k) => fake(k)))
    for (let i = 0; i < 3; i++) {
      const r = answer(s, true)
      expect(r.after).toBe('done')
      s = r.state
    }
    expect(isFinished(s)).toBe(true)
    expect(summarise(s)).toEqual({ exercises: 3, rightFirstTime: 3, macronErrors: 0, flagged: [] })
  })

  it('brings a mistake back at least three exercises on', () => {
    let s = startSession(['a', 'b', 'c', 'd', 'e'].map((k) => fake(k)))
    const r = answer(s, false)
    expect(r.after).toBe('comes-back')
    s = r.state
    expect(REQUEUE_GAP).toBe(3)
    expect(keys(s)).toEqual(['a', 'b', 'c', 'a', 'd', 'e'])
    expect(current(s)?.key).toBe('b')
    expect(current(s)?.uid).toBe('b#0')
    expect(s.queue[3].uid).not.toBe('a#0')
  })

  it('puts it at the end when fewer exercises are left', () => {
    let s = startSession(['a', 'b'].map((k) => fake(k)))
    s = answer(s, true).state
    s = answer(s, false).state
    expect(keys(s)).toEqual(['a', 'b', 'b'])
    expect(isFinished(s)).toBe(false)
  })

  it('brings a mistake back at most twice, then flags it for early review', () => {
    let s = startSession([fake('a')])
    const afters: string[] = []
    while (!isFinished(s)) {
      const r = answer(s, false)
      afters.push(r.after)
      s = r.state
    }
    expect(MAX_MISSES).toBe(3)
    expect(afters).toEqual(['comes-back', 'comes-back', 'early-review'])
    expect(s.flagged).toEqual(['a'])
    expect(summarise(s)).toMatchObject({ exercises: 1, rightFirstTime: 0, flagged: ['a'] })
  })

  it('ends once the re-queued copy is answered right', () => {
    let s = startSession([fake('a')])
    s = answer(s, false).state
    s = answer(s, true).state
    expect(isFinished(s)).toBe(true)
    // Put right later, but not right first time.
    expect(summarise(s).rightFirstTime).toBe(0)
  })

  it('counts macron errors', () => {
    const s = startSession([fake('a')])
    const r = recordAnswer(s, { right: false, result: 'macron-error' }, rebuild)
    expect(summarise(r.state).macronErrors).toBe(1)
  })

  it('passes the missed kupu to the rebuild', () => {
    const seen: string[][] = []
    const s = startSession([fake('a')])
    recordAnswer(s, { right: false, missed: ['k-to'] }, (ex, missed) => {
      seen.push(missed)
      return fake(ex.key, 1)
    })
    expect(seen).toEqual([['k-to']])
  })
})
