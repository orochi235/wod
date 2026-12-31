import { parseCurve } from '../spin/curve'
import { isRecord } from './read/fields'
import type { Preset } from './types'

/** One thing in a file that its preset doesn't hold as written. */
export type Repair = {
  /** Where in the preset, by name where an entry has one: `['segments', 'Rome', 'slice']`. */
  path: string[]
  /** What became of it. */
  what: string
}

/**
 * Everything a preset file says that reading it changed or left out, found by comparing the two, so a
 * reader that drops something new, or a field this build has never heard of, is reported with no word
 * from the reader. A field the file doesn't set is not a repair, whatever default it took.
 */
export function repairsOf(authored: Record<string, unknown>, preset: Preset): Repair[] {
  const { version: _, ...said } = authored
  const repairs: Repair[] = []
  compare(said, preset, [], repairs)
  return repairs
}

function compare(was: unknown, now: unknown, path: string[], repairs: Repair[]): void {
  if (was === undefined) return
  if (now === undefined) {
    if (!isBlank(was)) repairs.push({ path, what: `left out: ${show(was)}` })
  } else if (isList(was) && Array.isArray(now)) {
    compareLists(was, now, path, repairs)
  } else if (isRecord(was) && isRecord(now)) {
    for (const key of Object.keys(was)) {
      compare(was[key], Object.hasOwn(now, key) ? now[key] : undefined, [...path, key], repairs)
    }
  } else if (!same(was, now) && !isSameCurve(was, now)) {
    const isTrickOff = path[0] === 'tricks' && path[2] === 'enabled' && was === true
    repairs.push({
      path: isTrickOff ? path.slice(0, 2) : path,
      what: isTrickOff ? 'switched off: it can’t run here' : `${show(was)} read as ${show(now)}`,
    })
  }
}

function compareLists(was: unknown[], now: unknown[], path: string[], repairs: Repair[]): void {
  const left = [...now]
  const take = (matches: (entry: unknown) => boolean): unknown => {
    const at = left.findIndex(matches)
    return at < 0 ? undefined : left.splice(at, 1)[0]
  }
  was.forEach((entry, i) => {
    const key = keyOf(entry)
    const found =
      key !== undefined
        ? take((other) => keyOf(other) === key)
        : was.length === now.length
          ? now[i]
          : take((other) => same(entry, other))
    compare(entry, found, [...path, nameOf(entry) ?? String(i + 1)], repairs)
  })
}

/** What tells an entry apart after its list has been filtered and sorted: an id, or a breakpoint's width. */
function keyOf(entry: unknown): unknown {
  return isRecord(entry) ? (entry.id ?? entry.from) : undefined
}

function nameOf(entry: unknown): string | undefined {
  if (!isRecord(entry)) return undefined
  return [entry.name, entry.label, entry.id].find(
    (name) => typeof name === 'string' && name !== '',
  ) as string | undefined
}

/** A list of entries, as against a tuple of plain values, which is compared whole. */
function isList(value: unknown): value is unknown[] {
  return Array.isArray(value) && value.some((entry) => typeof entry === 'object' && entry !== null)
}

function isBlank(value: unknown): boolean {
  return (
    value === null || value === '' || (typeof value === 'object' && Object.keys(value).length === 0)
  )
}

/** A curve written as the CSS string older files hold. */
function isSameCurve(was: unknown, now: unknown): boolean {
  return typeof was === 'string' && Array.isArray(now) && same(parseCurve(was), now)
}

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((entry, i) => same(entry, b[i]))
  }
  if (!isRecord(a) || !isRecord(b)) return false
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((key) => same(a[key], b[key]))
}

const SHOWN = 60

function show(value: unknown): string {
  const text = isRecord(value) && typeof value.id === 'string' ? value.id : JSON.stringify(value)
  return text.length > SHOWN ? `${text.slice(0, SHOWN)}…` : text
}
