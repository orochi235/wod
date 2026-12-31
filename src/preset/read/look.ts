import { getTransition } from '../../transition/registry'
import type { Moment, Transitions } from '../../transition/types'
import { getTheme } from '../../wheel/themes/registry'
import type { Hub } from '../types'
import { isRecord } from './fields'
import { readMedia } from './wedges'

const MOMENTS: Moment[] = ['enter', 'exit', 'spin', 'reveal']

export function readTransitions(value: unknown): Transitions | undefined {
  if (!isRecord(value)) return undefined

  const transitions: Transitions = {}
  for (const moment of MOMENTS) {
    const entry = value[moment]
    if (!isRecord(entry) || typeof entry.id !== 'string') continue
    const transition = getTransition(entry.id)
    if (!transition) continue
    transitions[moment] = {
      id: transition.id,
      params: isRecord(entry.params) ? entry.params : {},
    }
  }

  // Absent rather than empty: an empty object and no object mean the same
  // thing, and only one of them survives a round trip unchanged.
  return Object.keys(transitions).length === 0 ? undefined : transitions
}

export function readTheme(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  // Resolved rather than trusted: the id indexes a record, and a stored
  // 'constructor' would otherwise come back as a function.
  return getTheme(value)?.id
}

/** Hex only: it lands in a style property, and anything else is a string the page did not ask for. */
export function readBackground(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined
}

/**
 * Absent rather than empty, as `readTransitions` is: a hub with neither an
 * emblem nor a flag is the bare cap, which is what no hub at all already means.
 */
export function readHub(value: unknown): Hub | undefined {
  if (!isRecord(value)) return undefined
  const hub: Hub = {}
  const emblem = readMedia(value.emblem)
  if (emblem !== undefined) hub.emblem = emblem
  if (typeof value.spins === 'boolean') hub.spins = value.spins
  return Object.keys(hub).length === 0 ? undefined : hub
}
