import { StrictMode, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { Screen } from './Screen'
import { MirrorEngine, SLATS, WIDTH } from './engine'
import { KeeperMark, keepers } from './keepers'
import './mirror.css'

const intro = {
  en: {
    title: 'Most of it flips. Five things refuse.',
    text: 'Drag the seam to turn this banking app from English to Arabic.',
  },
  ar: {
    title: 'معظم الشاشة ينعكس، وخمسة عناصر ترفض.',
    text: 'اسحب الخط لتحويل التطبيق من الإنجليزية إلى العربية.',
  },
}

const DRAG = 6
const slat = WIDTH / SLATS

function App() {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const engine = useRef<MirrorEngine>(null)
  const touched = useRef(false)
  const press = useRef<{ id: number; x: number; from: number; moved: boolean } | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [share, setShare] = useState(0)

  useEffect(() => {
    const e = new MirrorEngine(root.current!, stage.current!)
    engine.current = e
    e.onSettle = (s) => setShare(Math.round(s * 100))
    // The opening sweep keeps the introduction on screen; after that, each refusal explains itself.
    e.onRefuse = (id) => {
      if (touched.current) setActive(id)
    }
    const sweep = setTimeout(() => {
      if (!touched.current) e.moveTo(WIDTH * 0.47, true)
    }, 650)
    return () => {
      clearTimeout(sweep)
      e.destroy()
    }
  }, [])

  useEffect(() => {
    const area = root.current!
    const down = (ev: PointerEvent) => {
      const target = ev.target as Element
      if (ev.button !== 0 || press.current || !target.closest('.stage, .seam')) return
      touched.current = true
      const { x } = engine.current!.locate(ev.clientX, ev.clientY)
      press.current = { id: ev.pointerId, x, from: engine.current!.seam.value, moved: false }
    }
    const move = (ev: PointerEvent) => {
      const p = press.current
      if (p?.id !== ev.pointerId) return
      const { x } = engine.current!.locate(ev.clientX, ev.clientY)
      if (!p.moved && Math.abs(x - p.x) < DRAG) return
      if (!p.moved) {
        p.moved = true
        root.current!.dataset.dragging = ''
      }
      engine.current!.moveTo(p.from + x - p.x)
    }
    const up = (ev: PointerEvent) => {
      const p = press.current
      if (p?.id !== ev.pointerId) return
      press.current = null
      delete root.current!.dataset.dragging
      if (p.moved) return engine.current!.release()
      const at = engine.current!.locate(ev.clientX, ev.clientY)
      const id = engine.current!.markAt(at)
      if (id) {
        engine.current!.show(id)
        setActive(id)
      } else engine.current!.moveTo(at.x, true)
    }
    const cancel = (ev: PointerEvent) => {
      if (press.current?.id !== ev.pointerId) return
      press.current = null
      delete root.current!.dataset.dragging
    }
    // Stops a mouse drag from selecting the words on either side.
    const still = (ev: MouseEvent) => {
      if ((ev.target as Element).closest('.stage, .seam')) ev.preventDefault()
    }
    area.addEventListener('mousedown', still)
    area.addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    return () => {
      area.removeEventListener('mousedown', still)
      area.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
    }
  }, [])

  const onKey = (e: KeyboardEvent) => {
    const at = engine.current!.seam.target
    const to = {
      ArrowLeft: at - 28,
      ArrowRight: at + 28,
      Home: WIDTH * 2,
      End: -WIDTH,
    }[e.key]
    if (to === undefined) return
    e.preventDefault()
    touched.current = true
    engine.current!.moveTo(to, true)
  }

  const choose = (id: string) => {
    touched.current = true
    setActive(id)
    engine.current!.show(id)
  }

  const keeper = keepers.find((k) => k.id === active)
  const panel = (lang: 'en' | 'ar') => (
    <section className={`panel panel-${lang}`} lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="words" key={active}>
        {keeper ? <h2>{keeper[lang].name}</h2> : <h1>{intro[lang].title}</h1>}
        <p>{keeper ? keeper[lang].why : intro[lang].text}</p>
      </div>
      <ul>
        {keepers.map((k) => (
          <li key={k.id}>
            <button type="button" aria-pressed={k.id === active} onClick={() => choose(k.id)}>
              {k[lang].name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <main ref={root}>
      <div className="field" />
      {panel('en')}
      <div className="device">
        <div className="stage" ref={stage} aria-hidden="true">
          <div className="crack" />
          <div className="flat flat-en">
            <Screen lang="en" />
          </div>
          <div className="flat flat-ar">
            <Screen lang="ar" />
          </div>
          {Array.from({ length: SLATS }, (_, i) => (
            <div className="slat" key={i} style={{ left: i * slat, width: slat }}>
              {(['en', 'ar'] as const).map((lang) => (
                <div className={`face face-${lang}`} key={lang}>
                  <div style={{ marginLeft: -i * slat }}>
                    <Screen lang={lang} />
                  </div>
                  <div className="shade" />
                </div>
              ))}
            </div>
          ))}
          <div className="marks">
            {keepers.map((k) => (
              <div className="mark" key={k.id} data-mark={k.id}>
                <KeeperMark keeper={k} />
              </div>
            ))}
          </div>
        </div>
      </div>
      {panel('ar')}
      <div className="seam">
        <div
          className="grip"
          role="slider"
          tabIndex={0}
          aria-label="Turn the app from English to Arabic"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={share}
          aria-valuetext={`${share}% Arabic`}
          onKeyDown={onKey}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />
          </svg>
        </div>
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
