/** Valet av bildkvalitet. Det står i raden under bilden, och i Om sidan för den som har telefonen på tvären där raden är för smal. */
import type { Kvalitetsval } from './adress'
import { useLager } from './lager'
import { valjKvalitet } from './styr'

const NIVAER: [Kvalitetsval, string][] = [['lag', 'Låg'], ['mellan', 'Mellan'], ['hog', 'Hög']]
/** Efter ett val med mus eller finger ska tangenterna styra kameran igen, inte reglaget. Den som valde med tangentbordet är kvar i det. */
export const slapp = (e: HTMLElement) => { if (!e.matches(':focus-visible')) e.blur() }

export function Kvalitet() {
  const kvalitet = useLager((s) => s.kvalitet), niva = useLager((s) => s.niva), fas = useLager((s) => s.fas)
  return (
    <label className="kvalitet">
      <span>Bildkvalitet</span>
      <select value={kvalitet} disabled={fas !== 'klar'} onChange={(e) => { void valjKvalitet(e.target.value as Kvalitetsval); slapp(e.target) }}>
        <option value="auto">Automatisk{niva && kvalitet === 'auto' ? ` (${NIVAER.find(([v]) => v === niva)![1].toLowerCase()})` : ''}</option>
        {NIVAER.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  )
}
