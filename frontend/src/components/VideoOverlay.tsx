import { useEffect, useRef } from 'react'
import type { CourtData, TrackedPlayer, TrackingData } from '../services/api'
import { findFrameAtTime } from '../lib/trackingSync'
import { BALL_COLOR, PLAYER_COLORS as PLAYER_COLOR_BY_KEY } from '../lib/court'

const PLAYER_COLORS = [PLAYER_COLOR_BY_KEY.player_1, PLAYER_COLOR_BY_KEY.opponent]
const LABEL_FONT = '600 11px Figtree, system-ui, sans-serif'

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
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
      court.keypoints.forEach((point) => {
        ctx.beginPath()
        ctx.arc(point[0] * scaleX, point[1] * scaleY, 2.5, 0, Math.PI * 2)
        ctx.fill()
      })
    }

    const frame = findFrameAtTime(tracking, currentTime)
    const players = (frame?.players ?? []) as TrackedPlayer[]
    players.forEach((player, index) => {
      const color = PLAYER_COLORS[(player.track_id - 1) % PLAYER_COLORS.length] ?? PLAYER_COLORS[index % 2]
      const [x1, y1, x2] = player.bbox
      const cx = ((x1 + x2) / 2) * scaleX
      const top = y1 * scaleY

      if (showBoxes) {
        // A small name tag floating above the player, no box.
        const label = `P${player.track_id}`
        ctx.font = LABEL_FONT
        const tagW = ctx.measureText(label).width + 22
        const tagH = 18
        const tagX = cx - tagW / 2
        const tagY = Math.max(2, top - tagH - 8)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
        ctx.beginPath()
        ctx.roundRect(tagX, tagY, tagW, tagH, 9)
        ctx.fill()
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(tagX + 7, tagY + tagH / 2, 2.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.fillText(label, tagX + 14, tagY + 12.5)
      }

      if (showMarkers) {
        const [fx, fy] = player.foot
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(fx * scaleX, fy * scaleY, 4, 0, Math.PI * 2)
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
