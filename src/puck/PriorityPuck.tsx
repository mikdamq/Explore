import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { NARROW, PuckEngine, WIDE, type Pose } from './engine'
import { ROUNDS, calls, corners, hintOf, isCall, isFinal, reduce, start, summary, type State } from './game'
import './puck.css'

const signs = [
  { text: 'Matters', x: 0, y: -1 },
  { text: 'Barely matters', x: 0, y: 1 },
  { text: 'Easy', x: -1, y: 0 },
  { text: 'Hard', x: 1, y: 0 },
]

const poseOf = (s: State): Pose => {
  if (isFinal(s)) return { kind: 'away' }
  if (!isCall(s)) return { kind: 'pill' }
  const { axes, answer } = calls[s.round]
  return s.phase === 'done' ? { kind: 'verdict', side: answer, grown: true } : { kind: 'aim', axes }
}

/** A short game: flick one puck, seven times, and learn to prioritise. */
export function PriorityPuck() {
  const stage = useRef<HTMLDivElement>(null)
  const puck = useRef<HTMLButtonElement>(null)
  const engine = useRef<PuckEngine>(null)
  const drag = useRef<{ id: number; dx: number; dy: number; moved: boolean; path: [number, number, number][] } | null>(null)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 700px)').matches)
  const spec = narrow ? NARROW : WIDE
  const [state, dispatch] = useReducer(reduce, start)
  const { round, phase, score } = state
  const live = useRef(state)
  const call = isCall(state) ? calls[round] : null
  const aiming = call !== null && phase === 'aim'

  useEffect(() => {
    const query = matchMedia('(max-width: 700px)')
    const change = () => setNarrow(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useLayoutEffect(() => {
    const e = new PuckEngine(stage.current!, spec)
    engine.current = e
    e.onLand = (side) => dispatch({ type: 'land', side })
    e.set(poseOf(live.current))
    return () => {
      e.destroy()
      engine.current = null
    }
  }, [spec])

  useLayoutEffect(() => {
    live.current = state
    const e = engine.current!
    if (phase === 'wrong') {
      e.refuse()
      const timer = setTimeout(() => dispatch({ type: 'corrected' }), 1500)
      return () => clearTimeout(timer)
    }
    e.set(poseOf(state))
    if (phase === 'done' && score[round]) e.cheer()
    if (round > calls.length) e.cheer()
  }, [state, round, phase, score])

  // Focus follows the game: to the choices, and back to the puck for the score.
  const final = isFinal(state)
  const wasFinal = useRef(false)
  useEffect(() => {
    if (wasFinal.current && !final) puck.current!.focus({ preventScroll: true })
    wasFinal.current = final
  }, [final])

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const held = drag.current
      if (held?.id !== e.pointerId) return
      const at = engine.current!.locate(e.clientX, e.clientY)
      held.path.push([at.x, at.y, e.timeStamp])
      if (held.path.length > 40) held.path.shift()
      held.moved ||= Math.hypot(at.x - held.path[0][0], at.y - held.path[0][1]) > 6
      if (held.moved) engine.current!.hold(at.x + held.dx, at.y + held.dy)
    }
    const up = (e: PointerEvent) => {
      const held = drag.current
      if (held?.id !== e.pointerId) return
      drag.current = null
      if (!held.moved) return
      // Speed over the last tenth of a second. A pause before letting go is a drop, not a throw.
      const now = e.timeStamp
      const recent = held.path.filter((p) => now - p[2] < 100)
      const [a, b] = [recent[0], recent[recent.length - 1]]
      const time = a && b ? (b[2] - a[2]) / 1000 : 0
      if (time > 0.008) engine.current!.throw((b[0] - a[0]) / time, (b[1] - a[1]) / time)
      else engine.current!.throw(0, 0)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  }, [])

  const grab = (e: ReactPointerEvent) => {
    if (e.button !== 0 || !aiming || drag.current) return
    const at = engine.current!.locate(e.clientX, e.clientY)
    const from = engine.current!.at
    drag.current = {
      id: e.pointerId,
      dx: from.x - at.x,
      dy: from.y - at.y,
      moved: false,
      path: [[at.x, at.y, e.timeStamp]],
    }
  }

  const onKey = (e: KeyboardEvent) => {
    const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (!way || !aiming) return
    e.preventDefault()
    engine.current!.push(way[0], way[1])
  }

  const end = round > calls.length ? summary(score) : null
  const text =
    round === -1
      ? { label: 'Priority Puck', note: '' }
      : (end ?? (call && phase === 'done' ? { label: call.verdict, note: call.note } : null))
  const [title, line] = hintOf(state)
  // A corner earns its name once its call is over.
  const known = corners.filter((c) => round > calls.indexOf(c))
  const shown = call && phase !== 'done' ? call.axes : null
  const board = call?.axes === 'both' || final

  return (
    <div className="pk" data-aim={aiming || undefined}>
      <div className="pk-stage" ref={stage} style={{ aspectRatio: `${spec.width} / ${spec.height}` }}>
        <div className="pk-scaler">
          <svg
            className="pk-art"
            viewBox={`${-spec.width / 2} ${-spec.height / 2} ${spec.width} ${spec.height}`}
            width={spec.width}
            height={spec.height}
            aria-hidden="true"
          >
            <path className="pk-axis" data-on={board || call?.axes === 'y' || undefined} d={`M0 ${44 - spec.height / 2}V${spec.height / 2 - 44}`} />
            <path className="pk-axis" data-on={board || call?.axes === 'x' || undefined} d={`M${70 - spec.width / 2} 0H${spec.width / 2 - 70}`} />
            <g className="pk-trail">
              {Array.from({ length: 11 }, (_, i) => (
                <circle key={i} />
              ))}
            </g>
            <circle className="pk-ring" style={{ opacity: 0 }} />
          </svg>

          {signs.map((s) => {
            const on = board || shown === (s.x ? 'x' : 'y') || (call && !board && call.axes === (s.x ? 'x' : 'y'))
            return (
              <span
                key={s.text}
                className="pk-sign"
                data-sign={`${s.x},${s.y}`}
                data-on={on || undefined}
                aria-hidden="true"
                style={{ left: s.x * (spec.width / 2 - 28), top: s.y * (spec.height / 2 - 20) }}
              >
                {s.text}
              </span>
            )
          })}
          {corners.map((c) => (
            <span
              key={c.verdict}
              className="pk-corner"
              data-on={(known.includes(c) && round <= calls.length) || undefined}
              aria-hidden="true"
              style={{ left: c.answer.x * spec.spot.x, top: c.answer.y * (spec.spot.y + (narrow ? 74 : 86)) }}
            >
              {c.verdict}
            </span>
          ))}

          {corners.map((c) => (
            <button
              key={c.name}
              type="button"
              className="pk-puck pk-pick"
              data-on={final || undefined}
              tabIndex={final ? 0 : -1}
              aria-hidden={!final}
              style={{
                left: c.answer.x * spec.spot.x,
                top: c.answer.y * spec.spot.y,
                width: spec.radius * 2,
                height: spec.radius * 2,
              }}
              onClick={() => final && dispatch({ type: 'choose', name: c.name })}
            >
              <span className="pk-face">
                <b>{c.name}</b>
              </span>
            </button>
          ))}

          <button
            ref={puck}
            type="button"
            className="pk-puck pk-main"
            data-phase={phase}
            tabIndex={final ? -1 : 0}
            aria-hidden={final}
            aria-label={aiming ? `${call.name}. ${title} ${line} Or use the arrow keys.` : undefined}
            onPointerDown={grab}
            onKeyDown={onKey}
            onClick={() => dispatch({ type: 'press' })}
          >
            <span className="pk-glow" />
            <span className="pk-face">
              <span className="pk-text" key={text ? text.label : round} data-big={text ? '' : undefined}>
                <b>{text ? text.label : call?.name}</b>
                {text?.note && <i>{text.note}</i>}
              </span>
            </span>
          </button>
        </div>
      </div>
      <p className="pk-hint" aria-live="polite">
        {title}
        <span>{line}</span>
      </p>
      <div className="pk-score" role="img" aria-label={`${score.filter(Boolean).length} right out of ${score.length} calls`}>
        {Array.from({ length: ROUNDS }, (_, i) => (
          <span key={i} data-now={i === round || undefined} data-is={score[i] === undefined ? undefined : score[i] ? 'right' : 'wrong'} />
        ))}
      </div>
    </div>
  )
}
