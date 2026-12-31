export const s = (ms: number) => ms / 1000

/** A second of white noise, shared by every hit in one render. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

/** Soft clipping: the original's grit is a synth driven hard, not added noise. */
export function drive(ctx: BaseAudioContext, amount: number): WaveShaperNode {
  const shaper = ctx.createWaveShaper()
  const curve = new Float32Array(1024)
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1
    curve[i] = Math.tanh(amount * x) / Math.tanh(amount)
  }
  shaper.curve = curve
  return shaper
}

export function envelope(
  ctx: BaseAudioContext,
  at: number,
  peak: number,
  hold: number,
  release: number,
) {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(peak, at + 0.005)
  gain.gain.setTargetAtTime(peak * 0.35, at + 0.005, hold / 2)
  gain.gain.setTargetAtTime(0, at + hold, release / 3)
  return gain
}

/** A decaying noise tail, the room a snare is struck in. */
export function room(ctx: BaseAudioContext, seconds: number, decay: number): ConvolverNode {
  const length = Math.floor(ctx.sampleRate * seconds)
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel)
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay
    }
  }
  const convolver = ctx.createConvolver()
  convolver.buffer = impulse
  return convolver
}
