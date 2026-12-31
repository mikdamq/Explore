import { StrictMode, useLayoutEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './poster.css'

function Poster({ children }: { children: ReactNode }) {
  const [skin, setSkin] = useState<'red' | 'black'>('red')
  useLayoutEffect(() => {
    document.documentElement.dataset.skin = skin
  }, [skin])
  return (
    <>
      <main>{children}</main>
      <button
        type="button"
        className="skin"
        onClick={() => setSkin(skin === 'red' ? 'black' : 'red')}
        aria-label={`Switch to ${skin === 'red' ? 'black' : 'red'}`}
      />
    </>
  )
}

/** Puts one piece on a full page, with a dot that switches between red and black. */
export const mount = (piece: ReactNode) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Poster>{piece}</Poster>
    </StrictMode>,
  )
