import { StrictMode, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { RadialDial, type DialMark, type DialSelection, type Rim } from '../radial-dial'
import { heuristics, severities, tools } from './heuristics'
import './heuristics.css'

const rim: Rim = [
  [0, 'rgba(255,58,66,1)'],
  [0.12, 'rgba(255,150,146,1)'],
  [0.2, 'rgba(255,236,232,.9)'],
  [0.31, 'rgba(255,58,66,.25)'],
  [0.45, 'rgba(255,20,36,1)'],
  [0.56, 'rgba(255,120,116,1)'],
  [0.64, 'rgba(255,255,255,.95)'],
  [0.74, 'rgba(255,40,52,.3)'],
  [0.88, 'rgba(255,20,36,1)'],
  [1, 'rgba(255,58,66,1)'],
]

const icon = (
  <>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5M8 10.7l1.8 1.8 3.2-3.4" />
  </>
)

type Ratings = Record<string, number>

function App() {
  const [skin, setSkin] = useState<'red' | 'black'>('red')
  const [ratings, setRatings] = useState<Ratings>({})
  const [active, setActive] = useState<DialSelection | null>(null)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)

  document.documentElement.dataset.skin = skin

  const marks = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(ratings).map(([id, level]): [string, DialMark] => [
          id,
          { action: String(level), colour: `var(--severity-${level})` },
        ]),
      ),
    [ratings],
  )

  const rated = heuristics.filter((h) => h.id in ratings)
  const findings = [...rated].sort((a, b) => ratings[b.id] - ratings[a.id])
  const index = heuristics.findIndex((h) => h.id === active?.tool)
  const current = index < 0 ? null : heuristics[index]
  const level = active?.action !== undefined ? Number(active.action) : current && ratings[current.id]

  const copy = async () => {
    const lines = findings.map(
      (h) => `${ratings[h.id]} ${severities[ratings[h.id]].name}: ${h.name}`,
    )
    const text = `Heuristic evaluation (${rated.length} of 10 rated)\n\n${lines.join('\n')}`
    const done = await navigator.clipboard.writeText(text).then(
      () => 'yes' as const,
      () => 'no' as const,
    )
    setCopied(done)
    setTimeout(() => setCopied(null), 1800)
  }

  return (
    <>
      <main>
        <section className="dial">
          <RadialDial
            tools={tools}
            rim={rim}
            marks={marks}
            keepOpen
            hint={false}
            prompt="Rate it"
            trigger={{
              label: 'Evaluate',
              detail: rated.length ? `${rated.length}/10` : undefined,
              icon,
            }}
            onHighlight={setActive}
            onSelect={({ tool, action }) => setRatings((r) => ({ ...r, [tool]: Number(action) }))}
          />
        </section>

        <section className="text">
          {current ? (
            <div className="heuristic" key={current.id}>
              <h2>{current.name}</h2>
              <p>{current.rule}</p>
              <p className="check">{current.check}</p>
              <p className="severity">
                {typeof level === 'number' ? (
                  <>
                    <b>
                      {level} {severities[level].name}.
                    </b>{' '}
                    {severities[level].advice}
                  </>
                ) : (
                  'Rate it on the outer ring, from 0 to 4.'
                )}
              </p>
            </div>
          ) : findings.length ? (
            <div>
              <h1>{rated.length} of 10 rated</h1>
              <ol>
                {findings.slice(0, 4).map((h) => (
                  <li key={h.id}>
                    <b>{ratings[h.id]}</b> {h.name}
                  </li>
                ))}
              </ol>
              {findings.length > 4 && <p className="more">and {findings.length - 4} more</p>}
              <div className="buttons">
                <button type="button" onClick={copy}>
                  {copied === 'yes' ? 'Copied' : copied === 'no' ? 'Could not copy' : 'Copy findings'}
                </button>
                <button type="button" className="quiet" onClick={() => setRatings({})}>
                  Start over
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h1>10 usability heuristics</h1>
              <p>
                Jakob Nielsen’s checklist as a dial. Open it and point at a heuristic to read it.
                Then pull outward to rate how badly a product breaks it.
              </p>
            </div>
          )}
        </section>
      </main>
      <button
        type="button"
        className="skin"
        onClick={() => setSkin(skin === 'red' ? 'black' : 'red')}
        aria-label={`Switch to ${skin === 'red' ? 'black' : 'red'}`}
      />
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
