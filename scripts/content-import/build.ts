// Turns the content sheet's tabs into the app's JSON content, and checks it.
// Pure: no file access, so it can be tested. scripts/import-content.ts does the I/O.
//
// Problems that would break the app are errors (the import fails). Things a reviewer
// should look at, but that don't break anything, are warnings.

import {
  AUDIO_SOURCES,
  STATUSES,
  type AudioSource,
  type ContentFiles,
  type ContrastSet,
  type Exchange,
  type Kupu,
  type Lesson,
  type Lists,
  type MinimalPair,
  type Sentence,
  type Status,
  type Unit,
} from '../../src/content/types.ts'
import { containsWords, letterProblems, nfc, words } from '../../src/lib/text.ts'

export type Cell = string | number | boolean | Date | null | undefined

export interface Sheet {
  name: string
  rows: Cell[][]
}

export interface Issue {
  tab: string
  /** Spreadsheet row number (1 = header), or null for the whole tab. */
  row: number | null
  message: string
}

/** What is in public/audio/: the clip files and the generator's log (audio_log.csv). */
export interface AudioInventory {
  /** File names, e.g. "s-1.3-001.mp3". */
  files: ReadonlySet<string>
  log: readonly AudioLogEntry[]
}

export interface AudioLogEntry {
  id: string
  spoken_text: string
  audio_source: string
  model?: string
  voice_id?: string
}

export const NO_AUDIO: AudioInventory = { files: new Set(), log: [] }

export interface BuildResult {
  content: ContentFiles
  /** tools/items.csv for the audio generator: id, text, say_as. */
  itemsCsv: string
  errors: Issue[]
  warnings: Issue[]
}

const TAB = {
  sentences: 'Sentences',
  kupu: 'Kupu',
  pairs: 'Minimal pairs',
  exchanges: 'Exchanges',
  lessons: 'Lessons',
  units: 'Units',
  sets: 'Sets and lists',
} as const

interface Row {
  row: number
  get(column: string): Cell
}

export function buildContent(sheets: Sheet[], audio: AudioInventory = NO_AUDIO): BuildResult {
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const error = (tab: string, row: number | null, message: string) => errors.push({ tab, row, message })
  const warn = (tab: string, row: number | null, message: string) => warnings.push({ tab, row, message })

  // ---- Audio files ----------------------------------------------------------

  // The latest log line for each id wins (a clip regenerated with --force logs again).
  const logById = new Map<string, AudioLogEntry>()
  for (const entry of audio.log) logById.set(entry.id, entry)

  /**
   * Whether an item's clip can be used. A clip made before the text (or say_as) changed
   * is out of date: it says the old words, so it isn't used until it's regenerated.
   */
  function clip(tab: string, row: number, id: string, text: string, sayAs: string | null, approved: boolean) {
    const file = `${id}.mp3`
    const exists = audio.files.has(file)
    const entry = logById.get(id)
    const spoken = nfc(sayAs ?? text)
    const stale = exists && entry !== undefined && nfc(entry.spoken_text) !== spoken
    const hasAudio = exists && !stale
    if (stale) {
      warn(tab, row, `${id}: the clip says "${entry!.spoken_text}", but the text is now "${spoken}". Regenerate it with --only ${id} --force.`)
    }
    if (approved && !exists) warn(tab, row, `${id} is marked Audio OK, but public/audio/${file} is missing.`)
    if (exists && !entry) warn(tab, row, `public/audio/${file} has no line in audio_log.csv, so its source is unknown.`)
    let source: AudioSource | null = null
    if (hasAudio && entry) {
      if ((AUDIO_SOURCES as readonly string[]).includes(entry.audio_source)) source = entry.audio_source as AudioSource
      else warn(tab, row, `${id}: audio_source "${entry.audio_source}" in audio_log.csv should be one of ${AUDIO_SOURCES.join(', ')}.`)
    }
    return { audio: `audio/${file}`, audio_source: source, has_audio: hasAudio, audio_ok: approved && hasAudio }
  }

  // ---- Reading cells -------------------------------------------------------

  function table(tab: string, required: string[], optional: string[] = []): Row[] {
    const sheet = sheets.find((s) => s.name === tab)
    if (!sheet) {
      error(tab, null, `Tab "${tab}" is missing from the workbook.`)
      return []
    }
    const header = (sheet.rows[0] ?? []).map((c) => text(c))
    const index = new Map<string, number>()
    header.forEach((h, i) => h && index.set(h, i))
    const missing = required.filter((c) => !index.has(c))
    if (missing.length) {
      error(tab, 1, `Missing column(s): ${missing.join(', ')}.`)
      return []
    }
    const known = new Set([...required, ...optional])
    for (const h of header) if (h && !known.has(h)) warn(tab, 1, `Column "${h}" isn't used by the app.`)
    const rows: Row[] = []
    sheet.rows.slice(1).forEach((cells, i) => {
      if (cells.every((c) => text(c) === '')) return
      rows.push({ row: i + 2, get: (column) => (index.has(column) ? cells[index.get(column)!] : null) })
    })
    return rows
  }

  /** A te reo cell: must be NFC and use the Māori alphabet. */
  function reo(tab: string, row: number, column: string, value: string): string {
    if (value !== nfc(value)) {
      error(tab, row, `${column} "${value}" isn't in Unicode NFC: a macron was probably typed as a separate mark. Retype the vowel as ā ē ī ō ū.`)
    }
    for (const p of letterProblems(value)) {
      const where = `${column} "${value}" has "${p.char}"`
      if (p.kind === 'odd-diacritic') error(tab, row, `${where}, which isn't a macron vowel.`)
      else warn(tab, row, `${where}, which isn't in the Māori alphabet. Fine for a loan word; otherwise a typo?`)
    }
    return nfc(value)
  }

  function reoList(tab: string, row: number, column: string, values: string[]): string[] {
    return values.map((v) => reo(tab, row, column, v))
  }

  function required(tab: string, r: Row, column: string): string {
    const value = text(r.get(column))
    if (!value) error(tab, r.row, `${column} is empty.`)
    return value
  }

  function status(tab: string, r: Row): Status {
    const raw = text(r.get('Status'))
    const value = raw.toLowerCase() as Status
    if (!STATUSES.includes(value)) {
      error(tab, r.row, `Status "${raw}" should be one of Draft, Auto-checked, Reviewed, Verified.`)
      return 'draft'
    }
    return value
  }

  function flag(tab: string, r: Row, id: string, itemStatus: Status) {
    const note = text(r.get("Claude's notes"))
    if (/^CHECK\b/i.test(note) && (itemStatus === 'reviewed' || itemStatus === 'verified')) {
      warn(tab, r.row, `${id} is ${itemStatus}, but Claude's note still says: ${note}`)
    }
  }

  function bool(tab: string, r: Row, column: string): boolean {
    const v = r.get(column)
    if (v === null || v === undefined || v === '') return false
    if (typeof v === 'boolean') return v
    const s = text(v).toLowerCase()
    if (['true', 'yes', 'y', '1'].includes(s)) return true
    if (['false', 'no', 'n', '0'].includes(s)) return false
    error(tab, r.row, `${column} "${text(v)}" should be TRUE or FALSE.`)
    return false
  }

  // ---- Ids -----------------------------------------------------------------

  const idRows = new Map<string, string>()
  function claimId(tab: string, row: number, id: string) {
    const prev = idRows.get(id)
    if (prev) error(tab, row, `Id ${id} is used twice (also ${prev}).`)
    else idRows.set(id, `${tab} row ${row}`)
  }

  // ---- Lessons and units (read first: everything else points at them) -----

  const lessonRows = table(TAB.lessons, ['Lesson', 'Unit', 'Focus', 'New items'])
  const lessonIds = new Set<string>()
  for (const r of lessonRows) {
    const id = required(TAB.lessons, r, 'Lesson')
    if (!id) continue
    if (!/^\d+\.\d+\.\d+$/.test(id)) error(TAB.lessons, r.row, `Lesson id "${id}" should look like 1.3.1.`)
    if (lessonIds.has(id)) error(TAB.lessons, r.row, `Lesson ${id} is listed twice.`)
    lessonIds.add(id)
    const unitCell = r.get('Unit')
    const fromId = unitOfLesson(id)
    if (unitId(unitCell) !== fromId) {
      const hint = typeof unitCell === 'number' ? ' (The cell is a number, so 1.10 reads as 1.1: format the Unit column as text.)' : ''
      error(TAB.lessons, r.row, `Lesson ${id} says unit ${unitId(unitCell)}, but its id says ${fromId}.${hint}`)
    }
  }

  function lessonOf(tab: string, r: Row): string {
    const lesson = required(tab, r, 'Lesson')
    if (lesson && !lessonIds.has(lesson)) error(tab, r.row, `Lesson ${lesson} isn't on the Lessons tab.`)
    return lesson
  }

  // ---- Sets and lists ------------------------------------------------------

  const { setRows, listRows } = readSetsTab(sheets.find((s) => s.name === TAB.sets), (row, m) => error(TAB.sets, row, m))
  const contrastSets: ContrastSet[] = []
  for (const { row, cells } of setRows) {
    const id = text(cells[0])
    const membersText = text(cells[1])
    const tests = text(cells[2])
    if (contrastSets.some((s) => s.id === id)) error(TAB.sets, row, `Contrast set ${id} is listed twice.`)
    if (!membersText.includes('·') && /minimal pairs/i.test(membersText)) {
      contrastSets.push({ id, members: [], tests, source: 'minimal_pairs' })
      continue
    }
    const members = split(membersText, /\s*·\s*/).map((m) => reoList(TAB.sets, row, `Set ${id}`, split(m, /\s*\/\s*/)))
    if (members.length < 2) error(TAB.sets, row, `Contrast set ${id} needs at least two members, separated by ·`)
    contrastSets.push({ id, members, tests, source: null })
  }

  const lists: Lists = { equivalences: [], double_vowel_words: [] }
  for (const { row, cells } of listRows) {
    const name = text(cells[0])
    const entries = text(cells[1])
    if (/^equivalences?$/i.test(name)) {
      for (const entry of split(entries, /\s*[·;]\s*/)) {
        const group = reoList(TAB.sets, row, 'Equivalences', split(entry, /\s*=\s*/))
        if (group.length < 2) error(TAB.sets, row, `Equivalence "${entry}" should look like ahau = au.`)
        for (const w of group) {
          if (words(w).length !== 1) error(TAB.sets, row, `Equivalence "${w}" should be a single word.`)
        }
        lists.equivalences.push(group)
      }
    } else if (/^double-vowel words$/i.test(name)) {
      lists.double_vowel_words.push(...reoList(TAB.sets, row, 'Double-vowel words', split(entries, /\s*,\s*/)))
    } else {
      warn(TAB.sets, row, `List "${name}" isn't one the app knows (Equivalences, Double-vowel words).`)
    }
  }
  const setIds = new Set(contrastSets.map((s) => s.id))

  function contrastSet(tab: string, r: Row): string | null {
    const id = text(r.get('Contrast set')) || null
    if (id && !setIds.has(id)) error(tab, r.row, `Contrast set "${id}" isn't on the Sets and lists tab.`)
    return id
  }

  // ---- Sentences -----------------------------------------------------------

  const S = TAB.sentences
  const sentences: Sentence[] = []
  const sentenceRows = new Map<string, number>()
  for (const r of table(S, ['ID', 'Te reo', 'English', 'Status', 'Lesson', 'Pattern', 'Kupu', 'Gaps', 'Alternatives', 'English alternatives', 'Contrast set', 'Teaching note', 'Audio OK'], ['Reviewer notes', "Claude's notes", 'Say as', 'Chunks'])) {
    const id = required(S, r, 'ID')
    if (!id) continue
    if (!id.startsWith('s-')) error(S, r.row, `Sentence id ${id} should start with s-.`)
    claimId(S, r.row, id)
    sentenceRows.set(id, r.row)
    const maori = reo(S, r.row, 'Te reo', required(S, r, 'Te reo'))
    const lesson = lessonOf(S, r)
    const unit = lesson ? unitOfLesson(lesson) : ''
    const idUnit = /^s-(\d+\.\d+)-/.exec(id)?.[1]
    if (idUnit && unit && idUnit !== unit) warn(S, r.row, `${id} is in lesson ${lesson} (unit ${unit}), but its id says unit ${idUnit}.`)

    const kupu = reoList(S, r.row, 'Kupu', split(text(r.get('Kupu')), /\s*,\s*/))
    for (const k of kupu) if (!containsWords(maori, k)) warn(S, r.row, `Kupu "${k}" isn't in "${maori}".`)
    const gaps = reoList(S, r.row, 'Gaps', split(text(r.get('Gaps')), /\s*,\s*/))
    for (const g of gaps) if (!containsWords(maori, g)) error(S, r.row, `Gap "${g}" isn't in "${maori}", so Fill the gap can't blank it.`)
    const extraChunks = reoList(S, r.row, 'Chunks', split(text(r.get('Chunks')), /\s*,\s*/))
    for (const c of extraChunks) if (!containsWords(maori, c)) error(S, r.row, `Chunk "${c}" isn't in "${maori}".`)
    const chunks = unique([...kupu.filter((k) => words(k).length > 1), ...extraChunks])

    const itemStatus = status(S, r)
    flag(S, r, id, itemStatus)
    const spokenAs = sayAs(S, r)
    sentences.push({
      id,
      unit,
      lesson,
      maori,
      english: required(S, r, 'English'),
      pattern: required(S, r, 'Pattern'),
      kupu,
      gaps,
      alternatives: reoList(S, r.row, 'Alternatives', split(text(r.get('Alternatives')), /\s*\|\s*/)),
      english_alternatives: split(text(r.get('English alternatives')), /\s*\|\s*/),
      chunks,
      contrast_set: contrastSet(S, r),
      say_as: spokenAs,
      ...clip(S, r.row, id, maori, spokenAs, bool(S, r, 'Audio OK')),
      status: itemStatus,
      note: text(r.get('Teaching note')) || null,
    })
  }

  function sayAs(tab: string, r: Row): string | null {
    const value = text(r.get('Say as'))
    return value ? reo(tab, r.row, 'Say as', value) : null
  }

  // ---- Kupu ----------------------------------------------------------------

  const K = TAB.kupu
  const kupu: Kupu[] = []
  for (const r of table(K, ['ID', 'Te reo', 'English', 'Status', 'Lesson', 'Topic', 'Alternatives', 'Teaching note', 'Audio OK'], ['Reviewer notes', "Claude's notes", 'Say as'])) {
    const id = required(K, r, 'ID')
    if (!id) continue
    if (!id.startsWith('k-')) error(K, r.row, `Kupu id ${id} should start with k-.`)
    claimId(K, r.row, id)
    const lesson = lessonOf(K, r)
    const itemStatus = status(K, r)
    flag(K, r, id, itemStatus)
    const maori = reo(K, r.row, 'Te reo', required(K, r, 'Te reo'))
    const spokenAs = sayAs(K, r)
    kupu.push({
      id,
      unit: lesson ? unitOfLesson(lesson) : '',
      lesson,
      maori,
      english: required(K, r, 'English'),
      topic: required(K, r, 'Topic'),
      alternatives: reoList(K, r.row, 'Alternatives', split(text(r.get('Alternatives')), /\s*\|\s*/)),
      say_as: spokenAs,
      ...clip(K, r.row, id, maori, spokenAs, bool(K, r, 'Audio OK')),
      status: itemStatus,
      note: text(r.get('Teaching note')) || null,
    })
  }

  // ---- Minimal pairs -------------------------------------------------------

  const P = TAB.pairs
  const pairs: MinimalPair[] = []
  for (const r of table(P, ['ID', 'Short', 'Meaning', 'Long', 'Meaning (long)', 'Status', 'Audio OK'], ['Reviewer notes', "Claude's notes", 'Say as (short)', 'Say as (long)'])) {
    const id = required(P, r, 'ID')
    if (!id) continue
    if (!id.startsWith('mp-')) error(P, r.row, `Minimal pair id ${id} should start with mp-.`)
    claimId(P, r.row, id)
    claimId(P, r.row, `${id}-short`)
    claimId(P, r.row, `${id}-long`)
    const approved = bool(P, r, 'Audio OK')
    const word = (suffix: 'short' | 'long', column: string, meaning: string, sayAsColumn: string) => {
      const wordId = `${id}-${suffix}`
      const maori = reo(P, r.row, column, required(P, r, column))
      const spokenAs = text(r.get(sayAsColumn)) ? reo(P, r.row, sayAsColumn, text(r.get(sayAsColumn))) : null
      const { audio_ok: _unused, ...state } = clip(P, r.row, wordId, maori, spokenAs, approved)
      return { id: wordId, maori, english: required(P, r, meaning), say_as: spokenAs, ...state }
    }
    const itemStatus = status(P, r)
    flag(P, r, id, itemStatus)
    const short = word('short', 'Short', 'Meaning', 'Say as (short)')
    const long = word('long', 'Long', 'Meaning (long)', 'Say as (long)')
    pairs.push({
      id,
      unit: '',
      short,
      long,
      status: itemStatus,
      // Sound check needs both clips: one Audio OK covers the pair.
      audio_ok: approved && short.has_audio && long.has_audio,
    })
  }

  // ---- Exchanges -----------------------------------------------------------

  const X = TAB.exchanges
  const sentenceById = new Map(sentences.map((s) => [s.id, s]))
  const exchanges: Exchange[] = []
  for (const r of table(X, ['ID', 'Situation', 'Prompt', 'Accepted replies', 'Prompt ID', 'Reply IDs', 'Status'], ['Reviewer notes', "Claude's notes"])) {
    const id = required(X, r, 'ID')
    if (!id) continue
    if (!id.startsWith('x-')) error(X, r.row, `Exchange id ${id} should start with x-.`)
    claimId(X, r.row, id)
    const promptId = required(X, r, 'Prompt ID')
    const replyIds = split(text(r.get('Reply IDs')), /\s*,\s*/)
    if (!replyIds.length) error(X, r.row, 'Reply IDs is empty.')
    const prompt = sentenceById.get(promptId)
    if (promptId && !prompt) error(X, r.row, `Prompt ID ${promptId} isn't on the Sentences tab.`)
    const promptText = reo(X, r.row, 'Prompt', required(X, r, 'Prompt'))
    if (prompt && !sameWords(prompt.maori, promptText)) {
      error(X, r.row, `Prompt "${promptText}" doesn't match ${promptId} ("${prompt.maori}").`)
    }
    const replies = replyIds.map((rid) => {
      const s = sentenceById.get(rid)
      if (!s) error(X, r.row, `Reply ID ${rid} isn't on the Sentences tab.`)
      return s
    })
    for (const accepted of reoList(X, r.row, 'Accepted replies', split(text(r.get('Accepted replies')), /\s*\|\s*/))) {
      const found = replies.some((s) => s && [s.maori, ...s.alternatives].some((t) => sameWords(t, accepted)))
      if (!found) error(X, r.row, `Accepted reply "${accepted}" isn't any of the reply sentences (${replyIds.join(', ')}) or their alternatives.`)
    }
    const itemStatus = status(X, r)
    flag(X, r, id, itemStatus)
    exchanges.push({
      id,
      unit: prompt?.unit ?? '',
      situation: required(X, r, 'Situation'),
      prompt_id: promptId,
      reply_ids: replyIds,
      status: itemStatus,
    })
  }

  // ---- Lesson items --------------------------------------------------------

  const itemIds = new Set([...sentences, ...kupu, ...pairs].map((i) => i.id))
  const itemLesson = new Map<string, string>([...sentences, ...kupu].map((i) => [i.id, i.lesson]))
  const lessons: Lesson[] = []
  const listedIn = new Map<string, string>()
  for (const r of lessonRows) {
    const id = text(r.get('Lesson'))
    if (!id) continue
    const items: string[] = []
    for (const entry of split(text(r.get('New items')), /\s*[;,]\s*/)) {
      for (const itemId of resolveEntry(nfc(entry), r.row)) {
        if (items.includes(itemId)) {
          warn(TAB.lessons, r.row, `${itemId} is listed twice in lesson ${id}.`)
          continue
        }
        items.push(itemId)
        const own = itemLesson.get(itemId)
        if (listedIn.has(itemId)) {
          warn(TAB.lessons, r.row, `${itemId} is a new item in both ${listedIn.get(itemId)} and ${id}${own ? ` (its Lesson column says ${own})` : ''}.`)
        } else {
          listedIn.set(itemId, id)
          if (own && own !== id) warn(TAB.lessons, r.row, `Lesson ${id} lists ${itemId}, whose Lesson column says ${own}.`)
        }
      }
    }
    if (!items.length) error(TAB.lessons, r.row, `Lesson ${id} has no new items.`)
    lessons.push({ id, unit: unitOfLesson(id), focus: text(r.get('Focus')), new_items: items })
  }

  function resolveEntry(entry: string, row: number): string[] {
    const range = /^(.*?)(\d+)\s+to\s+(.*?)(\d+)$/.exec(entry)
    if (range) {
      const [, prefix, from, prefix2, to] = range
      if (prefix !== prefix2) {
        error(TAB.lessons, row, `Range "${entry}" mixes two kinds of id.`)
        return []
      }
      const ids: string[] = []
      for (let n = Number(from); n <= Number(to); n++) {
        const id = prefix + String(n).padStart(from.length, '0')
        if (itemIds.has(id)) ids.push(id)
        else error(TAB.lessons, row, `Range "${entry}" includes ${id}, which doesn't exist.`)
      }
      if (Number(to) < Number(from)) error(TAB.lessons, row, `Range "${entry}" runs backwards.`)
      return ids
    }
    if (/^(s|k|mp|x)-\S+$/.test(entry)) {
      if (itemIds.has(entry)) return [entry]
      error(TAB.lessons, row, `Item ${entry} doesn't exist.`)
      return []
    }
    // A kupu given by its te reo, with an optional hint for words spelled alike: "wai (water)".
    const m = /^(.*?)\s*(?:\(([^)]*)\))?$/.exec(entry)!
    const word = m[1]
    const hint = m[2]?.trim().toLowerCase()
    let matches = kupu.filter((k) => k.maori === word)
    if (!matches.length) matches = kupu.filter((k) => k.maori.toLowerCase() === word.toLowerCase())
    if (hint) {
      matches = matches.filter((k) => k.english.toLowerCase().includes(hint) || k.id.includes(hint.replace(/\s+/g, '-')))
    }
    if (matches.length === 1) return [matches[0].id]
    if (!matches.length) {
      error(TAB.lessons, row, `"${entry}" isn't a kupu on the Kupu tab${hint ? ' with that meaning' : ''}.`)
    } else {
      error(TAB.lessons, row, `"${entry}" could be ${matches.map((k) => k.id).join(' or ')}: add a hint, e.g. "${word} (${matches[0].english})", or use the id.`)
    }
    return []
  }

  for (const item of [...sentences, ...kupu]) {
    if (!listedIn.has(item.id)) {
      const tab = item.id.startsWith('s-') ? S : K
      warn(tab, null, `${item.id} isn't a new item in any lesson, so no lesson will teach it.`)
    }
  }
  for (const pair of pairs) {
    const lesson = listedIn.get(pair.id)
    if (lesson) pair.unit = unitOfLesson(lesson)
    else warn(P, null, `${pair.id} isn't a new item in any lesson, so no lesson will teach it.`)
  }

  // ---- Units ---------------------------------------------------------------

  const U = TAB.units
  const units: Unit[] = []
  for (const r of table(U, ['Unit', 'Title (te reo)', 'Title (English)', 'Can-do goal', 'Culture note', 'Checkpoint prompts', 'Tikanga unit'])) {
    const id = unitId(r.get('Unit'))
    if (!/^\d+\.\d+$/.test(id)) {
      error(U, r.row, `Unit "${id}" should look like 1.3.`)
      continue
    }
    if (units.some((u) => u.id === id)) {
      const hint = typeof r.get('Unit') === 'number' ? ' If one of them is 1.10, format the Unit column as text.' : ''
      error(U, r.row, `Unit ${id} is listed twice.${hint}`)
    }
    const prompts = split(text(r.get('Checkpoint prompts')), /\s*·\s*/)
    if (prompts.length !== 6 && prompts.length > 0) warn(U, r.row, `Unit ${id} has ${prompts.length} checkpoint prompts; the spec expects 6.`)
    const oneWord = prompts.filter((p) => words(p).length === 1)
    if (oneWord.length) {
      warn(U, r.row, `Unit ${id}: checkpoint prompts are split on ·, which gives one-word prompts (${oneWord.join(', ')}). If · separates words inside one prompt, use another separator there.`)
    }
    units.push({
      id,
      stage: Number(id.split('.')[0]),
      title_mi: reo(U, r.row, 'Title (te reo)', required(U, r, 'Title (te reo)')),
      title_en: required(U, r, 'Title (English)'),
      goal: required(U, r, 'Can-do goal'),
      culture_note: text(r.get('Culture note')) || null,
      checkpoint_prompts: prompts.map((prompt) => ({ prompt, answer_ids: [] })),
      tikanga: bool(U, r, 'Tikanga unit'),
      lessons: lessons.filter((l) => l.unit === id).map((l) => l.id),
    })
  }
  for (const l of lessons) {
    if (!units.some((u) => u.id === l.unit)) error(TAB.lessons, null, `Lesson ${l.id} is in unit ${l.unit}, which isn't on the Units tab.`)
  }
  if (units.some((u) => u.checkpoint_prompts.length)) {
    warn(U, null, 'Checkpoint prompts have no answer sentence ids yet (the sheet has no column for them). Spoken checkpoints (milestone 6) will need them.')
  }

  // ---- Cross-checks on sets ------------------------------------------------

  const knownForms = [
    ...kupu.flatMap((k) => [k.maori, ...k.alternatives]),
    ...sentences.flatMap((s) => [s.maori, ...s.alternatives]),
  ]
  for (const set of contrastSets) {
    for (const member of set.members) {
      for (const form of member) {
        if (!knownForms.some((f) => sameWords(f, form))) {
          warn(TAB.sets, null, `Set ${set.id}: "${form}" isn't a kupu or sentence, so it has no audio or meaning yet.`)
        }
      }
    }
  }

  const content: ContentFiles = {
    sentences,
    kupu,
    minimal_pairs: pairs,
    exchanges,
    contrast_sets: contrastSets,
    lists,
    units,
    lessons,
  }
  return { content, itemsCsv: itemsCsv(content), errors, warnings }
}

// ---- Helpers ---------------------------------------------------------------

function text(cell: Cell): string {
  if (cell === null || cell === undefined) return ''
  if (cell instanceof Date) return cell.toISOString().slice(0, 10)
  return String(cell).trim()
}

function unitId(cell: Cell): string {
  return text(cell)
}

function unitOfLesson(lessonId: string): string {
  return lessonId.split('.').slice(0, 2).join('.')
}

function split(value: string, separator: RegExp): string[] {
  return value
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean)
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)]
}

function sameWords(a: string, b: string): boolean {
  const x = words(a)
  const y = words(b)
  return x.length === y.length && x.every((w, i) => w === y[i])
}

interface TabRow {
  row: number
  cells: Cell[]
}

/**
 * The Sets and lists tab holds two small tables, each under a title row:
 * "Contrast sets" (Set, Members, Tests) and "Lists" (List, Entries, Used for).
 */
function readSetsTab(sheet: Sheet | undefined, error: (row: number | null, message: string) => void) {
  const setRows: TabRow[] = []
  const listRows: TabRow[] = []
  if (!sheet) {
    error(null, 'Tab "Sets and lists" is missing from the workbook.')
    return { setRows, listRows }
  }
  let target: TabRow[] | null = null
  sheet.rows.forEach((cells, i) => {
    const first = text(cells[0])
    if (first === 'Set') target = setRows
    else if (first === 'List') target = listRows
    else if (!first || first === 'Contrast sets' || first === 'Lists') {
      if (!first && cells.some((c) => text(c))) error(i + 1, 'Row has content but no name in the first column.')
    } else if (target) target.push({ row: i + 1, cells })
    else error(i + 1, `Row "${first}" comes before a Set or List header row.`)
  })
  if (!setRows.length) error(null, 'No contrast sets found (expected a header row starting with "Set").')
  if (!listRows.length) error(null, 'No lists found (expected a header row starting with "List").')
  return { setRows, listRows }
}

function csvField(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function itemsCsv(content: ContentFiles): string {
  const rows: string[][] = [['id', 'text', 'say_as']]
  for (const s of content.sentences) rows.push([s.id, s.maori, s.say_as ?? ''])
  for (const k of content.kupu) rows.push([k.id, k.maori, k.say_as ?? ''])
  for (const p of content.minimal_pairs) {
    for (const w of [p.short, p.long]) rows.push([w.id, w.maori, w.say_as ?? ''])
  }
  return rows.map((r) => r.map(csvField).join(',')).join('\n') + '\n'
}
