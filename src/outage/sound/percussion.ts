import { drive, room } from './nodes'

/** A fixed 0..1 per hit, so each one has its own character but replays the same. */
const vary = (n: number, salt: number): number => {
  const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** Ratios with no common root, so the partials never add up to a pitch. */
const METAL = [1, 1.47, 1.93, 2.61, 3.37, 4.12]

/**
 * Struck metal: inharmonic squares through a resonant band, an impact of noise,
 * a short feedback delay that rings like a pipe, and a sub thud under it. `hz`
 * sets how large the struck thing is; `n` gives it its own shape and ring.
 */
export function clank(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  gain: number,
  baseHz: number,
  n: number,
  noise: AudioBuffer,
) {
  const hz = baseHz * (0.8 + 0.4 * vary(n, 1))
  const decay = 0.25 + 0.6 * vary(n, 2)
  const stretch = 0.9 + 0.25 * vary(n, 3)
  const weight = 0.8 + 0.7 * vary(n, 4)

  const hit = ctx.createGain()
  hit.gain.value = gain
  hit.connect(drive(ctx, 3 + 3 * vary(n, 5))).connect(out)

  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = hz * (4 + 4 * vary(n, 6))
  band.Q.value = 0.8 + 2 * vary(n, 7)
  const ring = ctx.createGain()
  ring.gain.setValueAtTime(0, at)
  ring.gain.linearRampToValueAtTime(0.9, at + 0.001)
  ring.gain.exponentialRampToValueAtTime(0.25, at + 0.06)
  ring.gain.exponentialRampToValueAtTime(0.001, at + decay)
  band.connect(ring).connect(hit)
  METAL.forEach((ratio, i) => {
    const osc = ctx.createOscillator()
    osc.type = 'square'
    // Stretching the partials apart changes what the metal is, not just its size.
    osc.frequency.value = hz * ratio ** stretch
    const mix = ctx.createGain()
    mix.gain.value = 0.18 * (0.6 + 0.8 * vary(n, 10 + i))
    osc.connect(mix).connect(band)
    osc.start(at)
    osc.stop(at + decay + 0.05)
  })

  const impact = ctx.createBufferSource()
  impact.buffer = noise
  const snap = ctx.createBiquadFilter()
  snap.type = 'bandpass'
  snap.frequency.value = 1000 * (0.6 + 0.8 * vary(n, 9))
  const snapEnv = ctx.createGain()
  snapEnv.gain.setValueAtTime(1, at)
  snapEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.05)
  impact.connect(snap).connect(snapEnv).connect(hit)
  impact.start(at)
  impact.stop(at + 0.08)

  // The pipe: a few milliseconds of delay fed back on itself rings at its own pitch.
  const pipe = ctx.createDelay(0.1)
  pipe.delayTime.value = 1 / (hz * (1.3 + vary(n, 16)))
  const feedback = ctx.createGain()
  feedback.gain.setValueAtTime(0.6 + 0.3 * vary(n, 17), at)
  feedback.gain.linearRampToValueAtTime(0, at + decay)
  const damp = ctx.createBiquadFilter()
  damp.type = 'lowpass'
  damp.frequency.value = 2500 + 3000 * vary(n, 18)
  snapEnv.connect(pipe)
  ring.connect(pipe)
  pipe.connect(damp).connect(feedback).connect(pipe)
  const pipeOut = ctx.createGain()
  pipeOut.gain.value = 0.5
  damp.connect(pipeOut).connect(hit)

  const thud = ctx.createOscillator()
  thud.type = 'sine'
  thud.frequency.setValueAtTime(Math.max(45, hz * 1.2), at)
  thud.frequency.exponentialRampToValueAtTime(28 + 12 * vary(n, 19), at + 0.12)
  const thudEnv = ctx.createGain()
  thudEnv.gain.setValueAtTime(0, at)
  thudEnv.gain.linearRampToValueAtTime(1.2 * weight, at + 0.002)
  thudEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.2 + 0.25 * vary(n, 20))
  thud.connect(thudEnv).connect(out)
  thud.start(at)
  thud.stop(at + 0.5)

  // A hard room, left to ring: a factory, not a studio.
  const space = ctx.createGain()
  space.gain.value = 0.2 + 0.2 * vary(n, 21)
  ring
    .connect(room(ctx, 1.2, 2))
    .connect(space)
    .connect(out)
}

/**
 * A whack: a tight, punchy drum body, a broad slap and a hard stick crack,
 * saturated and almost dry. No wires, so it hits rather than sizzles.
 */
export function smack(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  gain: number,
  n: number,
  noise: AudioBuffer,
) {
  const hit = ctx.createGain()
  hit.gain.value = gain
  hit.connect(drive(ctx, 4)).connect(out)
  const space = ctx.createGain()
  space.gain.value = 0.04
  hit
    .connect(room(ctx, 0.25, 3))
    .connect(space)
    .connect(out)

  const tune = 0.95 + 0.1 * vary(n, 70)
  for (const [hz, level, life] of [
    [200, 1, 0.09],
    [330, 0.45, 0.06],
  ] as const) {
    const body = ctx.createOscillator()
    body.type = 'triangle'
    body.frequency.setValueAtTime(hz * tune * 1.25, at)
    body.frequency.exponentialRampToValueAtTime(hz * tune, at + 0.012)
    const env = ctx.createGain()
    env.gain.setValueAtTime(level, at)
    env.gain.exponentialRampToValueAtTime(0.001, at + life)
    body.connect(env).connect(hit)
    body.start(at)
    body.stop(at + life + 0.02)
  }

  // The whack: a broad slap of the stick flat on the head, loud and gone.
  const slap = ctx.createBufferSource()
  slap.buffer = noise
  const flat = ctx.createBiquadFilter()
  flat.type = 'bandpass'
  flat.frequency.value = 900 * (0.85 + 0.3 * vary(n, 71))
  flat.Q.value = 0.8
  const slapEnv = ctx.createGain()
  slapEnv.gain.setValueAtTime(2, at)
  slapEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.025)
  slap.connect(flat).connect(slapEnv).connect(hit)
  slap.start(at, vary(n, 72) * (noise.duration - 0.05), 0.05)

  // The stick: a hard crack at the very front.
  const stick = ctx.createBufferSource()
  stick.buffer = noise
  const edge = ctx.createBiquadFilter()
  edge.type = 'bandpass'
  edge.frequency.value = 3500
  const crack = ctx.createGain()
  crack.gain.setValueAtTime(1.4, at)
  crack.gain.exponentialRampToValueAtTime(0.001, at + 0.006)
  stick.connect(edge).connect(crack).connect(hit)
  stick.start(at, vary(n, 73) * (noise.duration - 0.02), 0.02)
}

/**
 * A rimshot: the stick catching head and rim at once. A sharp, bright tock with
 * a short cutting ring and little body under it.
 */
export function rimshot(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  gain: number,
  n: number,
  noise: AudioBuffer,
) {
  const hit = ctx.createGain()
  hit.gain.value = gain
  hit.connect(out)
  const space = ctx.createGain()
  space.gain.value = 0.12
  hit
    .connect(room(ctx, 0.4, 3))
    .connect(space)
    .connect(out)

  const tune = 0.97 + 0.06 * vary(n, 80)
  for (const [hz, level, life] of [
    [470, 1, 0.05],
    [1720, 0.6, 0.035],
    [2650, 0.3, 0.025],
  ] as const) {
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = hz * tune
    const env = ctx.createGain()
    env.gain.setValueAtTime(level, at)
    env.gain.exponentialRampToValueAtTime(0.001, at + life)
    osc.connect(env).connect(hit)
    osc.start(at)
    osc.stop(at + life + 0.01)
  }

  const crack = ctx.createBufferSource()
  crack.buffer = noise
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 3000
  band.Q.value = 1.2
  const crackEnv = ctx.createGain()
  crackEnv.gain.setValueAtTime(1.6, at)
  crackEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.04)
  crack.connect(band).connect(crackEnv).connect(hit)
  crack.start(at, vary(n, 81) * (noise.duration - 0.05), 0.05)
}

/** A valve's clack: a few fixed partials, the same every stroke, as a machined part is. */
const VALVE = [
  [1, 1],
  [1.51, 0.6],
  [2.23, 0.35],
] as const

/**
 * One stroke of a big, well-built engine: a heavy thunk, a chug of the body, a
 * valve's clean clack and a puff of steam after it. Strokes alternate between
 * two tunings, as a two-stroke does, and climb in pitch and weight across the
 * run as the machine comes up to speed. Nothing is randomized: it is machined.
 */
export function piston(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  gain: number,
  stroke: number,
  of: number,
  noise: AudioBuffer,
) {
  const progress = of > 1 ? stroke / (of - 1) : 1
  const tune = (stroke % 2 === 0 ? 1 : 1.12) * (1 + 0.2 * progress)
  const weight = gain * (0.85 + 0.35 * progress)

  const hit = ctx.createGain()
  hit.gain.value = weight
  hit.connect(drive(ctx, 2)).connect(out)
  const space = ctx.createGain()
  space.gain.value = 0.03
  hit
    .connect(room(ctx, 0.3, 3))
    .connect(space)
    .connect(out)

  // The strike: the piston's face meeting the head, before anything else sounds.
  const strike = ctx.createBufferSource()
  strike.buffer = noise
  const face = ctx.createBiquadFilter()
  face.type = 'highpass'
  face.frequency.value = 1000
  const strikeEnv = ctx.createGain()
  strikeEnv.gain.setValueAtTime(1.8, at)
  strikeEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.004)
  strike.connect(face).connect(strikeEnv).connect(hit)
  strike.start(at, (stroke * 0.211) % (noise.duration - 0.01), 0.01)

  // The punch: the thunk lands high and drops fast, which is what makes it hit.
  const thunk = ctx.createOscillator()
  thunk.type = 'sine'
  thunk.frequency.setValueAtTime(140 * tune, at)
  thunk.frequency.exponentialRampToValueAtTime(45 * tune, at + 0.03)
  const thunkEnv = ctx.createGain()
  thunkEnv.gain.setValueAtTime(1.3, at)
  thunkEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.14)
  thunk.connect(thunkEnv).connect(hit)
  thunk.start(at)
  thunk.stop(at + 0.16)

  const chug = ctx.createOscillator()
  chug.type = 'square'
  chug.frequency.value = 110 * tune
  const chugTone = ctx.createBiquadFilter()
  chugTone.type = 'lowpass'
  chugTone.frequency.value = 600
  const chugEnv = ctx.createGain()
  chugEnv.gain.setValueAtTime(0.35, at)
  chugEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.05)
  chug.connect(chugTone).connect(chugEnv).connect(hit)
  chug.start(at)
  chug.stop(at + 0.07)

  const clack = ctx.createBiquadFilter()
  clack.type = 'bandpass'
  clack.frequency.value = 900 * tune
  clack.Q.value = 1.5
  const clackEnv = ctx.createGain()
  clackEnv.gain.setValueAtTime(0.7, at)
  clackEnv.gain.exponentialRampToValueAtTime(0.001, at + 0.05)
  clack.connect(clackEnv).connect(hit)
  for (const [ratio, level] of VALVE) {
    const osc = ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.value = 400 * tune * ratio
    const mix = ctx.createGain()
    mix.gain.value = 0.25 * level
    osc.connect(mix).connect(clack)
    osc.start(at)
    osc.stop(at + 0.09)
  }

  // The steam: a short breath out just after the stroke.
  const puff = ctx.createBufferSource()
  puff.buffer = noise
  const steam = ctx.createBiquadFilter()
  steam.type = 'bandpass'
  steam.frequency.value = 5500
  steam.Q.value = 0.8
  const puffEnv = ctx.createGain()
  const breath = at + 0.02
  puffEnv.gain.setValueAtTime(0, at)
  puffEnv.gain.linearRampToValueAtTime(0.08, breath + 0.015)
  puffEnv.gain.exponentialRampToValueAtTime(0.001, breath + 0.1)
  puff.connect(steam).connect(puffEnv).connect(hit)
  puff.start(at, (stroke * 0.137) % (noise.duration - 0.2), 0.2)
}
