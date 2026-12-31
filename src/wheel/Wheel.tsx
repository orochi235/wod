import type { Ref } from 'react'
import { useId, useMemo, useRef } from 'react'
import type { Motion } from '../clock/motion'
import type { RetainedIds } from '../color/colors'
import { wantsInverseInk } from '../color/ink'
import type { Hub } from '../preset/types'
import type { Breakpoint } from '../slice/breakpoints'
import { createFit } from '../slice/fit'
import { sourceFor } from '../slice/fonts/load'
import { facesUsed } from '../slice/fonts/usage'
import { createMeasure } from '../slice/measure'
import { getSlice, instancesUsed, resolveInstance } from '../slice/registry'
import type { SliceInstance } from '../slice/types'
import type { Transitions } from '../transition/types'
import { usePresence } from '../transition/usePresence'
import type { PegSchedule } from './conductor'
import { type Arc, arcPath, arcs, pointAt } from './geometry'
import { HubEmblem } from './HubEmblem'
import type { Melody } from './melody'
import { panelPath } from './panel'
import { SliceElements } from './SliceElements'
import type { Theme } from './theme'
import { partOn, pegsOn } from './theme'
import { styleOfTheme } from './themeStyle'
import { flat } from './themes/flat'
import type { Segment } from './types'
import { useFaces } from './useFaces'
import { useFlapper } from './useFlapper'
import { WheelPaints } from './WheelPaints'
import './Wheel.css'

export type WheelProps = {
  /** The page's clock and mixes. The flapper reads the wheel's angle from it. */
  motion: Motion
  segments: Segment[]
  radius?: number
  rotationDeg?: number
  rotorRef?: Ref<SVGGElement>
  transitions?: Transitions
  /** The wheel's default layout. A segment's own `slice` beats it. */
  slice?: SliceInstance
  /** Widths that get a layout of their own. A wedge matching none takes `slice`. */
  breakpoints?: Breakpoint[]
  /**
   * Geometry the layouts resolve against, when it differs from what is drawn.
   * A morph changes weights every frame; resolving against those would pop
   * labels between orientations mid-spin.
   */
  layoutFrom?: Segment[]
  /** Registers a level group by segment id so a spin can counter-rotate it. */
  levelRef?: (id: string, restingDeg: number) => (element: SVGGElement | null) => void
  /**
   * Something other than the roster owns the geometry, so presences settle and
   * stay settled. Takes the condition rather than the cause: a running spin and
   * a landed frame not yet released both mean it.
   */
  held?: boolean
  /**
   * Receives the ids this wheel is drawing, including wedges animating out.
   * Written during render, so reading it during your own render is the intended
   * use. One wheel per ref: two wheels
   * given the same ref overwrite each other, and an unmounted wheel leaves its
   * last set in place.
   */
  retainedRef?: RetainedIds
  /** Which look to wear. Absent is the flat look, which is what the wheel drew before themes. */
  theme?: Theme
  /** Silences the flapper without changing the look. */
  muted?: boolean
  /** A tune the flapper plays on the pegs, in place of its tick. */
  flapperMelody?: Melody | null
  /**
   * The current spin's pegs mapped onto the tune, read at each peg. Set it before
   * the spin's first peg; a new object starts the tune over.
   */
  flapperScheduleRef?: { current: PegSchedule | null }
  /** What sits on the hub cap. Absent leaves it the bare cap the look paints. */
  hub?: Hub
  /** Registers the hub group so a spin can turn it from outside the rotor. */
  riderRef?: (element: SVGGElement | null) => void
  /** Holds the flapper arm at this deflection instead of the wheel mix's, as a scrub does. */
  flapperDeg?: number
}

/**
 * How far the tip reaches past the rim. A physical pointer wants to just brush
 * each wedge as it goes by — enough to catch an edge, not enough to jam the
 * wheel — so this stays small on purpose.
 */
const POINTER_BITE = 3
const POINTER_LENGTH = 22
const POINTER_HALF_WIDTH = 12
/** The outer end, which is where a flicking pointer would pivot. */
const POINTER_BASE = POINTER_LENGTH - POINTER_BITE
// Two extra units so the base is not sitting exactly on the clip edge.
const VIEWBOX_PAD = POINTER_BASE + 2

const midDeg = (arc: { start: number; end: number }): number =>
  (arc.start + (arc.end - arc.start) / 2) * 360

/**
 * How far to turn a wedge's slice content to sit on the arc it is drawn at. The
 * layout fits against the wedge's full arc and bakes absolute coordinates from
 * it, so without this a `glyphRun` or a warped `path` stays on the arc's
 * original midline while the arc itself closes and slides out from under it.
 */
const carryDeg = (presence: Arc, layout: Arc): number =>
  Number((midDeg(presence) - midDeg(layout)).toFixed(3))

/** Empty for a wedge the look's own ink already reads on. */
const inkOf = (color: string | undefined): Record<string, string> =>
  wantsInverseInk(color) ? { '--label-ink': 'var(--wheel-label-inverse, #f7f3e8)' } : {}

export function Wheel({
  motion,
  segments,
  radius = 200,
  rotationDeg = 0,
  rotorRef,
  transitions,
  slice,
  breakpoints,
  layoutFrom,
  levelRef,
  held = false,
  retainedRef,
  theme = flat,
  muted = false,
  flapperMelody = null,
  flapperScheduleRef,
  hub,
  riderRef,
  flapperDeg,
}: WheelProps) {
  const emblemId = useId()
  // Per wheel, not per wedge: two wheels on one page draw the same segment ids,
  // and a clip path is resolved by id across the whole document.
  const clipBase = `wedge-${useId()}`
  const { drawn, wedgeRef } = usePresence(segments, transitions, held, motion, retainedRef)
  const pegs = pegsOn(
    theme,
    drawn.map((item) => item.arc),
  )
  const rim = partOn(theme, 'rim') ? theme.metrics.rimWidth : 0
  const half = radius + rim + VIEWBOX_PAD
  const viewBox = `${-half} ${-half} ${half * 2} ${half * 2}`

  const hasFlapper = partOn(theme, 'flapper')
  const armRef = useFlapper(motion, {
    shown: hasFlapper,
    silent: theme.flapper === 'silent',
    pegs,
    muted,
    melody: flapperMelody,
    scheduleRef: flapperScheduleRef,
    deg: flapperDeg,
  })

  // Every face a wedge is set in is a webfont, so the first render measures
  // whatever the fallback is. Every breakpoint's faces, not just the resolved
  // one's: a face requested only once a wedge reaches its breakpoint arrives
  // after that wedge has been measured against the fallback and cached.
  const faces = useMemo(
    () => facesUsed(instancesUsed(segments, slice, breakpoints), theme.font),
    [segments, slice, breakpoints, theme.font],
  )
  const faceLoaded = useFaces(faces)

  // One measurer per wheel, so the string cache outlives a render.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `faceLoaded` is the point — it is what retires the cache.
  const measure = useMemo(() => createMeasure(), [faceLoaded])
  const fit = useMemo(() => createFit(measure), [measure])

  // A departing wedge re-fitted against its closing arc would shrink its label
  // every frame. Written during render, idempotently — as `usePresence` does.
  const lastLayoutArcs = useRef(new Map<string, Arc>()).current
  for (const arc of arcs(layoutFrom ?? segments)) lastLayoutArcs.set(arc.id, arc)
  const stillDrawn = new Set(drawn.map((item) => item.segment.id))
  for (const id of [...lastLayoutArcs.keys()]) {
    if (!stillDrawn.has(id)) lastLayoutArcs.delete(id)
  }

  return (
    <svg
      className="wheel"
      viewBox={viewBox}
      role="img"
      aria-label="wheel"
      style={styleOfTheme(theme)}
    >
      <WheelPaints />
      {partOn(theme, 'stage') && (
        <rect
          className="wheel__stage-ground"
          x={-half}
          y={-half}
          width={half * 2}
          height={half * 2}
        />
      )}
      <g className={partOn(theme, 'shadow') ? 'wheel__body wheel__body--shadow' : 'wheel__body'}>
        {partOn(theme, 'rim') && (
          <circle className="wheel__rim" r={radius + theme.metrics.rimWidth} />
        )}
        {partOn(theme, 'face') && <circle className="wheel__face" r={radius} />}
        <g className="wheel__stage">
          <g
            className="wheel__rotor"
            transform={`rotate(${rotationDeg})`}
            ref={(node) => {
              if (typeof rotorRef === 'function') rotorRef(node)
              else if (rotorRef) rotorRef.current = node
            }}
          >
            {drawn.map(({ segment, arc: presenceArc }, index) => {
              const width = presenceArc.end - presenceArc.start
              if (!(width > 0)) return null

              const d = arcPath(presenceArc.start, presenceArc.end, radius)
              if (d === '') return null

              const layoutArc = lastLayoutArcs.get(segment.id) ?? presenceArc
              const instance = resolveInstance(
                segment,
                slice,
                breakpoints,
                layoutArc.end - layoutArc.start,
              )
              const authored = getSlice(instance.id)
              const elements = authored
                ? authored.draw(instance.params, {
                    segment,
                    arc: { start: layoutArc.start, end: layoutArc.end },
                    radius,
                    index,
                    count: drawn.length,
                    measure,
                    fit,
                    font: theme.font,
                    outlines: sourceFor,
                  })
                : []

              return (
                <g
                  key={segment.id}
                  ref={wedgeRef(segment.id, {
                    angle: midDeg(layoutArc),
                    radius,
                    pivot: radius * 0.6,
                  })}
                  className="wheel__wedge"
                  data-segment-id={segment.id}
                  style={inkOf(segment.color)}
                >
                  <path className="wheel__segment" d={d} fill={segment.color} />
                  {partOn(theme, 'divider') &&
                    // Both edges, not just the start: a wedge's fill covers half
                    // of any stroke already on the seam it shares, so each seam
                    // needs the stroke that comes after both of its fills.
                    [presenceArc.start, presenceArc.end].map((edge) => {
                      const [x2, y2] = pointAt(edge, radius)
                      return (
                        <line key={edge} className="wheel__divider" x1={0} y1={0} x2={x2} y2={y2} />
                      )
                    })}
                  {partOn(theme, 'panel') &&
                    (() => {
                      const panel = panelPath(
                        presenceArc.start,
                        presenceArc.end,
                        radius,
                        theme.metrics.panel,
                        Math.min(0.011, width * 0.13),
                      )
                      return panel === '' ? null : <path className="wheel__panel" d={panel} />
                    })()}
                  <clipPath id={`${clipBase}-${segment.id}`}>
                    <path d={d} />
                  </clipPath>
                  {/* Clipped outside the carry, so the clip stays on the drawn
                      arc rather than turning with the content it holds. */}
                  <g className="wheel__slice" clipPath={`url(#${clipBase}-${segment.id})`}>
                    <g transform={`rotate(${carryDeg(presenceArc, layoutArc)})`}>
                      <SliceElements
                        elements={elements}
                        arc={layoutArc}
                        radius={radius}
                        id={segment.id}
                        levelRef={levelRef?.(segment.id, -midDeg(layoutArc))}
                      />
                    </g>
                  </g>
                </g>
              )
            })}
            {pegs.map((turn) => {
              const [cx, cy] = pointAt(turn, radius + theme.metrics.rimWidth / 2)
              return (
                <circle
                  key={turn}
                  className="wheel__peg"
                  cx={cx}
                  cy={cy}
                  r={theme.metrics.pegRadius}
                />
              )
            })}
          </g>
        </g>
        {partOn(theme, 'inner-shadow') && <circle className="wheel__inner-shadow" r={radius} />}
        {partOn(theme, 'sheen') && (
          <circle className="wheel__sheen" r={radius + theme.metrics.rimWidth} />
        )}
        {partOn(theme, 'hub') && (
          // Outside the rotor, so the cap stays over the sheen the way it always
          // has. A spinning emblem rides the rotor's own track instead.
          <g
            className="wheel__hub-group"
            transform={hub?.spins ? `rotate(${rotationDeg})` : undefined}
            ref={hub?.spins ? riderRef : undefined}
          >
            <circle className="wheel__hub" r={theme.metrics.hubRadius} />
            {hub?.emblem && (
              <HubEmblem emblem={hub.emblem} radius={theme.metrics.hubRadius} id={emblemId} />
            )}
          </g>
        )}
      </g>
      {/* Apex inward: the tip is the thing that names a winner, so it points at
          the wedge rather than away from it, dipping just past the rim. */}
      {partOn(theme, 'pointer') && (
        <polygon
          className="wheel__pointer"
          points={`0,${-radius + POINTER_BITE} ${-POINTER_HALF_WIDTH},${-radius - POINTER_BASE} ${POINTER_HALF_WIDTH},${-radius - POINTER_BASE}`}
        />
      )}
      {hasFlapper && (
        <g
          className="wheel__flapper"
          transform={`translate(0 ${-(radius + theme.metrics.rimWidth + 20)})`}
        >
          <g className="wheel__flapper-arm" ref={armRef}>
            <rect x={-6} y={-10} width={12} height={11} rx={2.5} />
            <path
              d={`M -6.5 -1 L 6.5 -1 L 2.6 ${theme.metrics.rimWidth + 26} L -2.6 ${theme.metrics.rimWidth + 26} Z`}
            />
          </g>
        </g>
      )}
    </svg>
  )
}
