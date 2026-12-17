import { useEffect } from 'react'
import { playClip, stopClip } from './player.ts'

function SpeakerIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  )
}

/** Play and Slow 0.75× buttons for one clip. */
export function AudioButtons({ path, label = 'Play', autoPlay = false }: { path: string; label?: string; autoPlay?: boolean }) {
  useAutoPlay(path, autoPlay)
  return (
    <span className="audio-buttons">
      <button type="button" className="audio-button" onClick={() => playClip(path)}>
        <SpeakerIcon /> {label}
      </button>
      <button type="button" className="audio-button" onClick={() => playClip(path, { slow: true })}>
        Slow 0.75×
      </button>
    </span>
  )
}

/** The big play button of Listen and pick, with Slow beside it. */
export function ListenPanel({ path, autoPlay = true }: { path: string; autoPlay?: boolean }) {
  useAutoPlay(path, autoPlay)
  return (
    <div className="listen-panel">
      <button type="button" className="listen-play" aria-label="Play the sentence" onClick={() => playClip(path)}>
        <SpeakerIcon size={30} />
      </button>
      <span className="wave" aria-hidden="true">
        {[10, 22, 14, 30, 18, 26, 12, 32, 20, 28, 14, 24, 16, 10].map((h, i) => (
          <i key={i} style={{ height: h }} />
        ))}
      </span>
      <button type="button" className="audio-button" onClick={() => playClip(path, { slow: true })}>
        Slow
      </button>
    </div>
  )
}

function useAutoPlay(path: string, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    void playClip(path)
    return stopClip
  }, [path, enabled])
}
