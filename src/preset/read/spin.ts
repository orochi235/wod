import { DEFAULT_SETTLE_CURVE, isSettleCurve, parseCurve } from '../../spin/curve'
import type { Curve, Settle } from '../../wheel/types'
import { DEFAULT_PRESET } from '../defaults'
import type {
  BranchAction,
  BranchNode,
  Condition,
  Motion,
  ScriptedSpin,
  SpinModifier,
  Target,
} from '../types'
import { isRecord, readPositive, readStringArray, readTurns } from './fields'

function readTarget(value: unknown): Target {
  if (!isRecord(value)) return { kind: 'fair' }
  if (value.kind === 'forced' && typeof value.segmentId === 'string') {
    return { kind: 'forced', segmentId: value.segmentId }
  }
  return { kind: 'fair' }
}

/**
 * A curve with no positive finite slope has no handover speed to match, and
 * the solve would divide by it. Falling back beats spinning to infinity.
 */
function readSettleCurve(value: unknown): Curve {
  const curve = parseCurve(value)
  return curve && isSettleCurve(curve) ? curve : DEFAULT_SETTLE_CURVE
}

/**
 * Clamped to half the duration. Zero is legal and means "stop dead from full
 * speed", which is a different animation from the field being absent —
 * absent runs the old single-curve rotation.
 */
function readSettle(value: unknown, durationMs: number): Settle | undefined {
  if (!isRecord(value)) return undefined
  if (typeof value.ms !== 'number' || !Number.isFinite(value.ms)) return undefined
  return {
    ms: Math.min(Math.max(0, value.ms), durationMs / 2),
    curve: readSettleCurve(value.curve),
  }
}

function readCurve(value: unknown, fallback: Curve): Curve {
  return parseCurve(value) ?? fallback
}

function readMotion(value: unknown): Motion {
  const raw = isRecord(value) ? value : {}
  const fallback = DEFAULT_PRESET.spin.motion
  // Must be positive, not merely finite. Element.animate() throws
  // synchronously on a negative duration, so a hand-edited preset would crash
  // the wheel at spin time — the exact failure this module exists to prevent.
  const durationMs = readPositive(raw.durationMs, fallback.durationMs)
  const motion: Motion = {
    durationMs,
    turns: readTurns(raw.turns, fallback.turns),
    direction: raw.direction === 'ccw' ? 'ccw' : 'cw',
    easing: readCurve(raw.easing, fallback.easing),
  }
  const settle = readSettle(raw.settle, durationMs)
  if (settle) motion.settle = settle
  return motion
}

/** The v1 shape: a flat spin block with `fullSpins`, no target, no branches. As the current one writes it. */
export function migrateV1Spin(value: unknown): Record<string, unknown> {
  const { durationMs, fullSpins, easing } = isRecord(value) ? value : {}
  return { motion: { durationMs, turns: fullSpins, easing } }
}

export function readSpin(value: unknown): ScriptedSpin {
  const raw = isRecord(value) ? value : {}
  return { target: readTarget(raw.target), motion: readMotion(raw.motion) }
}

function readCondition(value: unknown): Condition | null {
  if (!isRecord(value) || value.kind !== 'landsOn') return null
  if (!Array.isArray(value.segmentIds)) return null
  const ids = value.segmentIds.filter((id): id is string => typeof id === 'string')
  // An empty list can never match, which makes it indistinguishable from having
  // no usable condition at all. Dropping it here keeps that rule in one place.
  if (ids.length === 0) return null
  return { kind: 'landsOn', segmentIds: ids }
}

function readModifier(value: unknown): SpinModifier {
  const raw = isRecord(value) ? value : {}
  const modifier: SpinModifier = {}
  if (isRecord(raw.target)) modifier.target = readTarget(raw.target)
  // Bound to a local so TypeScript keeps the narrowing across every read below.
  const rawMotion = isRecord(raw.motion) ? raw.motion : null
  if (rawMotion) {
    // Partial by design: a modifier may set only direction, only easing, and so
    // on. readMotion would fill the gaps with defaults and silently overwrite
    // whatever the spin already had.
    const motion: Partial<Motion> = {}
    if (
      typeof rawMotion.durationMs === 'number' &&
      Number.isFinite(rawMotion.durationMs) &&
      rawMotion.durationMs > 0
    ) {
      motion.durationMs = rawMotion.durationMs
    }
    if (typeof rawMotion.turns === 'number' && Number.isFinite(rawMotion.turns)) {
      motion.turns = Math.max(0, rawMotion.turns)
    }
    if (rawMotion.direction === 'cw' || rawMotion.direction === 'ccw') {
      motion.direction = rawMotion.direction
    }
    const easing = parseCurve(rawMotion.easing)
    if (easing) motion.easing = easing
    // Unclamped, unlike readMotion: a modifier need not carry the duration to
    // clamp against, and `rotationTrack` clamps at spin time regardless.
    if (isRecord(rawMotion.settle)) {
      const ms = rawMotion.settle.ms
      if (typeof ms === 'number' && Number.isFinite(ms)) {
        motion.settle = { ms: Math.max(0, ms), curve: readSettleCurve(rawMotion.settle.curve) }
      }
    }
    if (Object.keys(motion).length > 0) modifier.motion = motion
  }
  const enable = readStringArray(raw.enableTricks)
  const disable = readStringArray(raw.disableTricks)
  if (enable) modifier.enableTricks = enable
  if (disable) modifier.disableTricks = disable
  return modifier
}

function readAction(value: unknown): BranchAction | undefined {
  if (!isRecord(value)) return undefined
  if (value.kind === 'replace') {
    const spin = isRecord(value.spin) ? value.spin : {}
    return {
      kind: 'replace',
      spin: { target: readTarget(spin.target), motion: readMotion(spin.motion) },
    }
  }
  if (value.kind === 'modify') return { kind: 'modify', modifier: readModifier(value.modifier) }
  return undefined
}

/**
 * Deeper than the resolver will ever walk, and deeper than any authored tree.
 * The cap exists because `readBranches` recurses per level and presets arrive
 * by import: without it a few thousand nested `then` levels overflow the stack
 * and throw out of `parsePreset`, which is the one thing this module must
 * never do.
 */
const MAX_BRANCH_DEPTH = 64

/**
 * A node without a usable condition is dropped: it could never match, and
 * keeping it would put a rule in the editor that silently does nothing. An
 * unusable *action* only loses the action — the node may still route via `then`.
 */
export function readBranches(value: unknown, depth = 0): BranchNode[] {
  if (!Array.isArray(value) || depth >= MAX_BRANCH_DEPTH) return []
  const nodes: BranchNode[] = []
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.id !== 'string') continue
    const when = readCondition(entry.when)
    if (!when) continue

    const node: BranchNode = { id: entry.id, when }
    const action = readAction(entry.do)
    if (action) node.do = action
    if (Array.isArray(entry.then)) {
      const children = readBranches(entry.then, depth + 1)
      // biome-ignore lint/suspicious/noThenProperty: `then` is BranchNode's routing field, not a thenable.
      if (children.length > 0) node.then = children
    }
    nodes.push(node)
  }
  return nodes
}
