import { clamp } from '../radial-dial/geometry'

export type Rgb = [number, number, number]

const linear = (c: number) => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(a: Rgb, b: Rgb) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

const grey = (light: number): Rgb => {
  const s = light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055
  const c = Math.round(clamp(s) * 255)
  return [c, c, c]
}

/** The grey that has the asked contrast on a surface. */
export function greyFor(surface: Rgb, ratio: number): Rgb {
  const base = luminance(surface) + 0.05
  return grey(base < 0.2 ? base * ratio - 0.05 : base / ratio - 0.05)
}

/** What is left of a colour under a flat layer of white. */
export const wash = (c: Rgb, veil: number) => c.map((v) => v + (255 - v) * veil) as Rgb
