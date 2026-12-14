import type { ContentFiles } from './types.ts'

const FILES: (keyof ContentFiles)[] = [
  'sentences',
  'kupu',
  'minimal_pairs',
  'exchanges',
  'contrast_sets',
  'lists',
  'units',
  'lessons',
]

/** Load the content JSON written by `npm run import-content` (served from public/content/). */
export async function loadContent(): Promise<ContentFiles> {
  const entries = await Promise.all(
    FILES.map(async (name) => {
      const response = await fetch(`${import.meta.env.BASE_URL}content/${name}.json`)
      if (!response.ok) throw new Error(`Couldn't load content/${name}.json (${response.status})`)
      return [name, await response.json()] as const
    }),
  )
  return Object.fromEntries(entries) as unknown as ContentFiles
}
