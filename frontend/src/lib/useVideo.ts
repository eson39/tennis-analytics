import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export interface VideoControls {
  time: number
  duration: number
  playing: boolean
  rate: number
  play: () => void
  pause: () => void
  toggle: () => void
  seek: (t: number) => void
  step: (frames: number) => void
  setRate: (rate: number) => void
}

/**
 * Video state for a custom player. Time follows the playhead every animation
 * frame while playing (timeupdate alone fires ~4x/s, too coarse for overlays).
 */
export function useVideo(ref: RefObject<HTMLVideoElement | null>, fps: number, key: string): VideoControls {
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [rate, setRateState] = useState(1)
  const raf = useRef<number | null>(null)

  useEffect(() => {
    const video = ref.current
    if (!video) return

    const tick = () => {
      setTime(video.currentTime)
      raf.current = requestAnimationFrame(tick)
    }
    const onPlay = () => {
      setPlaying(true)
      if (raf.current === null) raf.current = requestAnimationFrame(tick)
    }
    const stop = () => {
      setPlaying(false)
      if (raf.current !== null) cancelAnimationFrame(raf.current)
      raf.current = null
      setTime(video.currentTime)
    }
    const onMeta = () => setDuration(video.duration || 0)
    const onSeeked = () => setTime(video.currentTime)

    video.addEventListener('play', onPlay)
    video.addEventListener('pause', stop)
    video.addEventListener('ended', stop)
    video.addEventListener('loadedmetadata', onMeta)
    video.addEventListener('durationchange', onMeta)
    video.addEventListener('seeked', onSeeked)
    video.addEventListener('timeupdate', onSeeked)
    onMeta()
    setTime(video.currentTime)
    setPlaying(!video.paused)

    return () => {
      video.removeEventListener('play', onPlay)
      video.removeEventListener('pause', stop)
      video.removeEventListener('ended', stop)
      video.removeEventListener('loadedmetadata', onMeta)
      video.removeEventListener('durationchange', onMeta)
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('timeupdate', onSeeked)
      if (raf.current !== null) cancelAnimationFrame(raf.current)
      raf.current = null
    }
  }, [ref, key])

  const play = useCallback(() => void ref.current?.play(), [ref])
  const pause = useCallback(() => ref.current?.pause(), [ref])
  const toggle = useCallback(() => {
    const video = ref.current
    if (!video) return
    if (video.paused) void video.play()
    else video.pause()
  }, [ref])
  const seek = useCallback(
    (t: number) => {
      const video = ref.current
      if (!video) return
      const clamped = Math.min(Math.max(0, t), video.duration || t)
      video.currentTime = clamped
      setTime(clamped)
    },
    [ref],
  )
  const step = useCallback(
    (frames: number) => {
      const video = ref.current
      if (!video) return
      video.pause()
      seek(video.currentTime + frames / (fps || 30))
    },
    [ref, fps, seek],
  )
  const setRate = useCallback(
    (next: number) => {
      if (ref.current) ref.current.playbackRate = next
      setRateState(next)
    },
    [ref],
  )

  return { time, duration, playing, rate, play, pause, toggle, seek, step, setRate }
}
