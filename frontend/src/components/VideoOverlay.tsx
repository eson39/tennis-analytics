import { useEffect, useRef } from 'react'
import type { CourtData, TrackedPlayer, TrackingData } from '../services/api'
import { findFrameAtTime } from '../lib/trackingSync'
import { BALL_COLOR, PLAYER_COLORS as PLAYER_COLOR_BY_KEY } from '../lib/court'

const PLAYER_COLORS = [PLAYER_COLOR_BY_KEY.player_1, PLAYER_COLOR_BY_KEY.opponent]
const LABEL_FONT = '600 12px Figtree, system-ui, sans-serif'

interface VideoOverlayProps {
  videoRef: React.RefObject<HTMLVideoElement | null>
  court: CourtData | null
  tracking: TrackingData | null
  showCourtKeypoints: boolean
  showBoxes: boolean
  showMarkers: boolean
  showBall: boolean
  currentTime: number
}

const BALL_TRAIL_MS = 400

export function VideoOverlay({
  videoRef,
  court,
  tracking,
  showCourtKeypoints,
  showBoxes,
  showMarkers,
  showBall,
  currentTime,
}: VideoOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) {
      return
    }

    const width = video.clientWidth
    const height = video.clientHeight
    if (width === 0 || height === 0) {
      return
    }

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }

    ctx.clearRect(0, 0, width, height)

    const sourceWidth =
      tracking?.frame_width || court?.frame_width || video.videoWidth || width
    const sourceHeight =
      tracking?.frame_height || court?.frame_height || video.videoHeight || height
    const scaleX = width / sourceWidth
    const scaleY = height / sourceHeight

    if (showCourtKeypoints && court?.keypoints?.length) {
      court.keypoints.forEach((point, index) => {
        const x = point[0] * scaleX
        const y = point[1] * scaleY
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(x, y, 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace'
        ctx.fillText(String(index), x + 6, y - 6)
      })
    }

    const frame = findFrameAtTime(tracking, currentTime)
    const players = (frame?.players ?? []) as TrackedPlayer[]
    players.forEach((player, index) => {
      const color = PLAYER_COLORS[(player.track_id - 1) % PLAYER_COLORS.length] ?? PLAYER_COLORS[index % 2]
      const [x1, y1, x2, y2] = player.bbox
      const left = x1 * scaleX
      const top = y1 * scaleY
      const right = x2 * scaleX
      const bottom = y2 * scaleY

      if (showBoxes) {
        ctx.strokeStyle = color
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.roundRect(left, top, right - left, bottom - top, 4)
        ctx.stroke()
        // Label tag above the box.
        const label = `P${player.track_id}`
        ctx.font = LABEL_FONT
        const tagW = ctx.measureText(label).width + 10
        const tagY = Math.max(0, top - 20)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.roundRect(left, tagY, tagW, 17, 4)
        ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.fillText(label, left + 5, tagY + 13)
      }

      if (showMarkers) {
        const [fx, fy] = player.foot
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(fx * scaleX, fy * scaleY, 5, 0, Math.PI * 2)
        ctx.fill()
      }
    })

    if (showBall && tracking?.has_ball) {
      const nowMs = currentTime * 1000
      const trail = tracking.frames.filter(
        (f) => f.ball && f.timestamp_ms <= nowMs && nowMs - f.timestamp_ms <= BALL_TRAIL_MS,
      )
      if (trail.length > 1) {
        ctx.strokeStyle = 'rgba(163, 230, 53, 0.75)'
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        trail.forEach((f, i) => {
          const [bx, by] = f.ball!.xy
          if (i === 0) ctx.moveTo(bx * scaleX, by * scaleY)
          else ctx.lineTo(bx * scaleX, by * scaleY)
        })
        ctx.stroke()
      }
      const ball = frame?.ball
      if (ball) {
        const [bx, by] = ball.xy
        ctx.beginPath()
        ctx.arc(bx * scaleX, by * scaleY, 7, 0, Math.PI * 2)
        ctx.fillStyle = ball.interpolated ? 'rgba(163, 230, 53, 0.55)' : BALL_COLOR
        ctx.fill()
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    }
  }, [
    videoRef,
    court,
    tracking,
    showCourtKeypoints,
    showBoxes,
    showMarkers,
    showBall,
    currentTime,
  ])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    />
  )
}
