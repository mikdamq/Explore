import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { angleDelta } from '../radial-dial/geometry'
import { KnobEngine, NARROW, SWEEP, TICKS, WIDE, type Pose } from './engine'
import { goalOf, hintOf, reduce, rounds, start, summary, type State } from './game'
import './knob.css'

const poseOf = ({ round, phase, stops }: State): Pose => {
  const r = rounds[round]
  if (!r) return { round: null, turn: null, glide: false }
  if (phase === 'aim') return { round: r, turn: r.from, glide: false }
  const settle = phase === 'done' && (stops[round].verdict !== 'hit' || !!r.ends)
  return { round: r, turn: settle ? goalOf(r) : stops[round].turn, glide: settle }
}

const css = (c: number[]) => `rgb(${c.join(' ')})`

/** Six rounds with one knob: stop where the text looks readable, then see the real ratio. */
export function ContrastKnob() {
  const stage = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLButtonElement>(null)
  const engine = useRef<KnobEngine>(null)
  const drag = useRef<{ id: number; x: number; y: number; angle: number; moved: boolean } | null>(null)
  /** A drag ends in a click event as well; this tells the two apart. */
  const turned = useRef(false)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 700px)').matches)
  const spec = narrow ? NARROW : WIDE
  const [state, dispatch] = useReducer(reduce, start)
  const { round, phase, stops } = state
  const live = useRef(state)
  const now = rounds[round] ?? null
  const aiming = now !== null && phase === 'aim'

  useEffect(() => {
    const query = matchMedia('(max-width: 700px)')
    const change = () => setNarrow(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useLayoutEffect(() => {
    const e = new KnobEngine(stage.current!, spec)
    engine.current = e
    e.set(poseOf(live.current))
    return () => {
      e.destroy()
      engine.current = null
    }
  }, [spec])

  useLayoutEffect(() => {
    live.current = state
    const e = engine.current!
    e.set(poseOf(state))
    if (phase === 'done' && stops[round]?.verdict === 'hit') e.cheer()
    if (round >= rounds.length) e.cheer()
    if (phase !== 'shown') return
    const timer = setTimeout(() => dispatch({ type: 'settle' }), 1500)
    return () => clearTimeout(timer)
  }, [state, round, phase, stops])

  useEffect(() => {
    const add = (by: number, touch: boolean) => {
      if (engine.current!.add(by) && touch) navigator.vibrate?.(4)
    }
    const move = (e: PointerEvent) => {
      const held = drag.current
      if (held?.id !== e.pointerId) return
      const at = engine.current!.locate(e.clientX, e.clientY)
      if (!held.moved && Math.hypot(at.x - held.x, at.y - held.y) < 6) return
      const angle = (Math.atan2(at.y, at.x) * 180) / Math.PI
      if (!held.moved) {
        held.moved = true
        held.angle = angle
        engine.current!.push(false)
      }
      // Near the centre a small move is a wild turn, so those are skipped.
      if (Math.hypot(at.x, at.y) > 18) add(angleDelta(angle, held.angle) / (2 * SWEEP), e.pointerType === 'touch')
      held.angle = angle
    }
    const up = (e: PointerEvent) => {
      if (drag.current?.id !== e.pointerId) return
      turned.current = drag.current.moved
      drag.current = null
      engine.current!.push(false)
    }
    const wheel = (e: WheelEvent) => {
      if (live.current.phase !== 'aim' || !rounds[live.current.round]) return
      e.preventDefault()
      add(-Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) / 2600, 0.03), false)
    }
    const el = knob.current!
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [])

  const grab = (e: ReactPointerEvent) => {
    turned.current = false
    if (e.button !== 0 || drag.current) return
    engine.current!.push(true)
    const at = engine.current!.locate(e.clientX, e.clientY)
    if (aiming) drag.current = { id: e.pointerId, ...at, angle: 0, moved: false }
    else addEventListener('pointerup', () => engine.current?.push(false), { once: true })
  }

  const onKey = (e: KeyboardEvent) => {
    const by = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.1, PageDown: -0.1, Home: -1, End: 1 }[e.key]
    if (!by || !aiming) return
    e.preventDefault()
    engine.current!.add(by)
  }

  const [title, line] = hintOf(state)
  const end = round >= rounds.length ? summary(stops) : null
  const cover = end ?? (round === -1 ? { label: 'Contrast Knob', note: '' } : null)
  const verdict = stops[round]?.verdict
  const note =
    phase === 'shown' ? (verdict === 'faint' ? 'too faint' : 'more than enough') : verdict === 'hit' && !now?.ends ? 'spot on' : 'passes'

  // Marks on the ring: never while you are judging, except the two ends of the last round.
  const marks: { turn: number; text: string; you?: boolean }[] = []
  if (now?.ends) marks.push({ turn: 0, text: 'White' }, { turn: 1, text: 'Black' })
  else if (now && phase !== 'aim') {
    marks.push({ turn: goalOf(now), text: String(now.goal) })
    if (verdict !== 'hit') marks.push({ turn: stops[round].turn, text: 'You', you: true })
  }
  const polar = (turn: number, r: number): [number, number] => {
    const a = ((turn * 2 - 1) * SWEEP * Math.PI) / 180
    return [Math.sin(a) * r, -Math.cos(a) * r]
  }
  const light = now ? now.surface[0] > 128 : false

  return (
    <div className="ck" data-aim={aiming || undefined} data-sun={now?.veil ? '' : undefined}>
      <div className="ck-stage" ref={stage} style={{ aspectRatio: `${spec.width} / ${spec.height}` }}>
        <div className="ck-scaler">
          <svg
            className="ck-art"
            viewBox={`${-spec.width / 2} ${-spec.height / 2} ${spec.width} ${spec.height}`}
            width={spec.width}
            height={spec.height}
            aria-hidden="true"
          >
            <circle className="ck-wave" style={{ opacity: 0 }} />
            <g className="ck-ring">
              {Array.from({ length: TICKS }, (_, i) => {
                const turn = i / (TICKS - 1)
                const [x1, y1] = polar(turn, spec.ring)
                const [x2, y2] = polar(turn, spec.ring + 12)
                return <line key={i} className="ck-tick" x1={x1} y1={y1} x2={x2} y2={y2} />
              })}
              {marks.map((m) => {
                const [x1, y1] = polar(m.turn, spec.ring - 3)
                const [x2, y2] = polar(m.turn, spec.ring + 17)
                const [x, y] = polar(m.turn, spec.ring + (m.you ? 34 : 33))
                return (
                  <g key={m.text} className={m.you ? 'ck-mark ck-you' : 'ck-mark'}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} />
                    <text x={x} y={y} dy=".35em" textAnchor="middle">
                      {m.text}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>

          <button
            ref={knob}
            type="button"
            className="ck-knob"
            aria-label={aiming ? `${title} ${line} Use the arrow keys to turn.` : undefined}
            onPointerDown={grab}
            onKeyDown={onKey}
            onClick={(e) => {
              if (e.detail && turned.current) return
              dispatch({ type: 'press', turn: engine.current!.value })
            }}
          >
            <span className="ck-glow" />
            <span className="ck-body">
              <span className="ck-grip" />
            </span>
            {now && (
              <span
                className="ck-face"
                data-light={light || undefined}
                style={{ width: spec.face * 2, height: spec.face * 2, background: css(now.surface) }}
              >
                {phase === 'aim' ? (
                  <span className="ck-sample" key={round} style={{ fontSize: now.size, fontWeight: now.size > 30 ? 800 : now.ends ? 700 : 500 }}>
                    {now.sample}
                  </span>
                ) : (
                  <span className="ck-result" key={`r${round}`}>
                    <b className="ck-number" />
                    <i key={note}>{note}</i>
                  </span>
                )}
                {now.veil && <span className="ck-veil" style={{ opacity: now.veil }} />}
              </span>
            )}
            {cover && (
              <span className="ck-cover" key={cover.label}>
                <b>{cover.label}</b>
                {cover.note && <i>{cover.note}</i>}
              </span>
            )}
          </button>
        </div>
      </div>
      <p className="ck-hint" aria-live="polite">
        {title}
        <span>{line}</span>
      </p>
      <div className="ck-score" role="img" aria-label={`${stops.length} of ${rounds.length} rounds played`}>
        {rounds.map((r, i) => (
          <span key={r.sample} data-now={i === round || undefined} data-is={stops[i] && (stops[i].verdict === 'faint' ? 'wrong' : 'right')} />
        ))}
      </div>
    </div>
  )
}
