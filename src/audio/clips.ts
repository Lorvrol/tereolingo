// Counting the clips that exist and the ones approved, for the Audio check page.

import type { ContentFiles } from '../content/types.ts'

export interface Clip {
  id: string
  maori: string
  english: string
  audio: string
  approved: boolean
}

export function audioCounts(content: ContentFiles) {
  const clips = allClips(content)
  return { present: clips.length, approved: clips.filter((c) => c.approved).length }
}

function allClips(content: ContentFiles): Clip[] {
  const pairWords = content.minimal_pairs.flatMap((p) =>
    [p.short, p.long].filter((w) => w.has_audio).map((w) => ({ ...w, approved: p.audio_ok })),
  )
  const items = [...content.sentences, ...content.kupu]
    .filter((i) => i.has_audio)
    .map((i) => ({ id: i.id, maori: i.maori, english: i.english, audio: i.audio, approved: i.audio_ok }))
  return [...pairWords, ...items]
}
