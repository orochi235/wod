import { parseHex } from '../../color/hex'
import type { WedgeIndex } from '../../compose/types'
import { EASING_OPTIONS } from '../../keyframes/easing'
import type { Morph } from '../../wheel/types'
import { readEasing, readString, readStringArray, readUnit } from '../params'
import { isSelectorToken, resolveTargets } from '../targets'
import type { Recipe, RecipeContext, TrickParams, Write } from '../types'

const DEFAULTS = { targets: [], toColor: '#888888', startAt: 0.5, easing: 'easeInOut' as const }

export const recolor: Recipe = {
  id: 'recolor',
  name: 'Named wedges change color',
  description: 'The chosen wedges fade to a new color. Weights are untouched.',
  defaults: DEFAULTS,
  fields: [
    { key: 'targets', label: 'Wedges', kind: 'segments' },
    { key: 'toColor', label: 'Final color', kind: 'color' },
    { key: 'startAt', label: 'Starts at', kind: 'slider', min: 0, max: 1, step: 0.05 },
    { key: 'easing', label: 'Easing', kind: 'select', options: EASING_OPTIONS },
  ],

  provides: () => [],

  resolve(params: TrickParams, ctx: RecipeContext): Morph[] {
    const toColor = readString(params, 'toColor', DEFAULTS.toColor)
    const startAt = readUnit(params, 'startAt', DEFAULTS.startAt)
    const easing = readEasing(params, 'easing', DEFAULTS.easing)

    return resolveTargets(readStringArray(params, 'targets'), ctx).map((segment) => {
      // An explicit at:0 keyframe is required. `morph.ts` only synthesizes an
      // implicit base when the segment already carries the property, and a lone
      // late keyframe would otherwise apply from the first frame.
      const from = segment.color ?? '#888888'
      return {
        segmentId: segment.id,
        durationMs: ctx.durationMs,
        easing,
        keyframes: [
          { at: 0, color: from },
          { at: startAt, color: from },
          { at: 1, color: toColor },
        ],
      }
    })
  },

  writes(params: TrickParams, ctx: RecipeContext): Write[] {
    return resolveTargets(readStringArray(params, 'targets'), ctx).map((segment) => ({
      segmentId: segment.id,
      property: 'color' as const,
    }))
  },

  validate(params: TrickParams, wedges: WedgeIndex): string | null {
    // A token resolving to nothing is the normal state while authoring with no
    // meeting running. Reporting it would badge every preset as broken.
    const missing = readStringArray(params, 'targets').filter(
      (id) => !isSelectorToken(id) && !wedges.has(id),
    )
    if (missing.length > 0) return `unknown wedge: ${missing.join(', ')}`

    // The color channel reads hex only; a named color would hold its start color all spin.
    const toColor = readString(params, 'toColor', DEFAULTS.toColor)
    return parseHex(toColor) ? null : `not a hex color: ${toColor}`
  },
}
