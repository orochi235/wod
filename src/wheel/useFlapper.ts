import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { type Motion, WHEEL } from '../clock/motion'
import type { PegSchedule } from './conductor'
import { createClicker } from './flapperAudio'
import type { Melody } from './melody'
import { trackFlapper } from './trackFlapper'

export type FlapperOptions = {
  /** Whether the look has a flapper at all. */
  shown: boolean
  silent: boolean
  /** Where the pegs are, as turns. */
  pegs: number[]
  muted: boolean
  melody: Melody | null
  scheduleRef?: RefObject<PegSchedule | null>
  /** Holds the arm at this angle rather than where the wheel put it. */
  deg?: number
}

/** Swings the arm and clicks as the wheel turns. Returns the ref for the arm. */
export function useFlapper(
  motion: Motion,
  { shown, silent, pegs, muted, melody, scheduleRef, deg }: FlapperOptions,
): RefObject<SVGGElement | null> {
  const armRef = useRef<SVGGElement>(null)
  const writeArm = useCallback(
    (deg: number) => armRef.current?.setAttribute('transform', `rotate(${deg.toFixed(3)})`),
    [],
  )

  const clickerRef = useRef<ReturnType<typeof createClicker> | null>(null)
  // On demand and never during render, so a caller after a cleanup gets a live
  // clicker rather than the retired one a render had already handed out.
  const soundRef = useRef({ muted, melody })
  soundRef.current = { muted, melody }
  const clicker = useCallback(() => {
    if (clickerRef.current === null) {
      // A clicker rebuilt after a cleanup never sees the effects that already
      // ran, so it takes the current sound settings here.
      const fresh = createClicker()
      fresh.setMuted(soundRef.current.muted)
      fresh.setMelody(soundRef.current.melody)
      clickerRef.current = fresh
    }
    return clickerRef.current
  }, [])

  const latestScheduleRef = useRef(scheduleRef)
  latestScheduleRef.current = scheduleRef
  const appliedScheduleRef = useRef<PegSchedule | null>(null)

  // Read each frame, so a roster change or a look change reaches a running arm.
  const pegsRef = useRef(pegs)
  pegsRef.current = pegs
  const silentRef = useRef(silent)
  silentRef.current = silent

  useEffect(() => {
    if (!shown) return
    return trackFlapper(motion, {
      pegs: () => pegsRef.current,
      write: writeArm,
      click: (count, speed) => {
        if (silentRef.current) return
        const schedule = latestScheduleRef.current?.current ?? null
        if (schedule !== appliedScheduleRef.current) {
          appliedScheduleRef.current = schedule
          clicker().setSchedule(schedule)
        }
        clicker().click(count, speed)
      },
    })
  }, [motion, shown, clicker, writeArm])

  useLayoutEffect(() => {
    if (!shown) return
    writeArm(deg ?? motion.wheel.probe(WHEEL).deflection ?? 0)
  }, [deg, motion, shown, writeArm])

  useEffect(() => {
    const unlock = () => clicker().unlock()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      clickerRef.current?.close()
      clickerRef.current = null
    }
  }, [clicker])

  useEffect(() => {
    clicker().setMuted(muted)
  }, [muted, clicker])

  useEffect(() => {
    clicker().setMelody(melody)
  }, [melody, clicker])

  return armRef
}
