import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { clamp } from '../radial-dial/geometry'
import { JourneyEngine } from './engine'
import { note } from './sound'
import { steps } from './steps'
import { NARROW, WIDE, judge, moodOf, stepX } from './string'
import './journey.css'

const first = steps.map((s) => s.feeling)

/** A user journey as one string. Pull a face up or down; the weight finds the worst moment. */
export function JourneyString() {
  const uid = useId()
  const stage = useRef<HTMLDivElement>(null)
  const weight = useRef<HTMLButtonElement>(null)
  const engine = useRef<JourneyEngine>(null)
  const drag = useRef<{ id: number; step: number; offset: number } | null>(null)
  /** Where the pointer was when the string came out. Faces under it wait until it moves. */
  const opened = useRef<{ x: number; y: number } | null>(null)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 700px)').matches)
  const spec = narrow ? NARROW : WIDE

  const [open, setOpen] = useState(false)
  const [sound, setSound] = useState(false)
  const [active, setActive] = useState<number | null>(null)
  const [journey, setJourney] = useState(() => ({ values: first, verdict: judge(first), touched: false }))
  const { values, verdict, touched } = journey
  const state = { open, values, active, verdict }
  const live = useRef({ ...state, sound })

  const feel = (step: number, value: number) =>
    setJourney((j) => {
      const next = j.values.map((v, i) => (i === step ? clamp(Math.round(value * 100) / 100, -1, 1) : v))
      return { values: next, verdict: judge(next, j.verdict), touched: true }
    })

  useEffect(() => {
    const query = matchMedia('(max-width: 700px)')
    const change = () => setNarrow(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useLayoutEffect(() => {
    engine.current = new JourneyEngine(stage.current!, spec, live.current)
    return () => {
      engine.current?.destroy()
      engine.current = null
    }
  }, [spec])

  useLayoutEffect(() => {
    live.current = { ...state, sound }
    engine.current!.update(state)
  })

  const close = () => {
    drag.current = null
    setOpen(false)
    setActive(null)
    weight.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    let last: { x: number; y: number; side: number } | null = null
    const strum = (x: number, size: number) => {
      const y = engine.current!.heightAt(x)
      if (y === null) return
      engine.current!.pluck(x, size)
      if (live.current.sound) note(-y / spec.reach, 0.7)
    }
    const move = (e: PointerEvent) => {
      if (!live.current.open) return
      const at = engine.current!.locate(e.clientX, e.clientY)
      const held = drag.current
      if (held?.id === e.pointerId) {
        const value = (held.offset - at.y) / spec.reach
        engine.current!.hold(held.step, value)
        feel(held.step, value)
        engine.current!.look(at)
        return
      }
      if (e.pointerType !== 'mouse' || held) return
      engine.current!.look(at)
      // Crossing the string with the pointer strums it.
      const y = engine.current!.heightAt(at.x)
      const side = y === null ? 0 : Math.sign(at.y - y)
      if (last && side && last.side === -side && Math.abs(at.x - last.x) < 60)
        strum(at.x, side * clamp(Math.abs(at.y - last.y) * 0.5, 3, 10))
      last = { ...at, side }
    }
    const down = (e: PointerEvent) => {
      if (!live.current.open || drag.current || !stage.current!.contains(e.target as Node)) return
      if ((e.target as Element).closest('button, [role=slider]')) return
      const at = engine.current!.locate(e.clientX, e.clientY)
      const y = engine.current!.heightAt(at.x)
      if (y !== null && Math.abs(at.y - y) < 26) strum(at.x, at.y > y ? 8 : -8)
    }
    const up = (e: PointerEvent) => {
      const held = drag.current
      if (held?.id !== e.pointerId) return
      drag.current = null
      engine.current!.release(held.step)
      if (e.pointerType !== 'mouse') engine.current!.look(null)
      if (live.current.sound) note(live.current.values[held.step])
    }
    const keys = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && live.current.open) close()
      const target = e.target as HTMLElement
      const idle = target === document.body || target === document.documentElement
      if (e.code === 'Space' && idle && !e.repeat && !live.current.open) {
        e.preventDefault()
        setOpen(true)
      }
    }
    addEventListener('pointermove', move)
    addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('keydown', keys)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('keydown', keys)
    }
  }, [spec])

  const grab = (e: ReactPointerEvent, step: number) => {
    if (e.button !== 0 || drag.current || !open) return
    const at = engine.current!.locate(e.clientX, e.clientY)
    // Keep the face where it was grabbed, so it does not jump to the pointer.
    drag.current = { id: e.pointerId, step, offset: at.y + values[step] * spec.reach }
    engine.current!.hold(step, values[step])
    setActive(step)
  }

  const nudge = (e: KeyboardEvent, step: number) => {
    const to = {
      ArrowUp: values[step] + 0.1,
      ArrowRight: values[step] + 0.1,
      ArrowDown: values[step] - 0.1,
      ArrowLeft: values[step] - 0.1,
      PageUp: values[step] + 0.4,
      PageDown: values[step] - 0.4,
      Home: -1,
      End: 1,
    }[e.key]
    if (to === undefined || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    feel(step, to)
    engine.current!.pluck(stepX(spec, step, steps.length), to > values[step] ? -6 : 6)
    if (sound) note(clamp(to, -1, 1))
  }

  const mood = (i: number) => {
    const v = values[i]
    const line = v < -0.2 ? steps[i].fix : v > 0.2 ? steps[i].win : 'Nobody will remember it.'
    return { title: `${steps[i].name}: ${moodOf(v)}.`, line }
  }
  const worst = steps[verdict.at].name
  const touch = matchMedia('(hover: none)').matches
  const hint = !open
    ? touched
      ? { title: verdict.good ? 'No bad moments left.' : `${worst} still hurts the most.`, line: '' }
      : { title: `${touch ? 'Tap' : 'Click'} to pull out a user journey.`, line: '' }
    : active !== null
      ? { ...mood(active), ...(verdict.good && { line: 'No bad moments left. Ship it.' }) }
      : { title: 'Pull a face up or down.', line: 'The weight slides to the worst moment.' }

  const box = `${-spec.width / 2} ${-spec.height / 2} ${spec.width} ${spec.height}`
  const r = spec.face
  return (
    <div className={narrow ? 'js js-narrow' : 'js'} data-open={open || undefined}>
      <div className="js-stage" ref={stage} style={{ aspectRatio: `${spec.width} / ${spec.height}` }}>
        <div className="js-scaler">
          <svg className="js-art" viewBox={box} width={spec.width} height={spec.height} aria-hidden="true">
            <defs>
              <radialGradient id={`${uid}s`} className="js-shine" gradientUnits="userSpaceOnUse" cx="0" cy="0" r={spec.gap * 1.25}>
                <stop offset="0" stopColor="var(--shine)" />
                <stop offset="1" stopColor="var(--shine)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <g className="js-string" style={{ opacity: 0 }}>
              <path className="js-zero" d={`M${-spec.end} 0H${spec.end}`} />
              <line className="js-tether" />
              <g className="js-glow" stroke={`url(#${uid}s)`}>
                {[34, 25, 17, 10].map((w) => (
                  <path className="js-line" key={w} strokeWidth={w} />
                ))}
              </g>
              <path className="js-line js-core" />
              <circle className="js-post" r="6" />
              <circle className="js-post" r="6" />
              {steps.map((s) => (
                <text className="js-label" key={s.name} textAnchor="middle" fontSize={narrow ? 13.5 : 17}>
                  {s.name}
                </text>
              ))}
              {steps.map((s, i) => (
                <g className="js-face" key={s.name} data-on={active === i || undefined}>
                  <circle className="js-head" r={r} />
                  <path className="js-mouth" />
                  <g className="js-eyes">
                    <circle cx={-r * 0.32} cy={-r * 0.14} r={r * 0.12} />
                    <circle cx={r * 0.32} cy={-r * 0.14} r={r * 0.12} />
                    <path
                      className="js-brows"
                      d={`M${-r * 0.55} ${-r * 0.55}L${-r * 0.16} ${-r * 0.36}M${r * 0.55} ${-r * 0.55}L${r * 0.16} ${-r * 0.36}`}
                    />
                  </g>
                </g>
              ))}
            </g>
          </svg>

          <button
            ref={weight}
            type="button"
            className="js-weight"
            data-good={verdict.good || undefined}
            aria-expanded={open}
            aria-label={
              open
                ? `${verdict.good ? 'Best' : 'Worst'} moment: ${worst}. Close the journey`
                : 'Journey String. Open'
            }
            onClick={(e) => {
              opened.current = { x: e.clientX, y: e.clientY }
              if (open) close()
              else setOpen(true)
            }}
          >
            <span className="js-clip">
              <span className="js-shell" />
              <span className="js-pill">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2 10c4 0 4 7 8 7s4-10 8-10h4" />
                  <circle cx="10" cy="17" r="2.6" />
                </svg>
                <b>Journey String</b>
                <kbd>Space</kbd>
              </span>
              <span className="js-words">
                <span key={`${verdict.at}${verdict.good}`}>
                  <b>{worst}</b>
                  <i>{verdict.good ? 'best part' : narrow ? 'fix first' : 'fix this first'}</i>
                </span>
              </span>
            </span>
          </button>

          {steps.map((s, i) => (
            <div
              key={s.name}
              className="js-grip"
              role="slider"
              tabIndex={open ? 0 : -1}
              aria-hidden={!open}
              aria-label={s.name}
              aria-orientation="vertical"
              aria-valuemin={-100}
              aria-valuemax={100}
              aria-valuenow={Math.round(values[i] * 100)}
              aria-valuetext={moodOf(values[i])}
              onPointerDown={(e) => grab(e, i)}
              onPointerMove={(e) => {
                if (e.pointerType !== 'mouse' || !open || drag.current) return
                const from = opened.current
                if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 10) return
                opened.current = null
                setActive(i)
              }}
              onFocus={(e) => {
                if (open && e.currentTarget.matches(':focus-visible')) setActive(i)
              }}
              onKeyDown={(e) => nudge(e, i)}
            />
          ))}
        </div>
      </div>
      <p className="js-hint" aria-live="polite">
        {hint.title}
        <span>{hint.line}</span>
      </p>
      <button
        type="button"
        className="js-sound"
        aria-pressed={sound}
        onClick={() => {
          setSound(!sound)
          if (!sound) note(0.4)
        }}
      >
        {sound ? 'Sound on' : 'Sound off'}
      </button>
    </div>
  )
}
