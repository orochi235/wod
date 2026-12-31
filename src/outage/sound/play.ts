import type { Kit, KitSound } from '../kit'
import { CHIME, CHORD, CLANKS, DEAD_HUM, DRONE, HITS, SWOOPS } from '../schedule'
import { chime, chord } from './chord'
import { deadHum, drone, hum, swoop } from './machine'
import { drive, noiseBuffer, s } from './nodes'
import { clank, piston, rimshot, smack } from './percussion'

/**
 * Plays a recorded one-shot. `rate` pitches it, slower being lower and heavier.
 * Returns false when the kit has no such sound, so the caller can fall back.
 */
function sample(
  ctx: BaseAudioContext,
  out: AudioNode,
  kit: Kit,
  name: KitSound,
  at: number,
  gain: number,
  rate = 1,
): boolean {
  const buffer = kit[name]
  if (!buffer) return false
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = rate
  const level = ctx.createGain()
  level.gain.value = gain
  source.connect(level).connect(out)
  source.start(at)
  return true
}

/** How loud the passage plays when it isn't muted. */
export const OUTAGE_VOLUME = 0.6

export type PlayOptions = {
  volume?: number
  /** Recorded drums to play the percussion on. Without it, every hit is synthesized. */
  kit?: Kit
  /**
   * Ids from the schedule to leave out, for auditioning one part at a time.
   * Defaults to the chime, the chord's alternative.
   */
  skip?: ReadonlySet<string>
}

/**
 * Schedules the whole passage with the pop at context time `when`. Returns the
 * gain everything runs through, so a caller can mute it mid-flight.
 */
export function playOutage(
  ctx: BaseAudioContext,
  when: number,
  { volume = OUTAGE_VOLUME, skip = new Set([CHIME.id]), kit = {} }: PlayOptions = {},
): GainNode {
  const master = ctx.createGain()
  master.gain.value = volume
  const squash = ctx.createDynamicsCompressor()
  master.connect(squash).connect(ctx.destination)

  const noise = noiseBuffer(ctx)
  const grit = drive(ctx, 3)
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 2600
  grit.connect(tone).connect(master)

  for (const sw of SWOOPS) {
    if (skip.has(sw.id)) continue
    // Rises stay clean: through the drive, a hum turns into a bark.
    if (sw.to > sw.from) hum(ctx, master, when, sw, noise)
    else swoop(ctx, grit, when, sw, noise)
  }
  HITS.forEach((hit, index) => {
    if (skip.has(hit.id)) return
    const at = when + s(hit.at)
    if (hit.sound === 'whack') smack(ctx, master, at, hit.gain * 2.2, index, noise)
    else if (hit.sound === 'piston') {
      // A kick and a low tom's rimshot are the weight; the synth keeps the machine on top.
      const heavy = sample(ctx, master, kit, 'kick', at, hit.gain * 1.3)
      sample(ctx, master, kit, 'tom-rimshot', at, hit.gain * 1.1, 0.85 + 0.05 * (hit.stroke % 2))
      piston(ctx, master, at, hit.gain * (heavy ? 0.7 : 1.6), hit.stroke, hit.of, noise)
    } else if (hit.sound === 'rimshot') {
      const take = index % 2 === 0 ? 'rimshot' : 'rimshot-soft'
      if (!sample(ctx, master, kit, take, at, hit.gain * 1.6)) {
        rimshot(ctx, master, at, hit.gain * 1.4, index, noise)
      }
    } else {
      // The stick's body under the metal, pitched down with the size of the metal.
      const body = sample(
        ctx,
        master,
        kit,
        'stickshot',
        at,
        hit.gain,
        Math.min(1, hit.hz / 110) * 0.8,
      )
      clank(ctx, master, at, hit.gain * (body ? 0.7 : 1), hit.hz, index, noise)
    }
  })

  CLANKS.forEach((c, i) => {
    if (skip.has(c.id)) return
    const at = when + s(c.at)
    const body = sample(ctx, master, kit, 'stickshot', at, 1, Math.min(1, c.hz / 110) * 0.8)
    clank(ctx, master, at, body ? 0.7 : 1, c.hz, 200 + i, noise)
  })
  if (!skip.has(DRONE.id)) drone(ctx, grit, when)
  if (!skip.has(DEAD_HUM.id)) deadHum(ctx, master, when)
  if (!skip.has(CHORD.id)) chord(ctx, master, when, noise)
  if (!skip.has(CHIME.id)) chime(ctx, master, when)
  return master
}
