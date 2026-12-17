// Reads the content sheet and writes the app's content files.
//
//   npm run import-content                 reads content/te-reo-lingo-content.xlsx
//   npm run import-content -- other.xlsx   reads another workbook
//
// Writes public/content/*.json and tools/items.csv (for the audio generator).
// If the sheet has errors, nothing is written and the command fails.

import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import readXlsxFile from 'read-excel-file/node'
import { buildContent, type AudioInventory, type Issue, type Sheet } from './content-import/build.ts'
import { parseCsvRecords } from './content-import/csv.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workbook = path.resolve(process.argv[2] ?? path.join(root, 'content', 'te-reo-lingo-content.xlsx'))

function show(issue: Issue): string {
  const where = issue.row ? `${issue.tab}, row ${issue.row}` : issue.tab
  return `  ${where}: ${issue.message}`
}

/** The clips in public/audio/ and the generator's log, if there are any yet. */
async function readAudio(dir: string): Promise<AudioInventory> {
  const names = await readdir(dir).catch(() => [] as string[])
  const files = new Set(names.filter((n) => n.endsWith('.mp3')))
  const logText = await readFile(path.join(dir, 'audio_log.csv'), 'utf8').catch(() => '')
  const log = parseCsvRecords(logText).map((r) => ({
    id: r.id ?? '',
    spoken_text: r.spoken_text ?? '',
    audio_source: r.audio_source ?? '',
    model: r.model,
    voice_id: r.voice_id,
  }))
  return { files, log }
}

const raw = await readXlsxFile(workbook)
const sheets: Sheet[] = raw.map((s) => ({ name: s.sheet, rows: s.data }))
const audio = await readAudio(path.join(root, 'public', 'audio'))
const { content, itemsCsv, errors, warnings } = buildContent(sheets, audio)

console.log(`Read ${path.relative(root, workbook)}`)
if (warnings.length) {
  console.log(`\n${warnings.length} warning(s) to look at:`)
  for (const w of warnings) console.log(show(w))
}
if (errors.length) {
  console.error(`\n${errors.length} error(s). Nothing was written. Fix these in the sheet and run again:`)
  for (const e of errors) console.error(show(e))
  process.exit(1)
}

const outDir = path.join(root, 'public', 'content')
await mkdir(outDir, { recursive: true })
for (const [name, data] of Object.entries(content)) {
  await writeFile(path.join(outDir, `${name}.json`), JSON.stringify(data, null, 2) + '\n', 'utf8')
}
await writeFile(path.join(root, 'tools', 'items.csv'), itemsCsv, 'utf8')

const c = content
console.log(
  `\nWrote public/content/: ${c.sentences.length} sentences, ${c.kupu.length} kupu, ` +
    `${c.minimal_pairs.length} minimal pairs, ${c.exchanges.length} exchanges, ` +
    `${c.contrast_sets.length} contrast sets, ${c.units.length} units, ${c.lessons.length} lessons.`,
)
console.log(`Wrote tools/items.csv: ${itemsCsv.trim().split('\n').length - 1} audio items.`)

const clips = [
  ...c.sentences,
  ...c.kupu,
  ...c.minimal_pairs.flatMap((p) => [
    { ...p.short, audio_ok: p.audio_ok },
    { ...p.long, audio_ok: p.audio_ok },
  ]),
]
const present = clips.filter((i) => i.has_audio).length
const approved = clips.filter((i) => i.audio_ok).length
console.log(
  `Audio: ${present} of ${clips.length} clips present, ${approved} approved` +
    (present > approved ? `, ${present - approved} waiting for a listen (Audio check page).` : '.'),
)
