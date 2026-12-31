import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { ButtonEngine, STAGE } from './engine'
import { PIECES, laws, reduce, sceneOf, start } from './laws'
import './laws.css'

const slots = Array.from({ length: PIECES }, (_, i) => i)

/** One button that proves eight laws of UX by how it behaves. */
export function LawsButton() {
  const stage = useRef<HTMLDivElement>(null)
  const engine = useRef<ButtonEngine>(null)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 700px)').matches)
  const [state, dispatch] = useReducer(reduce, start)
  const { law, play, seen, refused } = state
  const scene = sceneOf(state, narrow)
  const size = STAGE[narrow ? 'narrow' : 'wide']
  const live = useRef(scene)

  useEffect(() => {
    const query = matchMedia('(max-width: 700px)')
    const change = () => setNarrow(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useLayoutEffect(() => {
    engine.current = new ButtonEngine(stage.current!, size.width)
    return () => {
      engine.current?.destroy()
      engine.current = null
    }
  }, [size])

  useLayoutEffect(() => {
    live.current = sceneOf(state, narrow)
    const { pieces } = live.current
    // A piece about to fold away hands its focus back to the first one.
    const focused = Number((document.activeElement as HTMLElement | null)?.dataset.piece ?? 0)
    if (focused >= pieces.length)
      stage.current!.querySelector<HTMLElement>('[data-piece="0"]')!.focus({ preventScroll: true })
    engine.current!.show(pieces)
  }, [state, narrow])

  useEffect(() => {
    if (refused.count) engine.current?.refuse(refused.id)
  }, [refused])

  useEffect(() => {
    if (!scene.wait || play.result) return
    const timer = setTimeout(() => dispatch({ type: 'timer', at: performance.now() }), scene.wait)
    return () => clearTimeout(timer)
  }, [law, play.step, play.result, scene.wait])

  // Let go anywhere, even outside the piece.
  useEffect(() => {
    const release = () => slots.forEach((id) => engine.current?.hold(id, false))
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (by) dispatch({ type: 'go', law: law + by })
    }
    addEventListener('pointerup', release)
    addEventListener('pointercancel', release)
    addEventListener('keydown', keys)
    return () => {
      removeEventListener('pointerup', release)
      removeEventListener('pointercancel', release)
      removeEventListener('keydown', keys)
    }
  }, [law])

  const press = (id: number) => {
    if (!live.current.dead) engine.current!.bump(id)
    dispatch({ type: 'press', id, at: performance.now() })
  }

  const upcoming = laws[(law + 1) % laws.length].name

  return (
    <div className="lb" data-dead={scene.dead || undefined}>
      <div className="lb-stage" ref={stage} style={{ aspectRatio: `${size.width} / ${size.height}` }}>
        <div className="lb-scaler">
          {slots.map((id) => {
            const p = scene.pieces[id]
            return (
              <button
                key={id}
                type="button"
                className="lb-piece"
                data-piece={id}
                data-tone={p?.tone}
                data-done={(id === 0 && play.result !== null) || undefined}
                tabIndex={p ? 0 : -1}
                aria-hidden={!p}
                aria-label={p ? (p.label && !p.aria ? undefined : p.aria) : undefined}
                style={{ visibility: 'hidden', pointerEvents: p ? undefined : 'none' }}
                onPointerDown={(e) => {
                  if (e.button === 0 && !live.current.dead) engine.current!.hold(id, true)
                }}
                onClick={() => press(id)}
              >
                <span className="lb-glow" />
                <span className="lb-face">
                  <span className="lb-fill" />
                  {p?.label && (
                    <span className="lb-text" key={`${law}-${p.label}`} style={{ fontSize: p.size }}>
                      <b>{p.label}</b>
                      {p.note && <i>{p.note}</i>}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <p className="lb-hint" aria-live="polite">
        {scene.hint}
        {play.result && <span>Press for {upcoming}.</span>}
      </p>
      <nav className="lb-ticks" aria-label="Laws">
        {laws.map((l, i) => (
          <button
            key={l.name}
            type="button"
            aria-label={seen[i] ? `${l.name}, done` : l.name}
            aria-current={i === law || undefined}
            data-seen={seen[i] || undefined}
            onClick={() => dispatch({ type: 'go', law: i })}
          />
        ))}
      </nav>
    </div>
  )
}
