import type { Curve } from '../wheel/types'
import { curveAt, LINEAR, parseCurve } from './curve'
import type { RotationTrack } from './rotation'

/** Exponents too: a number prints with one once it is tiny or huge. */
const ANGLE = /rotate\((-?[\d.e+-]+)deg\)/

/** The angle one keyframe holds. */
export const frameAngle = (frame: Keyframe): number =>
  Number(ANGLE.exec(String(frame.transform ?? ''))?.[1] ?? 0)

/** An easing as the curve it plays, and linear where there is none to read. */
export const easingCurve = (easing: unknown): Curve => parseCurve(easing ?? 'linear') ?? LINEAR

/** A keyframe read out: `offset` filled in where the track left it to be spaced evenly. */
export type TrackFrame = { offset: number; angle: number; easing: Curve }

export function framesOf(track: RotationTrack): TrackFrame[] {
  return track.keyframes.map((frame, i, all) => ({
    offset: typeof frame.offset === 'number' ? frame.offset : i / Math.max(1, all.length - 1),
    angle: frameAngle(frame),
    easing: easingCurve(frame.easing),
  }))
}

/**
 * The wheel's angle over a track, read the way the Web Animations API plays it:
 * `ms` in, degrees out. The track is read once, so keep the function to ask often.
 */
export function angleOf(track: RotationTrack): (ms: number) => number {
  const frames = framesOf(track)
  const timeline = easingCurve(track.easing)
  return (ms) => {
    const progress = curveAt(timeline, track.durationMs > 0 ? ms / track.durationMs : 1)
    let i = 0
    while (i < frames.length - 2 && frames[i + 1].offset <= progress) i++
    const a = frames[i]
    const b = frames[i + 1] ?? a
    const span = b.offset - a.offset
    const local = span > 0 ? curveAt(a.easing, (progress - a.offset) / span) : 1
    return a.angle + (b.angle - a.angle) * local
  }
}

export function angleAt(track: RotationTrack, ms: number): number {
  return angleOf(track)(ms)
}
