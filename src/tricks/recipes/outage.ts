import { readSlider } from '../params'
import type { Cue, Recipe, TrickParams } from '../types'

const DEFAULTS = { cruiseS: 10, sparkS: 5 }

const CRUISE = {
  key: 'cruiseS',
  label: 'Full speed for (s)',
  kind: 'slider',
  min: 3,
  max: 30,
  step: 1,
} as const

const SPARK = {
  key: 'sparkS',
  label: 'Sparks build for (s)',
  kind: 'slider',
  min: 1,
  max: 10,
  step: 0.5,
} as const

export const outage: Recipe = {
  id: 'outage',
  name: 'The wheel shorts out',
  description:
    'The wheel spins at full speed while sparks escalate, blows, and the room goes dark; the lights flicker back and the spin carries on. One per spin: the first one listed runs.',
  defaults: DEFAULTS,
  fields: [CRUISE, SPARK],

  provides: () => [],
  resolve: () => [],

  cues(params: TrickParams): Cue[] {
    const cruiseS = readSlider(params, CRUISE, DEFAULTS.cruiseS)
    const sparkS = readSlider(params, SPARK, DEFAULTS.sparkS)
    return [{ kind: 'outage', cruiseMs: cruiseS * 1000, sparkMs: sparkS * 1000 }]
  },

  writes: () => [],
  validate: () => null,
}
