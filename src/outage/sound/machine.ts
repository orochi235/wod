import { DEAD_HUM, DRONE, type Swoop } from '../schedule'
import { drive, envelope, s } from './nodes'

/** How much quieter a rise sits than a fall: it is the machine, not the event. */
const RISE_LEVEL = 0.3

/** How long a hum takes to die away once its rise tops out. */
const HUM_RELEASE_S = 0.8

/**
 * A spin-up as an electrical buzz, in the manner of magicsmoke's arc buzz: a
 * sawtooth driven hard into a band, with a little hiss above it. Here the saw
 * follows the rise and the band climbs with it, so the buzz winds up. It comes
 * in softly and dies away under the mix.
 */
export function hum(
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  sw: Swoop,
  noise: AudioBuffer,
) {
  const at = t0 + s(sw.at)
  const end = at + s(sw.ms)
  const stop = end + HUM_RELEASE_S
  const level = sw.gain * RISE_LEVEL

  const gate = ctx.createGain()
  gate.gain.setValueAtTime(0.0001, at)
  gate.gain.exponentialRampToValueAtTime(level, at + Math.min(0.03, s(sw.ms) / 3))
  gate.gain.setValueAtTime(level, end)
  gate.gain.setTargetAtTime(0, end, HUM_RELEASE_S / 4)
  gate.connect(out)

  const saw = ctx.createOscillator()
  saw.type = 'sawtooth'
  saw.frequency.setValueAtTime(sw.from, at)
  saw.frequency.exponentialRampToValueAtTime(sw.to, end)
  const shaper = drive(ctx, 5)
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 1.2
  band.frequency.setValueAtTime(450, at)
  band.frequency.exponentialRampToValueAtTime(450 * (sw.to / sw.from), end)
  saw.connect(shaper).connect(band).connect(gate)
  saw.start(at)
  saw.stop(stop)

  const hiss = ctx.createBufferSource()
  hiss.buffer = noise
  hiss.loop = true
  const high = ctx.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 5000
  const hissMix = ctx.createGain()
  hissMix.gain.value = 0.06
  hiss.connect(high).connect(hissMix).connect(gate)
  hiss.start(at)
  hiss.stop(stop)
}

export function swoop(
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  sw: Swoop,
  noise: AudioBuffer,
) {
  const at = t0 + s(sw.at)
  const end = at + s(sw.ms)
  const env = envelope(ctx, at, sw.gain, s(sw.ms), 0.18)
  for (const [type, ratio, level] of [
    ['sawtooth', 1, 0.6],
    ['square', 2, 0.25],
  ] as const) {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(sw.from * ratio, at)
    osc.frequency.exponentialRampToValueAtTime(sw.to * ratio, end)
    const mix = ctx.createGain()
    mix.gain.value = level
    osc.connect(mix).connect(env)
    osc.start(at)
    osc.stop(end + 0.4)
  }
  env.connect(out)

  // The attack's click, which the ear reads as the swoop being struck.
  const hit = ctx.createBufferSource()
  hit.buffer = noise
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 2200
  const hitEnv = envelope(ctx, at, 0.5 * sw.gain, 0.02, 0.04)
  hit.connect(band).connect(hitEnv).connect(out)
  hit.start(at)
  hit.stop(at + 0.15)
}

/** The room's power still on in the dark: mains and two harmonics, swelling slowly. */
export function deadHum(ctx: BaseAudioContext, out: AudioNode, t0: number) {
  const at = t0 + s(DEAD_HUM.from)
  const end = t0 + s(DEAD_HUM.to)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(0.22, at + 0.35)
  gain.gain.setValueAtTime(0.22, end - 0.3)
  gain.gain.linearRampToValueAtTime(0, end)
  const low = ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 400
  gain.connect(low).connect(out)

  // A slow warble, like a transformer under load.
  const warble = ctx.createGain()
  warble.gain.value = 0.85
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.7
  const depth = ctx.createGain()
  depth.gain.value = 0.15
  lfo.connect(depth).connect(warble.gain)
  warble.connect(gain)
  lfo.start(at)
  lfo.stop(end)

  for (const [ratio, level] of [
    [1, 1],
    [2, 0.45],
    [3, 0.2],
  ] as const) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = DEAD_HUM.hz * ratio
    const mix = ctx.createGain()
    mix.gain.value = level
    osc.connect(mix).connect(warble)
    osc.start(at)
    osc.stop(end)
  }
}

export function drone(ctx: BaseAudioContext, out: AudioNode, t0: number) {
  const at = t0 + s(DRONE.from)
  const end = t0 + s(DRONE.to)
  const osc = ctx.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.value = DRONE.hz
  const low = ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 320
  // Swells up out of the pop rather than starting with it, and lets go slowly.
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(0.35, at + 0.7)
  gain.gain.setValueAtTime(0.35, end)
  gain.gain.linearRampToValueAtTime(0, end + 0.5)
  osc.connect(low).connect(gain).connect(out)
  osc.start(at)
  osc.stop(end + 0.55)
}
