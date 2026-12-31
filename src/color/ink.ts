import { parseHex } from './hex'

/**
 * The luminance at which the look's ink and its inverse are equally legible on
 * a wedge — solved for `#12151b` on one side and `#f7f3e8` on the other, which
 * is what the shipped tokens carry. Near enough to the 0.179 that the WCAG
 * black-or-white rule of thumb lands on.
 */
const CROSSOVER = 0.18

const linear = (channel: number): number =>
  channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4

/** Null for a color this cannot read. The `#` may be missing. */
export function luminance(color: string): number | null {
  const text = color.trim()
  const rgb = parseHex(text.startsWith('#') ? text : `#${text}`)
  if (!rgb) return null
  const [r, g, b] = rgb.map((channel) => linear(channel / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Whether a wedge this color has to be lettered in the look's inverse ink. A
 * color it cannot read keeps today's ink: the wheel's own palette is nowhere
 * near the crossover, so guessing would only ever be wrong.
 */
export function wantsInverseInk(color: string | undefined): boolean {
  if (color === undefined) return false
  const value = luminance(color)
  return value !== null && value < CROSSOVER
}
