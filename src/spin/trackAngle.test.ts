import { describe, expect, it } from 'vitest'
import type { SpinConfig } from '../wheel/types'
import { withOutage } from './outage'
import { type RotationSpec, type RotationTrack, rotationTrack } from './rotation'
import { angleAt } from './trackAngle'

const config: SpinConfig = {
  durationMs: 6000,
  fullSpins: 4,
  direction: 'cw',
  easing: [0.1, 0.8, 0.2, 1],
  settle: { ms: 2000, curve: [0.33, 1, 0.68, 1] },
  morphs: [],
}

describe('angleAt', () => {
  it('runs from the first keyframe to the last', () => {
    const track = rotationTrack(30, 200, config)
    expect(angleAt(track, 0)).toBeCloseTo(30)
    expect(angleAt(track, config.durationMs)).toBeCloseTo(track.to)
  })

  it('reads a settled track through its own keyframe curves', () => {
    const track = rotationTrack(0, 90, {
      ...config,
      settle: { ms: 1500, curve: [0.33, 1, 0.68, 1] },
    })
    expect(angleAt(track, config.durationMs)).toBeCloseTo(track.to)
    expect(angleAt(track, 3000)).toBeLessThan(angleAt(track, 4000))
  })

  it('reads an angle printed with an exponent', () => {
    const track: RotationTrack = {
      keyframes: [{ transform: 'rotate(1e-7deg)' }, { transform: 'rotate(1.5e+21deg)' }],
      durationMs: 100,
      easing: 'linear',
      to: 1.5e21,
    }
    expect(angleAt(track, 0)).toBe(1e-7)
    expect(angleAt(track, 100)).toBe(1.5e21)
  })

  it('stands at the end of a track with no length', () => {
    const track = rotationTrack(20, 90, config, 0)
    expect(angleAt(track, 0)).toBe(track.to)
  })

  it('stays on the keyframes of any track a spin makes, outage and all', () => {
    let seed = 7
    const rng = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let n = 0; n < 200; n++) {
      const spec: RotationSpec = {
        durationMs: 500 + rng() * 20000,
        fullSpins: Math.floor(rng() * 12),
        direction: rng() < 0.5 ? 'cw' : 'ccw',
        easing: [rng(), rng(), rng(), 1],
        ...(rng() < 0.7
          ? { settle: { ms: rng() * 9000, curve: [0.1 + rng() / 2, 0.1 + rng(), rng(), 1] } }
          : {}),
      }
      const authored = rotationTrack(rng() * 360, rng() * 360, spec)
      const { track, plan } = withOutage(authored, { cruiseMs: rng() * 9000, sparkMs: 500 })
      const turned = track.to - authored.to
      for (let at = 0; at <= 1; at += 0.125) {
        const ms = at * authored.durationMs
        // The outage prints its angles to a thousandth of a degree.
        expect(angleAt(track, plan.resumedAtMs + ms) - turned).toBeCloseTo(angleAt(authored, ms), 2)
      }
    }
  })
})
