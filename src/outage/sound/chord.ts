import { CHIME, CHORD } from '../schedule'
import { room, s } from './nodes'

/**
 * The chord as machinery that happens to be in tune: each note is mostly noise
 * ringing through a narrow band at that pitch, like air singing in a pipe, over
 * a quieter tone, a mains hum and a motor's flutter. It swells in rather than
 * striking, holds, then settles into its room as it fades.
 */
export function chord(ctx: BaseAudioContext, out: AudioNode, t0: number, noise: AudioBuffer) {
  const at = t0 + s(CHORD.at)
  const hold = at + s(CHORD.holdMs)
  const end = hold + s(CHORD.fadeMs)
  const stop = end + 0.1

  const low = ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.setValueAtTime(500, at)
  low.frequency.exponentialRampToValueAtTime(2000, at + 0.15)
  low.frequency.exponentialRampToValueAtTime(1400, hold)
  low.frequency.exponentialRampToValueAtTime(450, end)
  const env = ctx.createGain()
  env.gain.setValueAtTime(0.0001, at)
  env.gain.exponentialRampToValueAtTime(0.28, at + 0.08)
  env.gain.setValueAtTime(0.28, hold)
  env.gain.exponentialRampToValueAtTime(0.001, end)
  low.connect(env)

  // A motor's flutter on the level: it is a machine, not a player.
  const flutter = ctx.createGain()
  flutter.gain.value = 1
  const ripple = ctx.createOscillator()
  ripple.frequency.value = 11
  const rippleDepth = ctx.createGain()
  rippleDepth.gain.value = 0.08
  ripple.connect(rippleDepth).connect(flutter.gain)
  ripple.start(at)
  ripple.stop(stop)
  env.connect(flutter)

  // The settle: the dry chord fades faster than its room.
  const dry = ctx.createGain()
  dry.gain.setValueAtTime(1, hold)
  dry.gain.linearRampToValueAtTime(0.35, end)
  const wet = ctx.createGain()
  wet.gain.setValueAtTime(0.3, at)
  wet.gain.linearRampToValueAtTime(0.7, end)
  flutter.connect(dry).connect(out)
  flutter
    .connect(room(ctx, 3.5, 2.5))
    .connect(wet)
    .connect(out)

  // Slow drift, wide at first and easing off as the chord settles.
  const drift = ctx.createOscillator()
  drift.frequency.value = 0.6
  const drifting = ctx.createGain()
  drifting.gain.setValueAtTime(6, at)
  drifting.gain.linearRampToValueAtTime(1, end)
  drift.connect(drifting)
  drift.start(at)
  drift.stop(stop)

  const tone = (hz: number, type: OscillatorType, level: number) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = hz
    drifting.connect(osc.detune)
    const mix = ctx.createGain()
    mix.gain.value = level
    osc.connect(mix).connect(low)
    osc.start(at)
    osc.stop(stop)
  }

  const air = ctx.createBufferSource()
  air.buffer = noise
  air.loop = true
  air.start(at)
  air.stop(stop)
  const pipe = (hz: number, level: number) => {
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = hz
    band.Q.value = 60
    const mix = ctx.createGain()
    // A narrow band passes little, so it is made up here.
    mix.gain.value = level
    air.connect(band).connect(mix).connect(low)
  }

  for (const hz of CHORD.hz) {
    pipe(hz, 1.6)
    tone(hz, 'triangle', 0.055)
  }
  for (const hz of CHORD.low) {
    if (hz < 90) tone(hz, 'sine', 0.35)
    else {
      pipe(hz, 2.2)
      tone(hz, 'triangle', 0.05)
    }
  }
  // The choir: each note sung by three voices a few cents apart, over its own
  // breath of resonant noise, so it reads as a section and not one tone.
  for (const hz of CHORD.choir) {
    pipe(hz, 2)
    for (const cents of [-11, 0, 11]) {
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.value = hz
      osc.detune.value = cents
      drifting.connect(osc.detune)
      const mix = ctx.createGain()
      mix.gain.value = 0.045
      osc.connect(mix).connect(low)
      osc.start(at)
      osc.stop(stop)
    }
  }
  // The mains under it all.
  for (const [hz, level] of [
    [60, 0.3],
    [120, 0.15],
    [180, 0.08],
  ] as const) {
    tone(hz, 'sine', level)
  }
}

/** A startup chime: detuned organ saws on a wide major chord, a quick swell, a long ring. */
export function chime(ctx: BaseAudioContext, out: AudioNode, t0: number) {
  const at = t0 + s(CHIME.at)
  const end = at + s(CHIME.ringMs)
  const low = ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.setValueAtTime(1200, at)
  low.frequency.exponentialRampToValueAtTime(5000, at + 0.05)
  low.frequency.exponentialRampToValueAtTime(700, end)
  const env = ctx.createGain()
  env.gain.setValueAtTime(0.0001, at)
  env.gain.exponentialRampToValueAtTime(0.35, at + 0.03)
  env.gain.setTargetAtTime(0.22, at + 0.03, 0.4)
  env.gain.exponentialRampToValueAtTime(0.001, end)
  const wet = ctx.createGain()
  wet.gain.value = 0.45
  low.connect(env).connect(out)
  env
    .connect(room(ctx, 3, 2.5))
    .connect(wet)
    .connect(out)
  CHIME.hz.forEach((hz, i) => {
    for (const cents of [-6, 6]) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = hz
      osc.detune.value = cents
      const mix = ctx.createGain()
      // The top octave is a sheen, not a voice.
      mix.gain.value = i === CHIME.hz.length - 1 ? 0.02 : 0.06
      osc.connect(mix).connect(low)
      osc.start(at)
      osc.stop(end + 0.1)
    }
  })
}
