import type { Origin } from '../compose/types'
import type { Segment } from '../wheel/types'
import { DEFAULT_PALETTE } from './palette'

export type ColorContext = {
  index: number
  count: number
  /** Colors already spoken for this pass, so a pick cannot duplicate one. */
  taken: ReadonlySet<string>
  origin: Origin | undefined
  palette: readonly string[]
}

/** Returning undefined falls through to the default palette assignment. */
export type ChooseColor = (segment: Segment, ctx: ColorContext) => string | undefined

/** Ids a wheel is still drawing, including wedges animating out. */
export type RetainedIds = { current: ReadonlySet<string> }

export type ColorState = {
  previous: ReadonlyMap<string, string>
  retained: ReadonlySet<string>
  choose?: ChooseColor
}

export const EMPTY_COLOR_STATE: ColorState = {
  previous: new Map(),
  retained: new Set(),
}

/**
 * The swatch to repeat for the wedge at `index`: the one whose nearest holder is
 * furthest around the wheel, so a repeat never touches its original while the
 * palette holds more than two colors. A swatch on a wedge still exiting comes last.
 */
function repeatSwatch(
  index: number,
  /** Colors in draw order; a wedge not reached yet has none. */
  fills: readonly (string | undefined)[],
  exiting: ReadonlySet<string>,
): string {
  let best = DEFAULT_PALETTE[0]
  let bestScore = -1
  for (const swatch of DEFAULT_PALETTE) {
    let score = fills.length
    fills.forEach((fill, at) => {
      if (fill !== swatch) return
      const steps = Math.abs(at - index)
      score = Math.min(score, steps, fills.length - steps)
    })
    // An exiting wedge's swatch beats only one that touches, whose score is 1.
    if (exiting.has(swatch)) score = Math.min(score, 1.5)
    if (score > bestScore) {
      best = swatch
      bestScore = score
    }
  }
  return best
}

/**
 * Assigns a palette color to every wedge that has none, keeping a wedge on the
 * swatch it already had. `retained` names wedges that have left the roster but
 * are still being drawn, whose swatches stay reserved for the length of an exit.
 *
 * The returned map holds default assignments only — never authored or chosen
 * colors, which are recomputed each pass so a consumer's mapping can change.
 * A chosen color releases the wedge's stored swatch, so nothing keeps a
 * reservation nobody paints.
 */
export function assignColors(
  segments: Segment[],
  origins: ReadonlyMap<string, Origin>,
  state: ColorState,
): { segments: Segment[]; colors: Map<string, string> } {
  const { previous, retained, choose } = state
  const present = new Set<string>()
  for (const segment of segments) present.add(segment.id)
  const keep = new Set<string>([...retained, ...present])

  const authored = new Set<string>()
  for (const segment of segments) {
    if (segment.color !== undefined) authored.add(segment.color)
  }

  const colors = new Map<string, string>()
  for (const [id, color] of previous) {
    if (keep.has(id) && !(present.has(id) && authored.has(color))) colors.set(id, color)
  }

  const taken = new Set<string>([...colors.values(), ...authored])
  const chosen = new Map<string, string>()
  segments.forEach((segment, index) => {
    if (segment.color !== undefined) return
    const picked = choose?.(segment, {
      index,
      count: segments.length,
      taken,
      origin: origins.get(segment.id),
      palette: DEFAULT_PALETTE,
    })
    if (picked !== undefined) {
      chosen.set(segment.id, picked)
      taken.add(picked)
    }
  })

  const exiting = new Set<string>()
  for (const [id, color] of colors) {
    if (!present.has(id)) exiting.add(color)
  }
  const fills = segments.map(
    (segment) => segment.color ?? chosen.get(segment.id) ?? colors.get(segment.id),
  )

  const out = segments.map((segment, index) => {
    if (segment.color !== undefined) return segment
    const picked = chosen.get(segment.id)
    if (picked !== undefined) {
      colors.delete(segment.id)
      return { ...segment, color: picked }
    }
    let color = colors.get(segment.id)
    if (color === undefined) {
      color =
        DEFAULT_PALETTE.find((swatch) => !taken.has(swatch)) ?? repeatSwatch(index, fills, exiting)
      fills[index] = color
      colors.set(segment.id, color)
      taken.add(color)
    }
    return { ...segment, color }
  })

  return { segments: out, colors }
}
