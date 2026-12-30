import {
  useEffect,
  useId,
  useLayoutEffect,
  useReducer,
  useRef,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { DialEngine, type Rim } from './engine'
import { STAGE, hitTest, type Hit } from './geometry'
import type { DialMark, DialSelection, DialTool, DialTrigger, Readout } from './types'
import './radial-dial.css'

export interface RadialDialProps {
  tools: DialTool[]
  /** Selected when the dial first appears. Defaults to the first tool. */
  defaultValue?: DialSelection
  onSelect?: (selection: DialSelection) => void
  /** Centre text while nothing is highlighted. */
  prompt?: string
  /** Lets the space bar open the dial from anywhere on the page. */
  spaceShortcut?: boolean
  /** Shows the line of guidance under the dial. */
  hint?: boolean
  /**
   * Keeps the dial open after a choice and shows a tool's actions as soon as it is highlighted.
   * Only actions can be chosen. For repeated choices, such as rating a list.
   */
  keepOpen?: boolean
  /** Replaces the selected tool on the closed pill. */
  trigger?: DialTrigger
  /** Colours a tool and one of its actions, by tool id. */
  marks?: Record<string, DialMark>
  /** Colour stops for the glowing edge. Define outside the component. */
  rim?: Rim
  onHighlight?: (highlight: DialSelection | null) => void
}

interface Press {
  id: number
  /** Whether this press is the one that opened the dial. */
  opening: boolean
  /** The tool already highlighted when the press began. */
  seen: number | null
  /** What the press landed on. */
  hit: Hit
  x: number
  y: number
}

interface Slot extends Readout {
  slot: number
}

interface State extends Hit {
  open: boolean
  slots: Slot[]
  selected: { tool: number; action: number | null }
  used: boolean
}

type Event =
  | { type: 'open'; tool: number | null }
  | { type: 'close' }
  | { type: 'highlight'; hit: Hit }
  | { type: 'commit'; hit: Hit; stay?: boolean }

const NOTHING: Hit = { tool: null, action: null }
/** Pointer travel that turns a press into a drag. */
const DRAG = 8

const travelled = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y) > DRAG

const readoutFor = (tools: DialTool[], hit: Hit, prompt: string): Readout => {
  if (hit.tool === null) return { value: prompt }
  const tool = tools[hit.tool]
  return (hit.action !== null && tool.actions?.[hit.action].readout) || tool.readout
}

const size = ({ value, label }: Readout) =>
  !label ? 'prompt' : value.length <= 4 ? 'large' : value.length <= 7 ? 'medium' : 'small'

export function RadialDial({
  tools,
  defaultValue,
  onSelect,
  prompt = 'Where to?',
  spaceShortcut = true,
  hint = true,
  keepOpen = false,
  trigger,
  marks,
  rim,
  onHighlight,
}: RadialDialProps) {
  const uid = useId()
  const root = useRef<HTMLDivElement>(null)
  const core = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const ripple = useRef<HTMLSpanElement>(null)
  const engine = useRef<DialEngine>(null)
  const press = useRef<Press | null>(null)
  /** While set, the pointer must travel from here before it counts. */
  const anchor = useRef<{ x: number; y: number } | null>(null)

  const reduce = (state: State, event: Event): State => {
    if (event.type === 'close') return { ...state, ...NOTHING, open: false }
    if (event.type === 'commit') {
      const { tool, action } = event.hit
      if (tool === null) return state
      if (event.stay) return { ...state, selected: { tool, action } }
      return { ...state, ...NOTHING, open: false, used: true, selected: { tool, action } }
    }
    const hit = event.type === 'open' ? { tool: event.tool, action: null } : event.hit
    const readout = readoutFor(tools, hit, prompt)
    if (event.type === 'open') {
      return { ...state, ...hit, open: true, slots: [{ ...readout, slot: 0 }] }
    }
    if (!state.open || (hit.tool === state.tool && hit.action === state.action)) return state

    const last = state.slots[state.slots.length - 1]
    if (last.value === readout.value && last.label === readout.label) return { ...state, ...hit }
    // Readouts sit on a wheel that rolls the way the selection moved.
    const n = tools.length
    const position = (h: Hit) => (h.tool === null ? 0 : h.tool + 1 + ((h.action ?? 1) + 1) / 100)
    const step = position(hit) - position(state)
    const wrapped = state.tool !== null && hit.tool !== null && Math.abs(step) > n / 2 ? -step : step
    const slot = last.slot + (wrapped >= 0 ? 1 : -1)
    const slots = state.slots.filter((s) => s.slot !== slot && Math.abs(s.slot - slot) < 4)
    return { ...state, ...hit, slots: [...slots, { ...readout, slot }] }
  }

  const [state, dispatch] = useReducer(reduce, undefined, (): State => {
    const tool = Math.max(0, tools.findIndex((t) => t.id === defaultValue?.tool))
    const action = tools[tool].actions?.findIndex((a) => a.id === defaultValue?.action) ?? -1
    return {
      ...NOTHING,
      open: false,
      used: false,
      slots: [{ value: prompt, slot: 0 }],
      selected: { tool, action: action < 0 ? null : action },
    }
  })
  const { open, tool, action, slots, selected } = state
  const wheel = slots[slots.length - 1].slot
  const live = useRef(state)

  // Focus returns to the pill from script, so the browser cannot tell which input was used.
  useEffect(() => {
    const frame = root.current!.parentElement!
    const pointer = () => frame.setAttribute('data-pointer', '')
    const keys = () => frame.removeAttribute('data-pointer')
    addEventListener('pointerdown', pointer, true)
    addEventListener('keydown', keys, true)
    return () => {
      removeEventListener('pointerdown', pointer, true)
      removeEventListener('keydown', keys, true)
    }
  }, [])

  useLayoutEffect(() => {
    engine.current = new DialEngine(root.current!, rim)
    return () => {
      engine.current?.destroy()
      engine.current = null
    }
  }, [tools, rim])

  useLayoutEffect(() => {
    live.current = state
    engine.current?.update({ open, tool, action, wheel, pinned: keepOpen })
  }, [state, open, tool, action, wheel, tools, rim, keepOpen])

  const highlighted = useRef(onHighlight)
  highlighted.current = onHighlight
  useEffect(() => {
    highlighted.current?.(
      tool === null
        ? null
        : {
            tool: tools[tool].id,
            action: action === null ? undefined : tools[tool].actions?.[action].id,
          },
    )
  }, [tool, action, tools])

  const show = (first: number | null) => {
    dispatch({ type: 'open', tool: first })
    menu.current?.focus({ preventScroll: true })
  }

  const report = (hit: Hit) => {
    const chosen = tools[hit.tool!]
    onSelect?.({
      tool: chosen.id,
      action: hit.action === null ? undefined : chosen.actions?.[hit.action].id,
    })
  }

  const choose = (hit: Hit) => {
    if (!keepOpen) return hide(hit)
    if (hit.tool === null || hit.action === null) return
    dispatch({ type: 'commit', hit, stay: true })
    engine.current?.pulse(hit.tool)
    report(hit)
  }

  const hide = (commit?: Hit) => {
    press.current = null
    if (commit && commit.tool !== null) {
      dispatch({ type: 'commit', hit: commit })
      report(commit)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        ripple.current?.animate(
          [
            { inset: '0px', opacity: 0 },
            { inset: '-13px', opacity: 0.9, offset: 0.25 },
            { inset: '-34px', opacity: 0 },
          ],
          { duration: 760, delay: 90, easing: 'cubic-bezier(.16,.8,.3,1)' },
        )
      }
    } else dispatch({ type: 'close' })
    core.current?.focus({ preventScroll: true })
  }

  const openFromPress = (e: ReactPointerEvent) => {
    if (open || e.button !== 0) return
    e.preventDefault()
    const at = engine.current!.locate(e.clientX, e.clientY)
    press.current = { id: e.pointerId, opening: true, seen: null, hit: NOTHING, ...at }
    anchor.current = at
    // Touch would otherwise keep sending events to the pill as it changes shape.
    root.current!.setPointerCapture(e.pointerId)
    moveCursor(e.pointerType, at)
    show(null)
  }

  const moveCursor = (type: string, at: { x: number; y: number }) => {
    const el = cursor.current!
    const inside = type === 'mouse' && Math.max(Math.abs(at.x), Math.abs(at.y)) < STAGE / 2
    el.style.opacity = inside ? '1' : '0'
    el.style.transform = `translate(${at.x}px,${at.y}px)`
  }

  // Pointer input is read from the window, so a drag can run past the dial. The listeners stay
  // attached while closed, because a quick tap can end before the opening has rendered.
  useEffect(() => {
    const counts = tools.map((t) => t.actions?.length ?? 0)
    const read = (at: { x: number; y: number }) => hitTest(at.x, at.y, counts, live.current, keepOpen)

    const track = (e: PointerEvent) => {
      const at = engine.current!.locate(e.clientX, e.clientY)
      moveCursor(e.pointerType, at)
      if (anchor.current) {
        if (!travelled(anchor.current, at)) return null
        anchor.current = null
      }
      engine.current!.point(at)
      const hit = read(at)
      // The first touch on a tool introduces it; its actions wait for a second touch or a drag.
      const from = press.current
      if (keepOpen && from && !from.opening && from.seen !== hit.tool && !travelled(from, at))
        hit.action = null
      dispatch({ type: 'highlight', hit })
      return hit
    }
    const move = (e: PointerEvent) => {
      const from = press.current
      if (from ? from.id !== e.pointerId : !live.current.open) return
      // Wedges slide once touched. Until the press becomes a drag, stay with the one it landed on.
      if (from && !from.opening && !travelled(from, engine.current!.locate(e.clientX, e.clientY)))
        return
      track(e)
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || press.current || !live.current.open) return
      const at = engine.current!.locate(e.clientX, e.clientY)
      if (Math.hypot(at.x, at.y) > 340) return hide()
      anchor.current = null
      press.current = { id: e.pointerId, opening: false, seen: live.current.tool, hit: NOTHING, ...at }
      press.current.hit = track(e) ?? NOTHING
    }
    const up = (e: PointerEvent) => {
      const current = press.current
      if (current?.id !== e.pointerId) return
      const at = engine.current!.locate(e.clientX, e.clientY)
      const tapped = !current.opening && !travelled(current, at)
      const hit = tapped ? current.hit : track(e)
      press.current = null
      if (hit && hit.tool !== null) choose(hit)
      else if (!current.opening) hide()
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
  }, [tools, keepOpen, onSelect])

  useEffect(() => {
    if (!spaceShortcut || open) return
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement
      if (target !== document.body && target !== document.documentElement) return
      e.preventDefault()
      openFromKeyboard()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  const openFromKeyboard = () => {
    engine.current?.point(null)
    show(selected.tool)
  }

  const onMenuKey = (e: KeyboardEvent) => {
    if (!open || e.ctrlKey || e.metaKey || e.altKey) return
    const n = tools.length
    const go = (hit: Hit) => {
      engine.current?.point(null)
      dispatch({ type: 'highlight', hit })
    }
    const actions = tool === null ? 0 : (tools[tool].actions?.length ?? 0)
    const turn = (by: 1 | -1) => {
      if (tool === null) go({ tool: by > 0 ? 0 : n - 1, action: null })
      else if (action !== null && action + by >= 0 && action + by < actions)
        go({ tool, action: action + by })
      else if (action === null) go({ tool: (tool + by + n) % n, action: null })
    }
    switch (e.key) {
      case 'ArrowRight':
        turn(1)
        break
      case 'ArrowLeft':
        turn(-1)
        break
      case 'ArrowUp':
        if (tool === null) go({ tool: selected.tool, action: null })
        else if (action === null && actions) go({ tool, action: Math.floor((actions - 1) / 2) })
        break
      case 'ArrowDown':
        go({ tool: action !== null ? tool : null, action: null })
        break
      case 'Home':
        go({ tool: 0, action: null })
        break
      case 'End':
        go({ tool: n - 1, action: null })
        break
      case 'Enter':
      case ' ':
        if (e.repeat) break
        if (keepOpen && tool !== null && action === null && actions)
          go({ tool, action: Math.floor((actions - 1) / 2) })
        else if (keepOpen && tool === null) hide()
        else choose({ tool, action })
        break
      case 'Escape':
        hide()
        break
      case 'Tab':
        hide()
        return
      default: {
        if (e.key.length !== 1) return
        const from = (tool ?? -1) + 1
        const k = tools.findIndex((_, i) =>
          tools[(from + i) % n].label.toLowerCase().startsWith(e.key.toLowerCase()),
        )
        if (k < 0) return
        go({ tool: (from + k) % n, action: null })
      }
    }
    e.preventDefault()
  }

  const toolId = (i: number) => `${uid}t${i}`
  const actionId = (i: number, j: number) => `${uid}t${i}a${j}`
  const activeId =
    tool === null ? undefined : action === null ? toolId(tool) : actionId(tool, action)
  const current = tools[selected.tool]
  const currentAction = selected.action === null ? undefined : current.actions?.[selected.action]

  const pill = trigger ?? { label: current.label, detail: currentAction?.label }

  const name = (h: Hit) => {
    if (h.tool === null) return ''
    const t = tools[h.tool]
    return h.action === null ? t.label : `${t.label} · ${t.actions![h.action].label}`
  }
  const touch = matchMedia('(hover: none)').matches
  const guidance = open
    ? tool === null
      ? 'Drag from the button to a tool. Keep going to see its actions.'
      : action === null && tools[tool].actions?.length
        ? `${name(state)} — pull farther for actions`
        : name(state)
    : state.used
      ? name(selected)
      : `${touch ? 'Tap' : 'Click'} the button to open the dial.`

  return (
    <div className="rd" data-open={open || undefined}>
      <div className="rd-stage" ref={root}>
        <div className="rd-scaler">
          <div className="rd-body">
            <svg className="rd-layer" viewBox="-300 -300 600 600" aria-hidden="true">
              {tools.map((t, i) => (
                <g key={t.id}>
                  {t.actions?.map((a, j) => (
                    <g key={a.id} data-action={`t${i}a${j}`} style={{ display: 'none' }}>
                      <path
                        className="rd-wedge"
                        style={{ fill: marks?.[t.id]?.action === a.id ? marks[t.id].colour : undefined }}
                      />
                      <text className="rd-action-label">
                        <textPath href={`#${uid}arc${i}-${j}`} startOffset="50%">
                          {a.label}
                        </textPath>
                      </text>
                    </g>
                  ))}
                  <g data-tool={`t${i}`} style={{ display: 'none' }}>
                    <path className="rd-wedge" style={{ fill: marks?.[t.id]?.colour }} />
                    <g className="rd-icon">
                      <g transform="translate(-12 -12)">{t.icon}</g>
                    </g>
                  </g>
                </g>
              ))}
            </svg>
            <canvas className="rd-layer rd-glow" />
            <svg className="rd-layer rd-lit" viewBox="-300 -300 600 600" aria-hidden="true">
              <defs>
                <radialGradient
                  id={`${uid}ink`}
                  gradientUnits="userSpaceOnUse"
                  cx="0"
                  cy="0"
                  r={252}
                >
                  <stop offset=".4" className="rd-ink-inner" />
                  <stop offset="1" className="rd-ink-outer" />
                </radialGradient>
              </defs>
              {tools.map((t, i) => (
                <g key={t.id}>
                  {t.actions?.map((a, j) => (
                    <g key={a.id} data-lit={`t${i}a${j}`} style={{ display: 'none' }}>
                      <path className="rd-arc" id={`${uid}arc${i}-${j}`} />
                      <path className="rd-wedge" fill={`url(#${uid}ink)`} />
                      <text className="rd-action-label">
                        <textPath href={`#${uid}arc${i}-${j}`} startOffset="50%">
                          {a.label}
                        </textPath>
                      </text>
                    </g>
                  ))}
                  <g data-lit={`t${i}`} style={{ display: 'none' }}>
                    <path className="rd-arc" id={`${uid}arc${i}`} />
                    <path className="rd-wedge" fill={`url(#${uid}ink)`} />
                    <g className="rd-icon">
                      <g transform="translate(-12 -12)">{t.icon}</g>
                    </g>
                    <text className="rd-tool-label">
                      <textPath href={`#${uid}arc${i}`} startOffset="50%">
                        {t.label}
                      </textPath>
                    </text>
                  </g>
                </g>
              ))}
            </svg>
            <canvas className="rd-layer rd-line" />

            <button
              ref={core}
              type="button"
              className="rd-core"
              aria-haspopup="menu"
              aria-expanded={open}
              aria-label={`${trigger ? `${trigger.label} ${trigger.detail ?? ''}` : name(selected).replace(' · ', ', ')}. Open dial`}
              tabIndex={open ? -1 : 0}
              onPointerDown={openFromPress}
              onClick={(e) => {
                // Real pointer clicks were handled on press; this is keyboard or assistive tech.
                if (e.detail === 0 && !open) openFromKeyboard()
              }}
            >
              <span className="rd-ripple" ref={ripple} />
              <span className="rd-clip">
                <span className="rd-shell" />
                <span className="rd-pill">
                  <span className="rd-orb">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {trigger?.icon ?? current.icon}
                    </svg>
                  </span>
                  <span className="rd-name">
                    {pill.label}
                    {pill.detail && <small>{pill.detail}</small>}
                  </span>
                  {spaceShortcut && <kbd>Space</kbd>}
                </span>
                <span className="rd-readouts">
                  {slots.map((s) => (
                    <span key={s.slot} data-slot={s.slot} data-size={size(s)}>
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
        aria-label={prompt}
        aria-hidden={!open}
        aria-activedescendant={activeId}
        tabIndex={-1}
        onKeyDown={onMenuKey}
      >
        {tools.map((t, i) => (
          <div key={t.id} role="none">
            <div role="menuitem" id={toolId(i)} onClick={() => choose({ tool: i, action: null })}>
              {t.description ?? `${t.label}, ${t.readout.value} ${t.readout.label ?? ''}`}
            </div>
            {t.actions?.map((a, j) => (
              <div
                key={a.id}
                role="menuitem"
                id={actionId(i, j)}
                onClick={() => choose({ tool: i, action: j })}
              >
                {t.label}, {a.label}
              </div>
            ))}
          </div>
        ))}
      </div>

      {hint && <p className="rd-hint">{guidance}</p>}
    </div>
  )
}

