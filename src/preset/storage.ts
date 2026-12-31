import { DEFAULT_PRESET } from './defaults'
import { readFeeds, readOverrides } from './read/feeds'
import { isRecord } from './read/fields'
import { readBackground, readHub, readTheme, readTransitions } from './read/look'
import { readPool } from './read/pool'
import { migrateV1Spin, readBranches, readSpin } from './read/spin'
import { readTricks } from './read/tricks'
import { readBreakpoints, readSegments, readSlice } from './read/wedges'
import type { Preset } from './types'

export const PRESET_KEY = 'wod.preset.current'

/**
 * Where a stored preset this build cannot read is copied before the default
 * replaces it, since the next save would otherwise overwrite the only copy
 * (a preset from a newer build, say).
 */
export const UNREADABLE_PRESET_KEY = 'wod.preset.unreadable'

const VERSION = 5

/** A preset's text read: what it holds beside what it said, in the current version's shape, or why it can't be read. */
export type DecodedPreset =
  { preset: Preset; authored: Record<string, unknown> } | { refused: string }

export function decodePreset(raw: string): DecodedPreset {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { refused: 'It isn’t JSON.' }
  }

  if (!isRecord(data) || typeof data.version !== 'number') return { refused: 'It isn’t a preset.' }
  if (data.version > VERSION) {
    return {
      refused: `It was saved by a newer version of this editor (format ${data.version}; this one reads up to ${VERSION}).`,
    }
  }
  if (!Number.isInteger(data.version) || data.version < 1) return { refused: 'It isn’t a preset.' }

  const authored = data.version === 1 ? { ...data, spin: migrateV1Spin(data.spin) } : data
  const segments = readSegments(authored.segments)
  // Read before the tricks, which validate against the namespaces it defines.
  const feeds = readFeeds(authored.feeds)
  const pool = readPool(authored.pool, segments)

  const preset: Preset = {
    version: VERSION,
    name: typeof authored.name === 'string' ? authored.name : DEFAULT_PRESET.name,
    segments,
    feeds,
    overrides: readOverrides(authored.overrides),
    tricks: readTricks(authored.tricks, segments, feeds),
    spin: readSpin(authored.spin),
    branches: readBranches(authored.branches),
    transitions: readTransitions(authored.transitions),
    slice: readSlice(authored.slice),
    breakpoints: readBreakpoints(authored.breakpoints),
    theme: readTheme(authored.theme),
    hub: readHub(authored.hub),
    background: readBackground(authored.background),
    ...(pool ? { pool } : {}),
  }
  return { preset, authored }
}

/** Repairs what it can and never refuses: for what this browser stored, where a show has to come back whatever happened. */
export function parsePreset(raw: string | null): Preset {
  const decoded = raw === null ? null : decodePreset(raw)
  return decoded && 'preset' in decoded ? decoded.preset : DEFAULT_PRESET
}

export function loadPreset(): Preset {
  try {
    const raw = window.localStorage.getItem(PRESET_KEY)
    const preset = parsePreset(raw)
    if (
      raw !== null &&
      preset === DEFAULT_PRESET &&
      window.localStorage.getItem(UNREADABLE_PRESET_KEY) === null
    ) {
      window.localStorage.setItem(UNREADABLE_PRESET_KEY, raw)
    }
    return preset
  } catch {
    return DEFAULT_PRESET
  }
}

export function savePreset(preset: Preset): void {
  try {
    window.localStorage.setItem(PRESET_KEY, JSON.stringify(preset))
  } catch {
    // Quota or a private-mode restriction. Editing keeps working in memory.
  }
}

/** Fires when another window writes the preset, so an open show page follows along. */
export function subscribePreset(onChange: (preset: Preset) => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== PRESET_KEY) return
    onChange(parsePreset(event.newValue))
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}
