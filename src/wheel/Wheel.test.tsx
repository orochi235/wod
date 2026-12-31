import { act, render, screen } from '@testing-library/react'
import { Profiler } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { WHEEL } from '../clock/motion'
import { fakeMotion } from '../clock/testing'
import type { SliceInstance } from '../slice/types'
import { anglePatch } from '../spin/anglePatch'
import { flat } from './themes/flat'
import { wof } from './themes/wof'
import type { Segment } from './types'
import { Wheel } from './Wheel'

// Never stepped: tests that watch a transition mid-flight use installClock().
const { motion } = fakeMotion()

const segments: Segment[] = [
  { id: 'a', label: 'Ana', weight: 1, color: '#ff0000' },
  { id: 'b', label: 'Ben', weight: 1, color: '#00ff00' },
]

/**
 * A hand-stepped motion, so a test can watch a transition mid-flight rather
 * than only on the frame it starts. `advance` moves it forward by `ms`.
 */
function installClock() {
  const fake = fakeMotion()
  let now = 0
  return {
    motion: fake.motion,
    advance(ms: number) {
      now += ms
      act(() => fake.step(now))
    },
    restore() {},
  }
}

/**
 * One label for every wedge, so two wedges of equal arc fit identically and a
 * test can compare them. Stay at five wedges or more: "Cal Whitmore" saturates
 * the `maxSize` cap of 26 anywhere above about a fifth of the wheel, and two
 * clamped sizes match however wrong the arc feeding them was.
 */
const roster = (ids: string[]): Segment[] =>
  ids.map((id) => ({ id, label: 'Cal Whitmore', weight: 1 }))

/** Arriving and leaving both animate the arc, which is what moves a fit. */
const opening = {
  enter: { id: 'shrink' as const, params: { durationMs: 400, staggerMs: 0 } },
  exit: { id: 'shrink' as const, params: { durationMs: 400, staggerMs: 0 } },
}

const labelSize = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-segment-id="${id}"] text.wheel__label`)?.getAttribute('font-size')

/**
 * What each wedge spells. The default layout sets a name glyph by glyph, so no
 * single node carries the word and only the wedge's own text content has it.
 */
const spelled = (container: HTMLElement): string[] =>
  [...container.querySelectorAll('.wheel__wedge')].map((node) => node.textContent ?? '')

/**
 * How far a wedge's slice content is turned off the arc it was laid out in.
 * Zero for a settled wedge; the drift between the two arcs while one moves.
 */
const carry = (container: HTMLElement, id: string): number => {
  const group = container.querySelector(`[data-segment-id="${id}"] .wheel__slice > g`)
  const match = /rotate\((-?[\d.]+)\)/.exec(group?.getAttribute('transform') ?? '')
  return match ? Number(match[1]) : Number.NaN
}

/** The guide path a curved label is set along, which the layout shapes. */
const guide = (container: HTMLElement, id: string): string | null =>
  container.querySelector(`[data-segment-id="${id}"] .wheel__slice path[id]`)?.getAttribute('d') ??
  null

/** The layout that fits one run through `ctx.fit`, which the sizes below are of. */
const AUTO: SliceInstance = { id: 'auto', params: {} }

describe('Wheel', () => {
  it('renders one path per weighted segment', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} />)
    expect(container.querySelectorAll('path.wheel__segment')).toHaveLength(2)
  })

  it('renders segment labels', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} />)
    expect(spelled(container)).toEqual(['Ana', 'Ben'])
  })

  it('applies segment color as a fill attribute rather than an inline style', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} />)
    const first = container.querySelector('path.wheel__segment')
    expect(first?.getAttribute('fill')).toBe('#ff0000')
    expect(first?.getAttribute('style')).toBeNull()
  })

  it('omits zero-weight segments entirely', () => {
    const withGhost: Segment[] = [...segments, { id: 'ghost', label: 'hidden', weight: 0 }]
    const { container } = render(<Wheel motion={motion} segments={withGhost} />)
    expect(container.querySelectorAll('path.wheel__segment')).toHaveLength(2)
    expect(screen.queryByText('hidden')).not.toBeInTheDocument()
  })

  it('renders a single full-weight segment as one full ring', () => {
    const solo: Segment[] = [
      { id: 'beer', label: 'free beer', weight: 1 },
      { id: 'a', label: 'Ana', weight: 0 },
    ]
    const { container } = render(<Wheel motion={motion} segments={solo} />)
    const paths = container.querySelectorAll('path.wheel__segment')
    expect(paths).toHaveLength(1)
    expect(paths[0].getAttribute('d')).not.toBe('')
  })

  it('applies rotation to the wheel group', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} rotationDeg={90} />)
    expect(container.querySelector('g.wheel__rotor')?.getAttribute('transform')).toBe('rotate(90)')
  })

  it('renders nothing spinnable when there are no segments', () => {
    const { container } = render(<Wheel motion={motion} segments={[]} />)
    expect(container.querySelectorAll('path.wheel__segment')).toHaveLength(0)
  })

  it('gives every wedge the same handedness, whatever half it sits on', () => {
    const four: Segment[] = ['n', 'e', 's', 'w'].map((id) => ({
      id,
      label: id.toUpperCase(),
      weight: 1,
      slice: { id: 'radial' as const, params: {} },
    }))
    const { container } = render(<Wheel motion={motion} segments={four} />)
    const transforms = [...container.querySelectorAll('text.wheel__label')].map(
      (t) => t.getAttribute('transform') ?? '',
    )
    expect(transforms).toHaveLength(4)
    // A per-position flip is what makes a label's orientation depend on who
    // else is on the wheel, which a live roster changes constantly.
    expect(transforms.every((t) => t.endsWith('rotate(-90)'))).toBe(true)
  })

  it('draws a label through the resolved layout', () => {
    const { container } = render(
      <Wheel motion={motion} segments={[{ id: 'a', label: 'Willie Dustice', weight: 1 }]} />,
    )
    // The name plate splits the label and capitalises the surname.
    expect(container.textContent).toContain('WillieDUSTICE')
  })

  it('honors a per-segment layout override', () => {
    const { container } = render(
      <Wheel
        motion={motion}
        segments={[
          { id: 'a', label: 'Todd Bonzalez', weight: 1, slice: { id: 'radial', params: {} } },
        ]}
      />,
    )
    expect(container.querySelector('textPath')).toBeNull()
  })

  it('resolves layouts against layoutFrom when given one', () => {
    const drawn: Segment[] = [
      { id: 'a', label: 'Scott Dourque', weight: 0.02 },
      { id: 'b', label: 'Shown Furcotte', weight: 100 },
    ]
    const settled: Segment[] = [
      { id: 'a', label: 'Scott Dourque', weight: 1 },
      { id: 'b', label: 'Shown Furcotte', weight: 1 },
    ]
    const { container } = render(<Wheel motion={motion} segments={drawn} layoutFrom={settled} />)
    expect(container.textContent).toContain('ScottDOURQUE')
  })

  it('tags each wedge with its segment id, so a transition can find it', () => {
    const { container } = render(
      <Wheel
        motion={motion}
        segments={[
          { id: 'ana', label: 'Ana', weight: 1 },
          { id: 'ben', label: 'Ben', weight: 1 },
        ]}
      />,
    )
    expect(container.querySelector('[data-segment-id="ana"]')).not.toBeNull()
    expect(container.querySelector('[data-segment-id="ben"]')).not.toBeNull()
  })

  it('wraps the rotor in a stage, so a wheel-scope transform never fights the rotation', () => {
    const { container } = render(
      <Wheel motion={motion} segments={[{ id: 'ana', label: 'Ana', weight: 1 }]} />,
    )
    const stage = container.querySelector('.wheel__stage')
    expect(stage?.querySelector('.wheel__rotor')).not.toBeNull()
  })

  it('fits a label against the layout arc, not the arc it is drawn at', () => {
    const clock = installClock()
    try {
      // Five at rest, then a sixth joins: only the newcomer's arc is moving, so
      // its layout arc (a sixth of the wheel, fitting at 18.88) and its presence
      // arc (0.5/5.5 of it, halfway through a shrink, fitting at 10.29)
      // disagree, and neither is near the size cap that would hide the gap.
      const { container, rerender } = render(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(1000)

      rerender(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli', 'cal'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(200)

      expect(labelSize(container, 'cal')).toBe('18.88')
      expect(labelSize(container, 'ana')).toBe('18.88')
    } finally {
      clock.restore()
    }
  })

  it('keeps a departing wedge on the layout arc it last had', () => {
    const clock = installClock()
    try {
      const { container, rerender } = render(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli', 'cal'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(1000)
      expect(labelSize(container, 'cal')).toBe('18.88')

      rerender(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(200)

      // Gone from the roster, so there is no layout arc to look up — only the
      // one it had while it was still on the wheel.
      expect(container.querySelector('[data-segment-id="cal"]')).not.toBeNull()
      expect(labelSize(container, 'cal')).toBe('18.88')
      // The survivors have grown to a fifth each, so 18.88 is a size nothing
      // else on the wheel now holds.
      expect(labelSize(container, 'ana')).toBe('22.65')
    } finally {
      clock.restore()
    }
  })

  it('carries a departing wedge label onto the arc it is drawn at', () => {
    const clock = installClock()
    try {
      const { container, rerender } = render(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli', 'cal'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(1000)
      const settled = guide(container, 'cal')

      rerender(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(200)

      // cal keeps the layout arc it had as a sixth of six, centered at 330°.
      // Holding half its weight against five whole ones, it is drawn on the
      // last 0.0909 of the wheel, centered at 343.64° — and the label baked
      // against 330° has to turn the difference to stay on its own wedge.
      expect(carry(container, 'cal')).toBeCloseTo(13.64, 1)
      // The carry is the whole of the difference. Re-placing the label against
      // the closing arc as well would move it twice, and shorten the path it
      // is set along under a run already fit for the full one.
      expect(guide(container, 'cal')).toBe(settled)
    } finally {
      clock.restore()
    }
  })

  it('leaves a settled wedge label where the layout put it', () => {
    const { container } = render(
      <Wheel motion={motion} segments={roster(['ana', 'ben'])} slice={AUTO} />,
    )
    expect(carry(container, 'ana')).toBe(0)
  })

  it('clips a wedge label to the arc the wedge is drawn at', () => {
    const clock = installClock()
    try {
      const { container, rerender } = render(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli', 'cal'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(1000)

      rerender(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli'])}
          transitions={opening}
          slice={AUTO}
        />,
      )
      clock.advance(200)

      // A label fit for the full arc is wider than the closing one, so what
      // stops it painting over the neighbor is the wedge's own outline.
      const wedge = container.querySelector('[data-segment-id="cal"]')
      const clip = wedge?.querySelector('clipPath')
      expect(clip?.querySelector('path')?.getAttribute('d')).toBe(
        wedge?.querySelector('path.wheel__segment')?.getAttribute('d'),
      )
      const slice = wedge?.querySelector('.wheel__slice')
      expect(slice?.getAttribute('clip-path')).toBe(`url(#${clip?.id})`)
      expect(slice?.querySelector('text.wheel__label')).not.toBeNull()
    } finally {
      clock.restore()
    }
  })

  it('registers a level element at its layout angle, not the one it is passing through', () => {
    const clock = installClock()
    try {
      const level: SliceInstance = { id: 'auto', params: { frame: 'level' } }
      const seen = new Map<string, number>()
      const levelRef = (id: string, restingDeg: number) => {
        seen.set(id, restingDeg)
        return () => undefined
      }

      const { rerender } = render(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli'])}
          slice={level}
          levelRef={levelRef}
          transitions={opening}
        />,
      )
      clock.advance(1000)

      rerender(
        <Wheel
          motion={clock.motion}
          segments={roster(['ana', 'ben', 'cy', 'dee', 'eli', 'cal'])}
          slice={level}
          levelRef={levelRef}
          transitions={opening}
        />,
      )
      clock.advance(200)

      // Sixth of six: the last sixth of the wheel, centered at 330°. Drawn at
      // half its arc it is centred near 344°, which is what it must not report.
      expect(seen.get('cal')).toBeCloseTo(-330)
    } finally {
      clock.restore()
    }
  })
})

describe('parts', () => {
  it('draws no new part under the flat look', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={flat} />)
    expect(container.querySelector('.wheel__rim')).toBeNull()
    expect(container.querySelector('.wheel__hub')).toBeNull()
    expect(container.querySelector('.wheel__sheen')).toBeNull()
  })

  it('points at the winner with the notch under the flat look', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={flat} />)
    expect(container.querySelectorAll('.wheel__pointer')).toHaveLength(1)
    expect(container.querySelectorAll('.wheel__flapper')).toHaveLength(0)
  })

  // Both name the winner, so a look that hangs a flapper drops the notch.
  it('points at the winner with the flapper instead under a look that has one', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    expect(container.querySelectorAll('.wheel__flapper')).toHaveLength(1)
    expect(container.querySelectorAll('.wheel__pointer')).toHaveLength(0)
  })

  it('casts a shadow only for a look that asks for one', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    expect(container.querySelector('.wheel__body--shadow')).not.toBeNull()

    const flatWheel = render(<Wheel motion={motion} segments={segments} theme={flat} />)
    expect(flatWheel.container.querySelector('.wheel__body--shadow')).toBeNull()
  })

  it('draws the machinery under a look that asks for it', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    expect(container.querySelector('.wheel__rim')).not.toBeNull()
    expect(container.querySelector('.wheel__face')).not.toBeNull()
    expect(container.querySelector('.wheel__hub')).not.toBeNull()
    expect(container.querySelector('.wheel__sheen')).not.toBeNull()
  })

  it("puts the rim outside the face by the look's own metric", () => {
    const { container } = render(
      <Wheel motion={motion} segments={segments} radius={200} theme={wof} />,
    )
    const rim = container.querySelector('.wheel__rim')
    expect(rim?.getAttribute('r')).toBe(String(200 + wof.metrics.rimWidth))
  })

  it("sets the look's tokens on the wheel root", () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    const svg = container.querySelector('.wheel') as SVGElement
    expect(svg.style.getPropertyValue('--wheel-rim-fill')).toBe('url(#wheel-gold)')
  })

  it('defaults to the flat look with no theme at all', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} />)
    expect(container.querySelector('.wheel__rim')).toBeNull()
  })

  it('puts one peg on each wedge boundary', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    expect(container.querySelectorAll('.wheel__peg')).toHaveLength(2)
  })

  it('follows the roster as it grows', () => {
    const three = [...segments, { id: 'cy', label: 'Cy', weight: 1 }]
    const { container } = render(<Wheel motion={motion} segments={three} theme={wof} />)
    expect(container.querySelectorAll('.wheel__peg')).toHaveLength(3)
  })

  it('spaces a fixed count evenly instead, when a look asks for that', () => {
    const fixed = { ...wof, pegs: { kind: 'fixed' as const, count: 8 } }
    const { container } = render(<Wheel motion={motion} segments={segments} theme={fixed} />)
    expect(container.querySelectorAll('.wheel__peg')).toHaveLength(8)
  })

  it('draws a divider inside each wedge', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    const wedge = container.querySelector('.wheel__wedge')
    expect(wedge?.querySelector('.wheel__divider')).not.toBeNull()
  })

  it('draws a panel for a look that asks for one', () => {
    const panelled = { ...wof, parts: { ...wof.parts, panel: true } }
    const { container } = render(<Wheel motion={motion} segments={segments} theme={panelled} />)
    expect(container.querySelector('.wheel__panel')).not.toBeNull()
  })

  it('strokes every seam after both of the wedges it separates', () => {
    const three = [...segments, { id: 'cy', label: 'Cy', weight: 1 }]
    const { container } = render(<Wheel motion={motion} segments={three} theme={wof} />)
    const painted = [...container.querySelectorAll('.wheel__segment, .wheel__divider')]
    const lastIndexOf = (matches: (node: Element) => boolean): number =>
      painted.reduce((found, node, index) => (matches(node) ? index : found), -1)

    const lastFill = lastIndexOf((node) => node.classList.contains('wheel__segment'))
    // Twelve o'clock is the seam the paint order can lose: the wedge that
    // strokes it is drawn first and the wedge on its other side last, so a
    // stroke laid before that fill comes out at half width.
    const atTwelve = lastIndexOf(
      (node) =>
        node.classList.contains('wheel__divider') &&
        Math.abs(Number(node.getAttribute('x2'))) < 1e-6,
    )
    expect(atTwelve).toBeGreaterThan(lastFill)
  })

  it('draws neither under the flat look', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={flat} />)
    expect(container.querySelector('.wheel__panel')).toBeNull()
    expect(container.querySelector('.wheel__divider')).toBeNull()
  })

  it('keeps every filter off the wedge, which is rewritten every frame', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    for (const node of container.querySelectorAll('.wheel__wedge *')) {
      expect(node.getAttribute('filter')).toBeNull()
    }
  })

  it('takes a mute it can be told about', () => {
    // The clicker is silent under a mute regardless of what the look asks for.
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} muted />)
    expect(container.querySelector('.wheel')).not.toBeNull()
  })

  it('unlocks the clicker the wheel is actually using, not one it replaced', async () => {
    // React runs mount effects twice in development, and the cleanup between
    // them retires the clicker the second run would otherwise have captured.
    // Reading it back at the gesture is what keeps the two the same object.
    const { StrictMode } = await import('react')
    const unlock = vi.fn()
    const module = await import('./flapperAudio')
    vi.spyOn(module, 'createClicker').mockImplementation(() => ({
      unlock,
      setMuted: () => undefined,
      setMelody: () => undefined,
      setSchedule: () => undefined,
      click: () => undefined,
      close: () => undefined,
    }))

    render(
      <StrictMode>
        <Wheel motion={motion} segments={segments} theme={wof} />
      </StrictMode>,
    )
    window.dispatchEvent(new Event('pointerdown'))

    expect(unlock).toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('moves the flapper arm without re-rendering the wheel', () => {
    const fake = fakeMotion()
    let renders = 0
    // A Profiler commits whenever the Wheel re-renders itself, not only when its parent does.
    const { container } = render(
      <Profiler id="wheel" onRender={() => renders++}>
        <Wheel motion={fake.motion} segments={segments} theme={wof} />
      </Profiler>,
    )
    const before = renders
    fake.motion.wheel.cue({
      patch: anglePatch({
        keyframes: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(720deg)' }],
        durationMs: 2000,
        easing: 'linear',
        to: 720,
      }),
      subjects: [WHEEL],
      start: 0,
      loop: false,
      freeze: 'after',
    })
    act(() => {
      for (let t = 0; t <= 1000; t += 16) fake.step(t)
    })
    const arm = container.querySelector('.wheel__flapper-arm')
    expect(arm?.getAttribute('transform')).toMatch(/^rotate\(-?[\d.]+\)$/)
    expect(renders).toBe(before)
  })

  it('holds the flapper arm where the caller puts it, then hands it back', () => {
    const fake = fakeMotion()
    const { container, rerender } = render(
      <Wheel motion={fake.motion} segments={segments} theme={wof} flapperDeg={12} />,
    )
    const arm = container.querySelector('.wheel__flapper-arm')
    expect(arm?.getAttribute('transform')).toBe('rotate(12.000)')
    rerender(<Wheel motion={fake.motion} segments={segments} theme={wof} />)
    expect(arm?.getAttribute('transform')).toBe('rotate(0.000)')
  })

  it('measures again once the label face has loaded', async () => {
    // The first render measures against whatever the fallback is, because the
    // webfont has not arrived — and the measurer caches per string, so those
    // numbers would size every wedge for the rest of the session.
    let settle: () => void = () => undefined
    const loaded = new Promise<void>((resolve) => {
      settle = resolve
    })
    Object.defineProperty(document, 'fonts', {
      value: { load: () => loaded },
      configurable: true,
    })

    const module = await import('../slice/measure')
    const made = vi.spyOn(module, 'createMeasure')

    render(<Wheel motion={motion} segments={segments} />)
    const before = made.mock.calls.length

    await act(async () => {
      settle()
      await loaded
    })

    expect(made.mock.calls.length).toBeGreaterThan(before)
    made.mockRestore()
    Reflect.deleteProperty(document, 'fonts')
  })

  it('hangs a flapper above the rim when a look asks for one', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    expect(container.querySelector('.wheel__flapper')).not.toBeNull()
  })

  it('leaves it off under the flat look', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={flat} />)
    expect(container.querySelector('.wheel__flapper')).toBeNull()
  })

  it('keeps the flapper outside the rotor, which turns underneath it', () => {
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    const flapper = container.querySelector('.wheel__flapper')
    expect(flapper?.closest('.wheel__rotor')).toBeNull()
  })

  it('turns the pegs with the wheel, not with a wedge', () => {
    // A peg belongs to the rim. A wedge flying in from off-screen must not drag
    // one across the screen with it.
    const { container } = render(<Wheel motion={motion} segments={segments} theme={wof} />)
    const peg = container.querySelector('.wheel__peg')
    expect(peg?.closest('.wheel__wedge')).toBeNull()
    expect(peg?.closest('.wheel__rotor')).not.toBeNull()
  })
})

describe('hub emblem', () => {
  const hubTheme = wof

  it('sets an emoji emblem on the cap', () => {
    const { container } = render(
      <Wheel
        motion={motion}
        segments={segments}
        theme={hubTheme}
        hub={{ emblem: { kind: 'emoji', value: '🎡' } }}
      />,
    )
    expect(container.querySelector('.wheel__emblem')?.textContent).toBe('🎡')
  })

  // Clipped rather than fitted: a logo that is not square would otherwise sit
  // in a moat of hub, or spill off the cap it is meant to be printed on.
  it('clips a picture emblem back to the cap', () => {
    const { container } = render(
      <Wheel
        motion={motion}
        segments={segments}
        theme={hubTheme}
        hub={{ emblem: { kind: 'image', value: '/logo.png' } }}
      />,
    )
    const image = container.querySelector('image.wheel__emblem')
    expect(image?.getAttribute('href')).toBe('/logo.png')
    expect(image?.getAttribute('clip-path')).toMatch(/^url\(#hub-emblem-/)
    expect(container.querySelector('clipPath circle')?.getAttribute('r')).toBe(
      String(hubTheme.metrics.hubRadius),
    )
  })

  it('draws no emblem when none is named', () => {
    const { container } = render(
      <Wheel motion={motion} segments={segments} theme={hubTheme} hub={{ spins: true }} />,
    )
    expect(container.querySelector('.wheel__emblem')).toBeNull()
  })

  // The rider is what turns a hub that lives outside the rotor. A fixed hub
  // must not register one, or it would follow the spin it is meant to sit out.
  it('registers a rider only when the hub turns with the wheel', () => {
    const riderRef = vi.fn()
    const { unmount } = render(
      <Wheel
        motion={motion}
        segments={segments}
        theme={hubTheme}
        hub={{ spins: true }}
        riderRef={riderRef}
      />,
    )
    expect(riderRef).toHaveBeenCalledWith(expect.anything())
    unmount()

    const fixed = vi.fn()
    render(
      <Wheel
        motion={motion}
        segments={segments}
        theme={hubTheme}
        hub={{ spins: false }}
        riderRef={fixed}
      />,
    )
    expect(fixed).not.toHaveBeenCalled()
  })

  it('turns a spinning hub to the same angle as the rotor at rest', () => {
    const { container } = render(
      <Wheel
        motion={motion}
        segments={segments}
        theme={hubTheme}
        rotationDeg={40}
        hub={{ spins: true }}
      />,
    )
    expect(container.querySelector('.wheel__hub-group')?.getAttribute('transform')).toBe(
      'rotate(40)',
    )
  })

  it('leaves a fixed hub untransformed however far the rotor has turned', () => {
    const { container } = render(
      <Wheel
        motion={motion}
        segments={segments}
        theme={hubTheme}
        rotationDeg={40}
        hub={{ emblem: { kind: 'emoji', value: '🎡' } }}
      />,
    )
    expect(container.querySelector('.wheel__hub-group')?.getAttribute('transform')).toBeNull()
  })
})

describe('breakpoints', () => {
  // `radial` paints plain <text>, `curved` paints a <textPath>. That is the whole
  // discriminator: which one a wedge got is readable straight off the DOM.
  // `AUTO` is no good here — its first ladder rung is curved too, so a wide
  // wedge produces a textPath whether a breakpoint fired or not.
  const RADIAL: SliceInstance = { id: 'radial', params: {} }
  const curvedAt = (from: number) => [{ from, slice: { id: 'curved' as const, params: {} } }]

  const evenly = (count: number): Segment[] =>
    Array.from({ length: count }, (_, index) => ({
      id: `w${index}`,
      label: 'Cal Whitmore',
      weight: 1,
    }))

  it('takes the breakpoint a wedge is wide enough for', () => {
    // Two wedges is half a turn each, well over a quarter-turn floor.
    const { container } = render(
      <Wheel motion={motion} segments={evenly(2)} slice={RADIAL} breakpoints={curvedAt(0.25)} />,
    )
    expect(container.querySelector('textPath')).not.toBeNull()
  })

  it('leaves a wedge below every floor exactly as it was', () => {
    // Eight wedges is an eighth of a turn each, under the floor.
    const { container } = render(
      <Wheel motion={motion} segments={evenly(8)} slice={RADIAL} breakpoints={curvedAt(0.25)} />,
    )
    expect(container.querySelector('textPath')).toBeNull()
  })

  // The arc a morph is animating through must not pick the layout; only the arc
  // the wheel lays out against may. Otherwise a wedge crosses a floor mid-spin
  // and re-lays-out under the pointer.
  it('resolves against the layout arc rather than the drawn one', () => {
    const drawn: Segment[] = [
      { id: 'a', label: 'Cal Whitmore', weight: 1 },
      { id: 'b', label: 'Cal Whitmore', weight: 99 },
    ]
    const layout: Segment[] = [
      { id: 'a', label: 'Cal Whitmore', weight: 1 },
      { id: 'b', label: 'Cal Whitmore', weight: 1 },
    ]
    const { container } = render(
      <Wheel
        motion={motion}
        segments={drawn}
        layoutFrom={layout}
        slice={RADIAL}
        breakpoints={curvedAt(0.25)}
      />,
    )

    expect(container.querySelector('[data-segment-id="a"] textPath')).not.toBeNull()
  })
})
