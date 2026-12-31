import type { Outage } from '../wheel/types'
import type { RotationTrack } from './rotation'
import { angleAt, framesOf } from './trackAngle'

/**
 * Pop to chord in the show's sound: bar 115's downbeat plus the dead
 * air (fourteen beats), pinned by the schedule test. The show is cued to it, so
 * it is fixed rather than authored.
 */
export const DARK_MS = 11198

/** Through the dark the wheel coasts down to this share of its speed... */
export const COAST_SPEED = 0.05
/** ...over this long from the pop, as the lights dim... */
export const SLOW_MS = 2400
/** ...keeps coasting this long after the lights come back... */
export const LULL_PAST_LIGHTS_MS = 600
/** ...then winds back up to full over this long, into the authored spin. */
export const WIND_UP_MS = 2200

/**
 * Every moment of one outage, in real milliseconds from the start of the spin.
 * The outage is a prologue: the authored spin starts, unchanged, at `resumedAtMs`,
 * once the wheel has wound back up after the lights come back.
 */
export type OutagePlan = {
  sparkAtMs: number
  popAtMs: number
  lightsAtMs: number
  resumedAtMs: number
}

const rotate = (deg: number): string => `rotate(${deg.toFixed(3)}deg)`

/**
 * The cubic Bézier for a speed changing linearly from `from` to `to` (shares of
 * full speed) across an interval. Position is then quadratic in time, which a
 * cubic with its x handles at thirds draws exactly.
 */
function ramp(from: number, to: number): string {
  const q = from / (from + to)
  const y1 = (2 / 3) * q
  const y2 = 1 + (2 / 3) * (q - 1)
  return `cubic-bezier(0.333333, ${y1.toFixed(6)}, 0.666667, ${y2.toFixed(6)})`
}

/**
 * Prefixes a spin with an outage: the wheel turns on at the spin's own launch
 * speed through the sparks and the pop, coasts down as the lights dim, is still
 * coasting when they return, then winds back up to full speed and runs straight
 * into the authored track.
 *
 * The prologue covers a whole number of turns, so the authored track starts
 * from the same angle mod 360 and needs no replanning to land where it was
 * going to. That rounding moves the pop by at most half a turn's time.
 */
export function withOutage(
  track: RotationTrack,
  outage: Outage,
): { track: RotationTrack; plan: OutagePlan } {
  const frames = framesOf(track)
  const start = frames[0].angle
  const sign = track.to >= start ? 1 : -1
  // The launch speed, so the handover into the authored spin has no kick. A
  // curve that launches from rest (ease-in) has none, so it gets the average.
  const average = Math.abs(track.to - start) / Math.max(1, track.durationMs)
  const launch = Math.abs(angleAt(track, 16) - start) / 16
  const speed = Math.max(launch, average, 1e-6)

  const f = COAST_SPEED
  const holdMs = DARK_MS - SLOW_MS + LULL_PAST_LIGHTS_MS
  const slowing = speed * SLOW_MS * ((1 + f) / 2)
  const coasting = speed * f * holdMs
  const winding = speed * WIND_UP_MS * ((1 + f) / 2)
  const darkTurn = slowing + coasting + winding

  let turns = Math.max(1, Math.round((speed * Math.max(0, outage.cruiseMs) + darkTurn) / 360))
  while (turns * 360 < darkTurn) turns += 1
  const popAtMs = (turns * 360 - darkTurn) / speed
  const lightsAtMs = popAtMs + DARK_MS
  const resumedAtMs = lightsAtMs + LULL_PAST_LIGHTS_MS + WIND_UP_MS
  const plan: OutagePlan = {
    sparkAtMs: Math.max(0, popAtMs - Math.max(0, outage.sparkMs)),
    popAtMs,
    lightsAtMs,
    resumedAtMs,
  }

  const turned = sign * turns * 360
  const durationMs = resumedAtMs + track.durationMs
  const at = (ms: number) => ms / durationMs
  const pop = start + sign * speed * popAtMs
  const slowed = pop + sign * slowing
  const coasted = slowed + sign * coasting

  const prologue: Keyframe[] = [
    { offset: 0, transform: rotate(start), easing: 'linear' },
    { offset: at(popAtMs), transform: rotate(pop), easing: ramp(1, f) },
    { offset: at(popAtMs + SLOW_MS), transform: rotate(slowed), easing: 'linear' },
    { offset: at(resumedAtMs - WIND_UP_MS), transform: rotate(coasted), easing: ramp(f, 1) },
  ]
  // A two-frame track eases on its timeline; here that easing moves onto its
  // interval, since the combined timeline has to run linear.
  const authored = track.keyframes.map((frame, i) => ({
    ...frame,
    offset: at(resumedAtMs + frames[i].offset * track.durationMs),
    transform: rotate(frames[i].angle + turned),
    easing: String(frame.easing ?? (i < frames.length - 1 ? track.easing : 'linear')),
  }))

  return {
    track: {
      keyframes: [...prologue, ...authored],
      durationMs,
      easing: 'linear',
      to: track.to + turned,
    },
    plan,
  }
}
