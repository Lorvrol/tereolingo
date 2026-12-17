import { describe, expect, it } from 'vitest'
import { parseCsv, parseCsvRecords } from './csv.ts'

describe('parseCsv', () => {
  it('reads plain and quoted fields', () => {
    expect(parseCsv('id,text\ns-1.2-003,"Kia ora, e hoa."\n')).toEqual([
      ['id', 'text'],
      ['s-1.2-003', 'Kia ora, e hoa.'],
    ])
  })

  it('handles doubled quotes, CRLF, a BOM, a missing final newline and blank lines', () => {
    expect(parseCsv('\uFEFFa,b\r\n"say ""hi""",2\r\n\r\nx,')).toEqual([
      ['a', 'b'],
      ['say "hi"', '2'],
      ['x', ''],
    ])
  })

  it('maps rows to the header', () => {
    expect(parseCsvRecords('id,spoken_text,audio_source\nmp-1-long,kākā,elevenlabs\n')).toEqual([
      { id: 'mp-1-long', spoken_text: 'kākā', audio_source: 'elevenlabs' },
    ])
  })
})
