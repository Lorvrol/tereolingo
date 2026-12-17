// Shapes of the JSON files in public/content/, written by scripts/import-content.ts
// from the content sheet. Field names follow the Exercise Spec (Data).

export type Status = 'draft' | 'auto-checked' | 'reviewed' | 'verified'

export const STATUSES: readonly Status[] = ['draft', 'auto-checked', 'reviewed', 'verified']

/** Statuses shown outside dev mode (build brief: Reviewed or Verified). */
export const LIVE_STATUSES: readonly Status[] = ['reviewed', 'verified']

export type AudioSource = 'elevenlabs' | 'papareo' | 'human'

export const AUDIO_SOURCES: readonly AudioSource[] = ['elevenlabs', 'papareo', 'human']

interface Audio {
  /** Path under public/, e.g. "audio/s-1.3-001.mp3". The file may not exist yet. */
  audio: string
  audio_source: AudioSource | null
  /** The clip exists and matches the current text (not made before an edit). */
  has_audio: boolean
  /**
   * The reviewer has listened and approved the clip (Audio OK in the sheet), and it
   * still exists and matches the text. Only then does the app play it.
   */
  audio_ok: boolean
  /** Respelling for the voice generator; the learner never sees it. */
  say_as: string | null
}

export interface Sentence extends Audio {
  id: string
  unit: string
  lesson: string
  maori: string
  english: string
  pattern: string
  /** Kupu in the sentence, as written in the sheet (te reo text, not ids). */
  kupu: string[]
  /** Words that Fill the gap may blank. */
  gaps: string[]
  alternatives: string[]
  english_alternatives: string[]
  /** Multi-word phrases kept as one Word tile (e.g. place names). */
  chunks: string[]
  contrast_set: string | null
  status: Status
  /** Teaching note for teach cards and feedback. */
  note: string | null
}

export interface Kupu extends Audio {
  id: string
  unit: string
  lesson: string
  maori: string
  english: string
  topic: string
  alternatives: string[]
  status: Status
  note: string | null
}

export interface MinimalPairWord {
  /** Audio id, e.g. "mp-1-short". */
  id: string
  maori: string
  english: string
  audio: string
  audio_source: AudioSource | null
  has_audio: boolean
  say_as: string | null
}

export interface MinimalPair {
  id: string
  unit: string
  short: MinimalPairWord
  long: MinimalPairWord
  status: Status
  /** Both clips approved and present. Sound check uses the pair only when this is true. */
  audio_ok: boolean
}

export interface Exchange {
  id: string
  unit: string
  situation: string
  prompt_id: string
  reply_ids: string[]
  status: Status
}

export interface ContrastSet {
  id: string
  /** Each member lists forms that count as the same option, e.g. ["ahau", "au"]. */
  members: string[][]
  tests: string
  /** Set when the members come from another file instead (minimal-pairs). */
  source: 'minimal_pairs' | null
}

export interface Lists {
  equivalences: string[][]
  double_vowel_words: string[]
}

export interface CheckpointPrompt {
  /** The situation in English, e.g. "Greet two people". */
  prompt: string
  /** Sentence ids that count as a correct answer. Empty until the sheet provides them. */
  answer_ids: string[]
}

export interface Unit {
  id: string
  stage: number
  title_mi: string
  title_en: string
  goal: string
  culture_note: string | null
  checkpoint_prompts: CheckpointPrompt[]
  tikanga: boolean
  lessons: string[]
}

export interface Lesson {
  id: string
  unit: string
  focus: string
  /** Ids of the sentences, kupu and minimal pairs this lesson introduces. */
  new_items: string[]
}

/** One file each in public/content/. */
export interface ContentFiles {
  sentences: Sentence[]
  kupu: Kupu[]
  minimal_pairs: MinimalPair[]
  exchanges: Exchange[]
  contrast_sets: ContrastSet[]
  lists: Lists
  units: Unit[]
  lessons: Lesson[]
}
