import { MIN_CHURN_INTERVAL_MS } from '../../feed/simulated'
import type { FeedConfig, FeedDefaults, ItemOverride } from '../../feed/types'
import { DEFAULT_POLL_INTERVAL_MS, MIN_POLL_INTERVAL_MS } from '../../meet/poll'
import { isRecord, readCount, readPositive, readUnitValue } from './fields'
import { readMedia, readReveal, readSlice } from './wedges'

/**
 * `__proto__` is a hazard on the write side, and only for some writes:
 * `record[key] = value` invokes the prototype setter, so the entry is never
 * stored and the record's prototype is replaced instead, while a computed key
 * in an object literal defines an ordinary own property. JSON.parse likewise
 * hands back an own `__proto__` key, so a hand-edited preset arrives here
 * carrying one. Readers already guard their lookups (getRecipe, composeBase);
 * dropping the key at the parse boundary is what means no record built from
 * this data has to be constructed one particular way to stay safe.
 */
const PROTO_KEY = '__proto__'

function readFeedDefaults(value: unknown): FeedDefaults {
  const raw = isRecord(value) ? value : {}
  const defaults: FeedDefaults = {
    weight:
      typeof raw.weight === 'number' && Number.isFinite(raw.weight) ? Math.max(0, raw.weight) : 1,
  }
  if (typeof raw.color === 'string') defaults.color = raw.color
  return defaults
}

/**
 * A feed id has to be unique: composeBase namespaces wedge ids by it, so two
 * feeds sharing one would collide item for item and silently lose a roster.
 *
 * An `insertAfter` naming no known segment is kept, not dropped: composeBase
 * degrades to appending, and the segment it anchors to may be authored later.
 */
export function readFeeds(value: unknown): FeedConfig[] {
  if (!Array.isArray(value)) return []
  const feeds: FeedConfig[] = []
  for (const entry of value) {
    if (!isRecord(entry)) continue
    // Live items are keyed by feed id downstream. App builds that record with a
    // computed key, which would store this id as an ordinary entry, so the
    // guard is not rescuing the consumer that exists — it is refusing to make
    // that consumer's construction style load-bearing, and it matches the
    // sibling guard on the same data in feed/bus.ts.
    if (typeof entry.id !== 'string') continue
    if (entry.id === PROTO_KEY) continue
    if (feeds.some((feed) => feed.id === entry.id)) continue

    let feed: FeedConfig
    if (entry.kind === 'simulated') {
      const autochurn = isRecord(entry.autochurn) ? entry.autochurn : {}
      feed = {
        kind: 'simulated',
        id: entry.id,
        defaults: readFeedDefaults(entry.defaults),
        pool: Array.isArray(entry.pool)
          ? entry.pool.filter((name): name is string => typeof name === 'string')
          : [],
        autochurn: {
          intervalMs: Math.max(MIN_CHURN_INTERVAL_MS, readPositive(autochurn.intervalMs, 2000)),
          targetSize: readCount(autochurn.targetSize, 6),
          volatility: readUnitValue(autochurn.volatility, 0.3),
        },
      }
    } else if (entry.kind === 'meet') {
      feed = {
        kind: 'meet',
        id: entry.id,
        defaults: readFeedDefaults(entry.defaults),
        conference: typeof entry.conference === 'string' ? entry.conference : '',
        intervalMs: Math.max(
          MIN_POLL_INTERVAL_MS,
          readPositive(entry.intervalMs, DEFAULT_POLL_INTERVAL_MS),
        ),
      }
    } else {
      // Dropped rather than disabled as readTricks would: an unknown kind has
      // no shape this parser can construct. A build that adds one bumps the
      // version, and the gate in parsePreset rejects newer data wholesale.
      continue
    }

    if (typeof entry.insertAfter === 'string') feed.insertAfter = entry.insertAfter
    feeds.push(feed)
  }
  return feeds
}

export function readOverrides(value: unknown): Record<string, ItemOverride> {
  if (!isRecord(value)) return {}
  const overrides: Record<string, ItemOverride> = {}
  for (const [id, raw] of Object.entries(value)) {
    if (id === PROTO_KEY) continue
    if (!isRecord(raw)) continue
    const override: ItemOverride = {}
    if (raw.excluded === true) override.excluded = true
    if (typeof raw.label === 'string') override.label = raw.label
    if (typeof raw.weight === 'number' && Number.isFinite(raw.weight)) {
      override.weight = Math.max(0, raw.weight)
    }
    if (typeof raw.color === 'string') override.color = raw.color
    const media = readMedia(raw.media)
    if (media !== undefined) override.media = media
    const reveal = readReveal(raw.reveal)
    if (reveal !== undefined) override.reveal = reveal
    const slice = readSlice(raw.slice)
    if (slice !== undefined) override.slice = slice
    // An override with nothing usable left is indistinguishable from no
    // override, and keeping it would show an empty row in the editor forever.
    if (Object.keys(override).length > 0) overrides[id] = override
  }
  return overrides
}
