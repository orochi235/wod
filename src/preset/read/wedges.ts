import type { Breakpoint } from '../../slice/breakpoints'
import { readParts } from '../../slice/parts'
import { getSlice } from '../../slice/registry'
import type { SliceInstance } from '../../slice/types'
import { isSelectorToken } from '../../tricks/targets'
import type { Media, Reveal, Segment } from '../../wheel/types'
import { isRecord } from './fields'

export function readMedia(value: unknown): Media | undefined {
  if (!isRecord(value)) return undefined
  if (value.kind !== 'emoji' && value.kind !== 'image' && value.kind !== 'gif') return undefined
  if (typeof value.value !== 'string') return undefined
  return { kind: value.kind, value: value.value }
}

/**
 * An empty object survives: a reveal with nothing authored is an overlay showing
 * the segment's label, which is distinct from having no reveal at all.
 */
export function readReveal(value: unknown): Reveal | undefined {
  if (!isRecord(value)) return undefined
  const reveal: Reveal = {}
  if (typeof value.headline === 'string') reveal.headline = value.headline
  if (typeof value.body === 'string') reveal.body = value.body
  const media = readMedia(value.media)
  if (media !== undefined) reveal.media = media
  if (typeof value.sound === 'string') reveal.sound = value.sound
  if (value.effect !== undefined) reveal.effect = value.effect === 'confetti' ? 'confetti' : 'none'
  if (typeof value.holdMs === 'number' && Number.isFinite(value.holdMs) && value.holdMs > 0) {
    reveal.holdMs = value.holdMs
  }
  return reveal
}

export function readSlice(value: unknown): SliceInstance | undefined {
  if (!isRecord(value) || typeof value.id !== 'string') return undefined
  const layout = getSlice(value.id)
  if (!layout) return undefined
  const params = isRecord(value.params) ? value.params : {}
  // Only the composed layout carries parts. Every other layout's params are
  // read by the layout itself, through fallbacks that cannot throw.
  if (layout.id === 'composed') {
    return { id: layout.id, params: { ...params, parts: readParts(params.parts) } }
  }
  return { id: layout.id, params }
}

export function readBreakpoints(value: unknown): Breakpoint[] | undefined {
  if (!Array.isArray(value)) return undefined

  const points: Breakpoint[] = []
  for (const entry of value) {
    if (!isRecord(entry)) continue
    if (typeof entry.from !== 'number' || !Number.isFinite(entry.from) || entry.from < 0) continue
    const slice = readSlice(entry.slice)
    if (slice === undefined) continue
    points.push({ from: entry.from, slice })
  }
  points.sort((a, b) => b.from - a.from)

  // Undefined rather than empty, so a preset that never had breakpoints and one
  // whose breakpoints were all unreadable are the same preset.
  return points.length > 0 ? points : undefined
}

export function readSegments(value: unknown): Segment[] {
  if (!Array.isArray(value)) return []
  const segments: Segment[] = []
  for (const entry of value) {
    if (!isRecord(entry)) continue
    if (typeof entry.id !== 'string' || typeof entry.label !== 'string') continue
    // Id generation never emits '@', but imported JSON is hand-editable. A wedge
    // claiming a selector's id would be permanently unaddressable — every trick
    // naming it would expand to the token's whole set instead.
    if (isSelectorToken(entry.id)) continue
    const weight =
      typeof entry.weight === 'number' && Number.isFinite(entry.weight)
        ? Math.max(0, entry.weight)
        : 0
    // Ids have to be unique: the wheel keys its arcs by segment id, and lookups
    // in spin and selection resolve to whichever duplicate comes first, so a
    // repeated id makes the pointer and the announced winner disagree.
    if (segments.some((existing) => existing.id === entry.id)) continue

    const segment: Segment = { id: entry.id, label: entry.label, weight }
    if (typeof entry.color === 'string') segment.color = entry.color
    const media = readMedia(entry.media)
    if (media !== undefined) segment.media = media
    const reveal = readReveal(entry.reveal)
    if (reveal !== undefined) segment.reveal = reveal
    const slice = readSlice(entry.slice)
    if (slice !== undefined) segment.slice = slice
    if (typeof entry.look === 'string' && entry.look !== '') segment.look = entry.look
    segments.push(segment)
  }
  return segments
}
