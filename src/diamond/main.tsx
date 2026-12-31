import { StrictMode, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DoubleDiamond } from './DoubleDiamond'

function App() {
  const [skin, setSkin] = useState<'red' | 'black'>('red')
  useLayoutEffect(() => {
    document.documentElement.dataset.skin = skin
  }, [skin])
  return (
    <>
      <main>
        <DoubleDiamond />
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
