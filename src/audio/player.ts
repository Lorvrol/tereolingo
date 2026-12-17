// One shared audio element, so only one clip plays at a time.
// Slow replay changes the playback rate with pitch kept (Exercise Spec, Audio rule 8),
// so no second file is needed.

export const SLOW_RATE = 0.75

let element: HTMLAudioElement | null = null

function player(): HTMLAudioElement {
  if (!element) {
    element = document.createElement('audio')
    element.preload = 'auto'
    element.dataset.player = 'clips'
    document.body.appendChild(element)
  }
  return element
}

/** A clip's URL, from its content path (e.g. "audio/s-1.3-001.mp3"). */
export function clipUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`
}

/**
 * Play a clip from the start, at normal speed or slow. Resolves when playback starts
 * (or fails quietly: a missing clip shouldn't stop a lesson).
 */
export async function playClip(path: string, { slow = false } = {}): Promise<void> {
  const audio = player()
  const url = new URL(clipUrl(path), document.baseURI).href
  audio.pause()
  if (audio.src !== url) audio.src = url
  audio.currentTime = 0
  const rate = slow ? SLOW_RATE : 1
  audio.defaultPlaybackRate = rate
  audio.playbackRate = rate
  audio.preservesPitch = true
  try {
    await audio.play()
  } catch {
    // Autoplay blocked or the file is missing: the learner can tap Play.
  }
}

export function stopClip(): void {
  element?.pause()
}
