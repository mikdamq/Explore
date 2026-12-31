import {
  useEffect,
  useId,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { DiamondEngine } from './engine'
import { LANES, NARROW, WIDE, hitTest, type Hit } from './geometry'
import { phases } from './phases'
import '../radial-dial/radial-dial.css'
import './diamond.css'

interface Slot {
  slot: number
  value: string
  label?: string
}

interface State extends Hit {
  open: boolean
  picks: (number | null)[]
  slots: Slot[]
}

type Event =
  | { type: 'open'; phase: number | null }
  | { type: 'close' }
  | { type: 'highlight'; hit: Hit }
  | { type: 'pick'; phase: number; lane: number }

interface Press {
  id: number
  opening: boolean
  /** The phase already open when the press began. */
  seen: number | null
  hit: Hit
  x: number
  y: number
}

const NOTHING: Hit = { phase: null, lane: null }
const DRAG = 8
const travelled = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y) > DRAG

const readout = ({ phase, lane }: Hit): Omit<Slot, 'slot'> =>
  phase === null
    ? { value: 'Pick a path' }
    : {
        value: phases[phase].name,
        label: lane === null ? phases[phase].move : phases[phase].methods[lane].note,
      }

function reduce(state: State, event: Event): State {
  switch (event.type) {
    case 'close':
      return { ...state, ...NOTHING, open: false }
    case 'pick': {
      const { phase, lane } = event
      const picks = state.picks.map((p, i) => (i !== phase ? p : p === lane ? null : lane))
      return { ...state, picks }
    }
    case 'open': {
      const hit = { phase: event.phase, lane: null }
      return { ...state, ...hit, open: true, slots: [{ ...readout(hit), slot: 0 }] }
    }
    case 'highlight': {
      const { hit } = event
      if (!state.open || (hit.phase === state.phase && hit.lane === state.lane)) return state
      const last = state.slots[state.slots.length - 1]
      const next = readout(hit)
      const place = (h: Hit) => (h.phase ?? 1.5) * 10 + (h.lane ?? 2)
      const slot = last.slot + (place(hit) >= place(state) ? 1 : -1)
      const slots = state.slots.filter((s) => s.slot !== slot && Math.abs(s.slot - slot) < 4)
      return { ...state, ...hit, slots: [...slots, { ...next, slot }] }
    }
  }
}

const icon = <path d="m2 12 5-5.5 5 5.5-5 5.5zM12 12l5-5.5 5 5.5-5 5.5z" />

/** The Double Diamond as one object: a pill that unfolds into two diamonds around a disc. */
export function DoubleDiamond() {
  const uid = useId()
  const frame = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const core = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const engine = useRef<DiamondEngine>(null)
  const press = useRef<Press | null>(null)
  const anchor = useRef<{ x: number; y: number } | null>(null)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 700px)').matches)
  const spec = narrow ? NARROW : WIDE

  const [state, dispatch] = useReducer(reduce, {
    ...NOTHING,
    open: false,
    picks: [null, null, null, null],
    slots: [{ value: 'Pick a path', slot: 0 }],
  })
  const { open, phase, lane, picks, slots } = state
  const wheel = slots[slots.length - 1].slot
  const live = useRef(state)

  useEffect(() => {
    const query = matchMedia('(max-width: 700px)')
    const change = () => setNarrow(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useLayoutEffect(() => {
    engine.current = new DiamondEngine(root.current!, spec)
    return () => {
      engine.current?.destroy()
      engine.current = null
    }
  }, [spec])

  useLayoutEffect(() => {
    live.current = state
    engine.current?.update({ open, phase, lane, picks, wheel })
  }, [state, open, phase, lane, picks, wheel, spec])

  const show = (first: number | null) => {
    dispatch({ type: 'open', phase: first })
    menu.current?.focus({ preventScroll: true })
  }
  const hide = () => {
    press.current = null
    dispatch({ type: 'close' })
    core.current?.focus({ preventScroll: true })
  }
  const pick = (hit: Hit) => {
    if (hit.phase === null || hit.lane === null) return
    dispatch({ type: 'pick', phase: hit.phase, lane: hit.lane })
    engine.current?.kick(hit.phase, hit.lane)
  }
  const openFromKeyboard = () => {
    engine.current?.point(null)
    show(0)
  }

  const moveCursor = (type: string, at: { x: number; y: number }) => {
    const el = cursor.current!
    const inside =
      type === 'mouse' &&
      Math.abs(at.x) < spec.width / 2 &&
      Math.abs(at.y) < spec.height / 2 &&
      Math.hypot(at.x - engine.current!.discAt, at.y) > spec.disc
    el.style.opacity = inside ? '1' : '0'
    el.style.transform = `translate(${at.x}px,${at.y}px)`
  }

  const openFromPress = (e: ReactPointerEvent) => {
    if (open || e.button !== 0) return
    e.preventDefault()
    const at = engine.current!.locate(e.clientX, e.clientY)
    press.current = { id: e.pointerId, opening: true, seen: null, hit: NOTHING, ...at }
    anchor.current = at
    root.current!.setPointerCapture(e.pointerId)
    moveCursor(e.pointerType, at)
    show(null)
  }

  // Read from the window, and always attached, so quick taps and long drags are both caught.
  useEffect(() => {
    const locate = (e: PointerEvent) => engine.current!.locate(e.clientX, e.clientY)
    const track = (e: PointerEvent): Hit | null => {
      const at = locate(e)
      moveCursor(e.pointerType, at)
      if (anchor.current) {
        if (!travelled(anchor.current, at)) return null
        anchor.current = null
      }
      const hit = { ...hitTest(spec, at.x, at.y, live.current) }
      const from = press.current
      // The first touch opens a phase; its methods wait for a second touch or a drag.
      if (from && !from.opening && from.seen !== hit.phase && !travelled(from, at)) hit.lane = null
      engine.current!.point(hit.phase === null ? null : at)
      dispatch({ type: 'highlight', hit: { phase: hit.phase, lane: hit.lane } })
      return hit
    }
    const move = (e: PointerEvent) => {
      const from = press.current
      if (from ? from.id !== e.pointerId : !live.current.open) return
      if (from && !from.opening && !travelled(from, locate(e))) return
      track(e)
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || press.current || !live.current.open) return
      const at = locate(e)
      if (Math.abs(at.y) > spec.height / 2 + 20 || Math.abs(at.x) > spec.width / 2 + 40) return hide()
      if (Math.hypot(at.x - engine.current!.discAt, at.y) < spec.disc) {
        e.preventDefault()
        return hide()
      }
      anchor.current = null
      press.current = { id: e.pointerId, opening: false, seen: live.current.phase, hit: NOTHING, ...at }
      press.current.hit = track(e) ?? NOTHING
    }
    const up = (e: PointerEvent) => {
      const from = press.current
      if (from?.id !== e.pointerId) return
      const hit = !from.opening && !travelled(from, locate(e)) ? from.hit : track(e)
      press.current = null
      if (hit) pick(hit)
    }
    const cancel = () => {
      press.current = null
    }
    addEventListener('pointermove', move)
    addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
    }
  }, [spec])

  useEffect(() => {
    const pointer = () => frame.current!.setAttribute('data-pointer', '')
    const keys = (e: globalThis.KeyboardEvent) => {
      frame.current!.removeAttribute('data-pointer')
      const target = e.target as HTMLElement
      const idle = target === document.body || target === document.documentElement
      if (e.code === 'Space' && idle && !e.repeat && !live.current.open) {
        e.preventDefault()
        openFromKeyboard()
      }
    }
    addEventListener('pointerdown', pointer, true)
    addEventListener('keydown', keys, true)
    return () => {
      removeEventListener('pointerdown', pointer, true)
      removeEventListener('keydown', keys, true)
    }
  }, [])

  const onKey = (e: KeyboardEvent) => {
    if (!open || e.ctrlKey || e.metaKey || e.altKey) return
    const go = (hit: Hit) => {
      engine.current?.point(null)
      dispatch({ type: 'highlight', hit })
    }
    const at = phase ?? -1
    if (e.key === 'ArrowRight') go({ phase: Math.min(at + 1, 3), lane })
    else if (e.key === 'ArrowLeft') go({ phase: phase === null ? 3 : Math.max(at - 1, 0), lane })
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const by = e.key === 'ArrowDown' ? 1 : -1
      go({ phase: phase ?? 0, lane: lane === null ? 2 : Math.max(0, Math.min(LANES - 1, lane + by)) })
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (e.repeat) return
      if (lane === null) go({ phase: phase ?? 0, lane: 2 })
      else pick(state)
    } else if (e.key === 'Escape') hide()
    else if (e.key === 'Tab') return hide()
    else return
    e.preventDefault()
  }

  const chosen = picks.flatMap((p, i) => (p === null ? [] : [phases[i].methods[p].name]))
  const touch = matchMedia('(hover: none)').matches
  const guidance = open
    ? phase === null
      ? `${touch ? 'Tap' : 'Point at'} a phase, then pull away from the middle.`
      : lane === null
        ? phases[phase].aim
        : `${phases[phase].methods[lane].name}: ${phases[phase].methods[lane].note}.`
    : chosen.length
      ? chosen.map((name) => name.replaceAll(' ', '\u00a0')).join(' → ')
      : `${touch ? 'Tap' : 'Click'} to open the design process.`
  const itemId = (i: number, j: number) => `${uid}m${i}-${j}`

  const slats = (lit: boolean) =>
    phases.map((p, i) => (
      <g key={p.name}>
        {p.methods.map((m, j) => (
          <g
            key={m.name}
            {...(lit ? { 'data-lit': `${i}-${j}` } : { 'data-slat': `${i}-${j}` })}
            className={picks[i] === j ? 'dd-slat dd-picked' : 'dd-slat'}
            style={{ display: 'none' }}
          >
            <path />
            <text dy=".35em" fontSize={spec.font} style={{ textAnchor: i % 2 ? 'start' : 'end' }}>
              {m.name}
            </text>
          </g>
        ))}
      </g>
    ))

  const box = `${-spec.width / 2} ${-spec.height / 2} ${spec.width} ${spec.height}`
  return (
    <div className={narrow ? 'rd dd dd-narrow' : 'rd dd'} data-open={open || undefined} ref={frame}>
      <div className="rd-stage" ref={root} style={{ aspectRatio: `${spec.width} / ${spec.height}` }}>
        <div className="rd-scaler" style={{ width: spec.width, height: spec.height }}>
          <div className="rd-body">
            <svg className="rd-layer" viewBox={box} aria-hidden="true">
              {['M-4-5a4 4 0 1 1 5.5 3.7C0-.6 0 .3 0 1.5M0 5.5v.1', 'm-6 .5 4 4L6-4'].map((d) => (
                <g className="dd-hub" key={d}>
                  <circle r={spec.hub} />
                  {!narrow && <path d={d} />}
                </g>
              ))}
              {slats(false)}
              {phases.map((p, i) => (
                <text className="dd-name" key={p.name} data-name={i} textAnchor="middle" fontSize={spec.font}>
                  {p.name}
                </text>
              ))}
            </svg>
            <canvas className="rd-layer rd-glow" />
            <svg className="rd-layer rd-lit" viewBox={box} aria-hidden="true">
              {slats(true)}
            </svg>
            <canvas className="rd-layer rd-line" />
            <button
              ref={core}
              type="button"
              className="rd-core"
              aria-haspopup="menu"
              aria-expanded={open}
              aria-label={`Double Diamond, ${chosen.length} of 4 chosen. Open`}
              tabIndex={open ? -1 : 0}
              onPointerDown={openFromPress}
              onClick={(e) => {
                if (e.detail === 0 && !open) openFromKeyboard()
              }}
            >
              <span className="rd-clip">
                <span className="rd-shell" />
                <span className="rd-pill">
                  <span className="rd-orb">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {icon}
                    </svg>
                  </span>
                  <span className="rd-name">Double Diamond</span>
                  <kbd>{chosen.length ? `${chosen.length}/4` : 'Space'}</kbd>
                </span>
                <span className="rd-readouts">
                  {slots.map((s) => (
                    <span key={s.slot} data-slot={s.slot}>
                      <b>{s.value}</b>
                      {s.label && <i>{s.label}</i>}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          </div>
          <div className="rd-cursor" ref={cursor} />
        </div>
      </div>

      <div
        ref={menu}
        className="rd-menu"
        role="menu"
        aria-label="Double Diamond"
        aria-hidden={!open}
        aria-activedescendant={
          phase === null ? undefined : lane === null ? `${uid}p${phase}` : itemId(phase, lane)
        }
        tabIndex={-1}
        onKeyDown={onKey}
      >
        {phases.map((p, i) => (
          <div key={p.name} role="group" aria-label={p.name}>
            <div role="menuitem" id={`${uid}p${i}`}>
              {p.name}. {p.aim}
            </div>
            {p.methods.map((m, j) => (
              <div
                key={m.name}
                role="menuitemcheckbox"
                aria-checked={picks[i] === j}
                id={itemId(i, j)}
                onClick={() => pick({ phase: i, lane: j })}
              >
                {p.name}, {m.name}: {m.note}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="rd-hint">{guidance}</p>
    </div>
  )
}
