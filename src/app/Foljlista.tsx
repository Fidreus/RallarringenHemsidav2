/** "Följ någon": de som är ute på gatan just nu, och vad de har för sig. */
import { useEffect, useRef, useState } from 'react'
import { useLager } from './lager'
import { folj, vadGor } from './styr'

export function Foljlista({ stang }: { stang(): void }) {
  const liv = useLager((s) => s.liv), vem = useLager((s) => s.folj)
  const ruta = useRef<HTMLElement>(null), [, igen] = useState(0)
  useEffect(() => {
    const fore = document.activeElement as HTMLElement | null
    ruta.current?.querySelector<HTMLElement>('[aria-pressed=true], li button')?.focus()
    const av = (e: KeyboardEvent) => { if (e.key === 'Escape') stang() }
    addEventListener('keydown', av)
    const t = setInterval(() => igen((n) => n + 1), 1000)
    return () => { removeEventListener('keydown', av); clearInterval(t); fore?.focus?.() }
  }, [])
  return (
    <section ref={ruta} className="foljlista" aria-label="Följ någon">
      <div className="guide-topp">
        <h2>Följ någon</h2>
        <button type="button" className="stang" aria-label="Stäng listan" onClick={stang}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      </div>
      <ul>
        {liv.map(({ id, namn }) => (
          <li key={id}><button type="button" aria-pressed={vem === id} onClick={() => { folj(id); stang() }}><b>{namn}</b><span>{vadGor(id)}</span></button></li>
        ))}
      </ul>
    </section>
  )
}
