import { clamp } from '../radial-dial/geometry'

const SCALE = [0, 3, 5, 7, 10]
let context: AudioContext | undefined

/** A short plucked note, higher for happier. Call it from a click or a key press first. */
export function note(feeling: number, loud = 1) {
  context ??= new AudioContext()
  void context.resume()
  const step = Math.round(clamp((feeling + 1) / 2) * 14)
  const pitch = 146.8 * 2 ** ((Math.floor(step / 5) * 12 + SCALE[step % 5]) / 12)
  const now = context.currentTime
  for (const [times, level, length] of [
    [1, 0.16, 1.1],
    [2, 0.06, 0.6],
    [3, 0.025, 0.3],
  ]) {
    const tone = context.createOscillator()
    const gain = context.createGain()
    tone.type = 'triangle'
    tone.frequency.value = pitch * times
    gain.gain.setValueAtTime(level * loud, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
    tone.connect(gain).connect(context.destination)
    tone.start(now)
    tone.stop(now + length)
  }
}
