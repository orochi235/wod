import { describe, expect, it } from 'vitest'
import { DEFAULT_PRESET } from './defaults'
import { repairsOf } from './repairs'
import { SAMPLES } from './samples'
import { decodePreset } from './storage'

const segment = { id: 'a', label: 'Rome', weight: 1 }

/** What reading `changes` laid over a whole preset repairs, as `path: what`. */
function repairs(changes: Record<string, unknown>): string[] {
  const decoded = decodePreset(
    JSON.stringify({ ...DEFAULT_PRESET, segments: [segment], ...changes }),
  )
  if ('refused' in decoded) throw new Error(decoded.refused)
  return repairsOf(decoded.authored, decoded.preset).map(
    ({ path, what }) => `${path.join('.')}: ${what}`,
  )
}

describe('repairsOf', () => {
  it.each([{ name: 'default', preset: DEFAULT_PRESET }, ...SAMPLES])(
    'finds nothing in $name, or in what it is saved as',
    ({ preset }) => {
      const saved = decodePreset(JSON.stringify(preset))
      if ('refused' in saved) throw new Error(saved.refused)
      expect(repairsOf(saved.authored, saved.preset)).toEqual([])
      const again = decodePreset(JSON.stringify(saved.preset))
      expect('preset' in again && repairsOf(again.authored, again.preset)).toEqual([])
    },
  )

  it('finds nothing in an older format, or in a field the file never set', () => {
    const v1 = {
      version: 1,
      name: 'old',
      segments: [segment],
      spin: { durationMs: 3000, fullSpins: 4, easing: 'ease-out' },
    }
    for (const file of [v1, { ...v1, spin: {} }, { version: 2 }]) {
      const decoded = decodePreset(JSON.stringify(file))
      expect('preset' in decoded && repairsOf(decoded.authored, decoded.preset)).toEqual([])
    }
  })

  it('names what this build does not know', () => {
    expect(
      repairs({
        theme: 'neon',
        slice: { id: 'spiral', params: {} },
        segments: [{ ...segment, slice: { id: 'spiral', params: {} }, glow: true }],
        transitions: { enter: { id: 'warp', params: {} } },
        confetti: 3,
      }),
    ).toEqual([
      'segments.Rome.slice: left out: spiral',
      'segments.Rome.glow: left out: true',
      'theme: left out: "neon"',
      'slice: left out: spiral',
      'transitions: left out: {"enter":{"id":"warp","params":{}}}',
      'confetti: left out: 3',
    ])
  })

  it('names a dropped entry without blaming the ones after it', () => {
    const slice = { id: 'auto', params: {} }
    expect(
      repairs({
        segments: [
          segment,
          { ...segment, label: 'Rome again' },
          { label: 'No id' },
          { ...segment, id: 'b' },
        ],
        breakpoints: [
          { from: 10, slice },
          { from: -1, slice },
          { from: 40, slice },
        ],
      }),
    ).toEqual([
      'segments.Rome again: left out: a',
      'segments.No id: left out: {"label":"No id"}',
      'breakpoints.2: left out: {"from":-1,"slice":{"id":"auto","params":{}}}',
    ])
  })

  it('names an only entry that was dropped', () => {
    expect(repairs({ segments: [{ label: 'No id' }] })).toEqual([
      'segments.No id: left out: {"label":"No id"}',
    ])
  })

  it('names a value it had to change, and a trick it switched off', () => {
    expect(
      repairs({
        spin: { ...DEFAULT_PRESET.spin, motion: { ...DEFAULT_PRESET.spin.motion, turns: -2 } },
        tricks: [{ id: 't1', name: 'Rig it', recipe: 'gone', params: {}, enabled: true }],
      }),
    ).toEqual(['tricks.Rig it: switched off: it can’t run here', 'spin.motion.turns: -2 read as 0'])
  })
})

describe('decodePreset', () => {
  it.each([
    ['{not json', /JSON/],
    ['[]', /isn’t a preset/],
    ['{"name":"x"}', /isn’t a preset/],
    ['{"version":0}', /isn’t a preset/],
    ['{"version":1.5}', /isn’t a preset/],
    ['{"version":6}', /format 6; this one reads up to 5/],
  ])('refuses %s', (raw, why) => {
    const decoded = decodePreset(raw)
    expect('refused' in decoded && decoded.refused).toMatch(why)
  })
})
