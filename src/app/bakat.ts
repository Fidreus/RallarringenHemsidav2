/**
 * Bakåtknappen går ett steg uppåt i sidan i stället för att lämna den: den stänger kartan eller Om sidan, och pausar loppet.
 * `djup` är hur många steg ner besökaren är. Varje steg är en egen plats i historiken. null = låt den vara som den är.
 */
import { useEffect, useRef } from 'react'
import { spara } from './styr'

const plats = () => (history.state as { djup?: number } | null)?.djup ?? 0

/** `upp(till)` anropas när besökaren backat, med steget som är kvar. */
export function useBakat(djup: number | null, upp: (till: number) => void) {
  const gor = useRef(upp), har = useRef(plats())
  gor.current = upp
  useEffect(() => {
    if (djup === null) return
    try {
      if (har.current < djup) spara()
      while (har.current < djup) history.pushState({ djup: ++har.current }, '')
      if (har.current > djup) { const steg = djup - har.current; har.current = djup; history.go(steg) }
    } catch { /* inbäddad sida som inte får röra historiken */ }
  }, [djup])
  useEffect(() => {
    const byt = () => {
      const forr = har.current
      har.current = plats()
      if (har.current < forr) gor.current(har.current)
      if (!location.hash) spara() // platsen man kom till har kvar adressen från när man lämnade den
    }
    addEventListener('popstate', byt)
    return () => removeEventListener('popstate', byt)
  }, [])
}
