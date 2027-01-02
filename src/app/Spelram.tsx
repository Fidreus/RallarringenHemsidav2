/** Spelets rutor, hämtade när spelet öppnas. Går de inte att hämta eller visa stängs bara spelet, inte hela sidan. */
import { Component, lazy, Suspense } from 'react'
import type { SpelId } from './adress'
import { SPEL } from './spelen'
import { spelFel } from './styr'

export class Spelram extends Component<{ id: SpelId }, { fel: boolean }> {
  state = { fel: false }
  static getDerivedStateFromError = () => ({ fel: true })
  // En ny för varje gång spelet öppnas: lazy minns annars att det misslyckades
  Rutor = lazy(() => SPEL[this.props.id].rutor().then((m) => ({ default: m })))
  componentDidCatch(e: unknown) { spelFel(e) }
  render() { const { Rutor } = this; return this.state.fel ? null : <Suspense><Rutor /></Suspense> }
}
