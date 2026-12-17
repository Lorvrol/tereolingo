import path from 'node:path'
import { fileURLToPath } from 'node:url'
import readXlsxFile from 'read-excel-file/node'
import { describe, expect, it } from 'vitest'
import { buildContent, type AudioInventory, type Cell, type Sheet } from './build.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

// A tiny valid workbook. All te reo is taken from the content sheet.
function workbook(): Record<string, Cell[][]> {
  return {
    Sentences: [
      ['ID', 'Te reo', 'English', 'Status', 'Reviewer notes', "Claude's notes", 'Lesson', 'Pattern', 'Kupu', 'Gaps', 'Alternatives', 'English alternatives', 'Contrast set', 'Teaching note', 'Audio OK'],
      ['s-1.2-004', 'Tēnā koe.', 'Greetings to you (one person).', 'Reviewed', null, null, '1.2.2', 'greet-number', 'tēnā, koe', 'koe', null, 'Hello. | Thank you.', 'greet-number', null, false],
      ['s-1.2-005', 'Tēnā kōrua.', 'Greetings to you two.', 'Reviewed', null, null, '1.2.2', 'greet-number', 'tēnā, kōrua', 'kōrua', null, null, 'greet-number', null, false],
      ['s-1.4-002', 'Nō Tāmaki Makaurau ahau.', "I'm from Auckland.", 'Draft', null, 'CHECK: something', '1.4.1', 'no-place', 'nō, Tāmaki Makaurau, ahau', 'Tāmaki Makaurau', 'Nō Tāmaki Makaurau au.', null, null, null, true],
    ],
    Kupu: [
      ['ID', 'Te reo', 'English', 'Status', 'Reviewer notes', "Claude's notes", 'Lesson', 'Topic', 'Alternatives', 'Teaching note', 'Audio OK'],
      ['k-korua', 'kōrua', 'you (two people)', 'Reviewed', null, null, '1.2.2', 'pronouns', null, null, false],
      ['k-wai-water', 'wai', 'water', 'Reviewed', null, null, '1.2.2', 'food', null, null, false],
      ['k-wai-who', 'wai', 'who', 'Reviewed', null, null, '1.4.1', 'questions', null, null, false],
    ],
    'Minimal pairs': [
      ['ID', 'Short', 'Meaning', 'Long', 'Meaning (long)', 'Status', 'Reviewer notes', "Claude's notes", 'Audio OK'],
      ['mp-1', 'kaka', 'dress, garment', 'kākā', 'native forest parrot', 'Reviewed', null, null, false],
      ['mp-2', 'keke', 'cake', 'kēkē', 'armpit', 'Reviewed', null, null, false],
    ],
    Exchanges: [
      ['ID', 'Situation', 'Prompt', 'Accepted replies', 'Prompt ID', 'Reply IDs', 'Status', 'Reviewer notes'],
      ['x-1.2-002', 'One person greets you formally.', 'Tēnā koe.', 'Tēnā koe.', 's-1.2-004', 's-1.2-004', 'Reviewed', null],
    ],
    Lessons: [
      ['Lesson', 'Unit', 'Focus', 'New items'],
      ['1.1.6', 1.1, 'Long or short?', 'mp-1 to mp-2'],
      ['1.2.2', 1.2, 'Greeting one, two or many', 's-1.2-004 to s-1.2-005; kōrua, wai (water)'],
      ['1.4.1', 1.4, 'Where are you from?', 's-1.4-002; wai (who)'],
    ],
    Units: [
      ['Unit', 'Title (te reo)', 'Title (English)', 'Can-do goal', 'Culture note', 'Checkpoint prompts', 'Tikanga unit'],
      [1.1, 'Whakahua', 'Sounds', 'Pronounce every vowel', null, null, false],
      [1.2, 'Mihi', 'Greetings', 'Greet people', null, 'Greet one person · Greet two people', false],
      [1.4, 'Nō hea koe?', "Where I'm from", 'Say where you are from', null, null, false],
    ],
    'Sets and lists': [
      ['Contrast sets', null, null],
      ['Set', 'Members', 'Tests'],
      ['greet-number', 'koe · kōrua · koutou', 'One, two, or three or more people'],
      ['pronoun-sg', 'ahau / au · koe · ia', 'I, you, he or she'],
      ['minimal-pairs', 'Each pair on the Minimal pairs tab', 'Short or long vowel'],
      [null, null, null],
      ['Lists', null, null],
      ['List', 'Entries', 'Used for'],
      ['Equivalences', 'ahau = au', ''],
      ['Double-vowel words', 'whakaahua, ātaahua', ''],
    ],
  }
}

function build(edit?: (wb: Record<string, Cell[][]>) => void, audio?: AudioInventory) {
  const wb = workbook()
  edit?.(wb)
  const sheets: Sheet[] = Object.entries(wb).map(([name, rows]) => ({ name, rows }))
  return buildContent(sheets, audio)
}

const messages = (issues: { message: string }[]) => issues.map((i) => i.message).join('\n')

describe('buildContent: a valid workbook', () => {
  const { content, errors, itemsCsv } = build()

  it('has no errors', () => {
    expect(messages(errors)).toBe('')
  })

  it('splits lists and keeps te reo as written', () => {
    const s = content.sentences.find((x) => x.id === 's-1.4-002')!
    expect(s.unit).toBe('1.4')
    expect(s.kupu).toEqual(['nō', 'Tāmaki Makaurau', 'ahau'])
    expect(s.alternatives).toEqual(['Nō Tāmaki Makaurau au.'])
    expect(s.chunks).toEqual(['Tāmaki Makaurau'])
    expect(s.status).toBe('draft')
    // Marked Audio OK in the sheet, but there's no clip yet, so it doesn't play.
    expect(s.audio_ok).toBe(false)
    expect(s.audio).toBe('audio/s-1.4-002.mp3')
    const t = content.sentences.find((x) => x.id === 's-1.2-004')!
    expect(t.english_alternatives).toEqual(['Hello.', 'Thank you.'])
    expect(t.contrast_set).toBe('greet-number')
  })

  it('resolves lesson items: ranges, kupu by te reo, and hints for words spelled alike', () => {
    expect(content.lessons.map((l) => [l.id, l.new_items])).toEqual([
      ['1.1.6', ['mp-1', 'mp-2']],
      ['1.2.2', ['s-1.2-004', 's-1.2-005', 'k-korua', 'k-wai-water']],
      ['1.4.1', ['s-1.4-002', 'k-wai-who']],
    ])
  })

  it('builds units with their lessons and checkpoint prompts', () => {
    const unit = content.units.find((u) => u.id === '1.2')!
    expect(unit.stage).toBe(1)
    expect(unit.lessons).toEqual(['1.2.2'])
    expect(unit.checkpoint_prompts.map((p) => p.prompt)).toEqual(['Greet one person', 'Greet two people'])
  })

  it('reads contrast sets and lists', () => {
    expect(content.contrast_sets.find((s) => s.id === 'pronoun-sg')!.members).toEqual([['ahau', 'au'], ['koe'], ['ia']])
    expect(content.contrast_sets.find((s) => s.id === 'minimal-pairs')!.source).toBe('minimal_pairs')
    expect(content.lists).toEqual({ equivalences: [['ahau', 'au']], double_vowel_words: ['whakaahua', 'ātaahua'] })
  })

  it('gives minimal pairs their unit and audio ids', () => {
    const pair = content.minimal_pairs[0]
    expect(pair.unit).toBe('1.1')
    expect(pair.short).toMatchObject({ id: 'mp-1-short', maori: 'kaka', audio: 'audio/mp-1-short.mp3' })
    expect(pair.long.maori).toBe('kākā')
  })

  it('writes items.csv for the audio generator', () => {
    const lines = itemsCsv.trim().split('\n')
    expect(lines[0]).toBe('id,text,say_as')
    expect(lines).toContain('s-1.2-004,Tēnā koe.,')
    expect(lines).toContain('mp-1-long,kākā,')
    expect(lines.length).toBe(1 + 3 + 3 + 4)
  })

  it('flags a CHECK note only on reviewed or verified items', () => {
    const { warnings } = build((wb) => {
      wb.Sentences[3][3] = 'Reviewed'
    })
    expect(messages(warnings)).toContain("s-1.4-002 is reviewed, but Claude's note still says: CHECK: something")
    expect(messages(build().warnings)).not.toContain('CHECK')
  })
})

describe('buildContent: errors fail the import with a row number', () => {
  function errorsAfter(edit: (wb: Record<string, Cell[][]>) => void) {
    return build(edit).errors
  }

  it('a macron typed as a combining mark (not NFC)', () => {
    const errors = errorsAfter((wb) => {
      wb.Sentences[1][1] = 'Tēnā koe.'
    })
    expect(errors[0]).toMatchObject({ tab: 'Sentences', row: 2 })
    expect(errors[0].message).toContain('NFC')
  })

  it('an accent that is not a macron', () => {
    const errors = errorsAfter((wb) => {
      wb.Kupu[1][1] = 'körua'
    })
    expect(messages(errors)).toContain('"ö", which isn\'t a macron vowel')
  })

  it('a duplicate id', () => {
    const errors = errorsAfter((wb) => {
      wb.Sentences[2][0] = 's-1.2-004'
    })
    expect(messages(errors)).toContain('Id s-1.2-004 is used twice (also Sentences row 2)')
  })

  it('a lesson that does not exist', () => {
    const errors = errorsAfter((wb) => {
      wb.Kupu[1][6] = '9.9.9'
    })
    expect(errors).toContainEqual({ tab: 'Kupu', row: 2, message: "Lesson 9.9.9 isn't on the Lessons tab." })
  })

  it('a lesson item that does not exist, in a range or on its own', () => {
    const errors = errorsAfter((wb) => {
      wb.Lessons[2][3] = 's-1.2-004 to s-1.2-006; k-nothing; pāpā'
    })
    const text = messages(errors)
    expect(text).toContain('includes s-1.2-006, which doesn\'t exist')
    expect(text).toContain("Item k-nothing doesn't exist")
    expect(text).toContain('"pāpā" isn\'t a kupu')
  })

  it('a kupu spelled like another, without a hint', () => {
    const errors = errorsAfter((wb) => {
      wb.Lessons[2][3] = 's-1.2-004; wai'
    })
    expect(messages(errors)).toContain('"wai" could be k-wai-water or k-wai-who')
  })

  it('a gap that is not in the sentence', () => {
    const errors = errorsAfter((wb) => {
      wb.Sentences[1][9] = 'kōrua'
    })
    expect(messages(errors)).toContain('Gap "kōrua" isn\'t in "Tēnā koe."')
  })

  it('a contrast set that does not exist', () => {
    const errors = errorsAfter((wb) => {
      wb.Sentences[1][12] = 'nothing'
    })
    expect(messages(errors)).toContain('Contrast set "nothing" isn\'t on the Sets and lists tab')
  })

  it('an exchange whose replies do not match its reply ids', () => {
    const errors = errorsAfter((wb) => {
      wb.Exchanges[1][3] = 'Tēnā kōrua.'
      wb.Exchanges[1][5] = 's-1.2-004, s-1.2-999'
    })
    const text = messages(errors)
    expect(text).toContain('Reply ID s-1.2-999 isn\'t on the Sentences tab')
    expect(text).toContain('Accepted reply "Tēnā kōrua." isn\'t any of the reply sentences')
  })

  it('an unknown status', () => {
    const errors = errorsAfter((wb) => {
      wb.Sentences[1][3] = 'Done'
    })
    expect(messages(errors)).toContain('Status "Done" should be one of')
  })

  it('a unit number that hides 1.10 as 1.1', () => {
    const errors = errorsAfter((wb) => {
      wb.Lessons.push(['1.10.1', 1.1, 'Later', 'kōrua'])
    })
    expect(messages(errors)).toContain('format the Unit column as text')
  })

  it('a missing column', () => {
    const errors = errorsAfter((wb) => {
      wb.Kupu[0][7] = 'Subject'
    })
    expect(errors).toContainEqual({ tab: 'Kupu', row: 1, message: 'Missing column(s): Topic.' })
  })

  it('an equivalence that is not a single word', () => {
    const errors = errorsAfter((wb) => {
      wb['Sets and lists'][8][1] = 'ahau = au · tēnā koe = kia ora'
    })
    expect(messages(errors)).toContain('Equivalence "tēnā koe" should be a single word')
  })
})

describe('buildContent: audio files', () => {
  const log = (id: string, spoken_text: string, audio_source = 'elevenlabs') => ({ id, spoken_text, audio_source })
  // In the workbook, s-1.2-004 is not Audio OK and s-1.4-002 is.

  it('with no audio, nothing plays', () => {
    const { content } = build()
    expect(content.sentences.every((s) => !s.has_audio && !s.audio_ok)).toBe(true)
  })

  it('a clip that is present but not yet approved is waiting for a listen', () => {
    const { content, warnings } = build(undefined, {
      files: new Set(['s-1.2-004.mp3']),
      log: [log('s-1.2-004', 'Tēnā koe.')],
    })
    const s = content.sentences.find((x) => x.id === 's-1.2-004')!
    expect(s).toMatchObject({ has_audio: true, audio_ok: false, audio_source: 'elevenlabs' })
    expect(messages(warnings)).not.toContain('s-1.2-004')
  })

  it('a present, approved clip plays', () => {
    const { content } = build(undefined, {
      files: new Set(['s-1.4-002.mp3']),
      log: [log('s-1.4-002', 'Nō Tāmaki Makaurau ahau.')],
    })
    expect(content.sentences.find((x) => x.id === 's-1.4-002')).toMatchObject({ has_audio: true, audio_ok: true })
  })

  it('an approved clip whose file is missing does not play', () => {
    const { content, warnings } = build()
    expect(content.sentences.find((x) => x.id === 's-1.4-002')!.audio_ok).toBe(false)
    expect(messages(warnings)).toContain('s-1.4-002 is marked Audio OK, but public/audio/s-1.4-002.mp3 is missing')
  })

  it('a clip made before the text changed is out of date', () => {
    const { content, warnings } = build(undefined, {
      files: new Set(['s-1.4-002.mp3']),
      log: [log('s-1.4-002', 'Nō Tāmaki Makaurau au.')],
    })
    expect(content.sentences.find((x) => x.id === 's-1.4-002')).toMatchObject({ has_audio: false, audio_ok: false })
    expect(messages(warnings)).toContain('Regenerate it with --only s-1.4-002 --force')
  })

  it('compares against say_as when there is one, and uses the latest log line', () => {
    const { content } = build(
      (wb) => {
        wb.Sentences[0].push('Say as')
        wb.Sentences[3].push('Nō Tāmaki Makaurau ahau')
      },
      {
        files: new Set(['s-1.4-002.mp3']),
        log: [log('s-1.4-002', 'Nō Tāmaki Makaurau ahau.'), log('s-1.4-002', 'Nō Tāmaki Makaurau ahau')],
      },
    )
    expect(content.sentences.find((x) => x.id === 's-1.4-002')).toMatchObject({ say_as: 'Nō Tāmaki Makaurau ahau', audio_ok: true })
  })

  it('a file with no log line plays, with its source unknown', () => {
    const { content, warnings } = build(undefined, { files: new Set(['s-1.4-002.mp3']), log: [] })
    expect(content.sentences.find((x) => x.id === 's-1.4-002')).toMatchObject({ audio_ok: true, audio_source: null })
    expect(messages(warnings)).toContain('has no line in audio_log.csv')
  })

  it('a minimal pair needs both clips', () => {
    const approve = (wb: Record<string, Cell[][]>) => {
      wb['Minimal pairs'][1][8] = true
    }
    const one = build(approve, { files: new Set(['mp-1-short.mp3']), log: [log('mp-1-short', 'kaka')] })
    expect(one.content.minimal_pairs[0]).toMatchObject({ audio_ok: false, short: { has_audio: true }, long: { has_audio: false } })
    const both = build(approve, {
      files: new Set(['mp-1-short.mp3', 'mp-1-long.mp3']),
      log: [log('mp-1-short', 'kaka'), log('mp-1-long', 'kākā')],
    })
    expect(both.content.minimal_pairs[0].audio_ok).toBe(true)
  })
})

describe('the real content sheet', () => {
  it('imports without errors', async () => {
    const raw = await readXlsxFile(path.join(root, 'content', 'te-reo-lingo-content.xlsx'))
    const result = buildContent(raw.map((s) => ({ name: s.sheet, rows: s.data })))
    expect(messages(result.errors)).toBe('')
    expect(result.content.sentences.length).toBeGreaterThan(0)
  })
})
