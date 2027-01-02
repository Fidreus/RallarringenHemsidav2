/**
 * Alla rutor i snöbollskriget. Läggs ovanpå duken i en ram som är `position: relative` eller `fixed`:
 *   {useKrig((s) => s.oppet) && <Krigsrutor />}
 * Vad som visas styrs av skedet i lager.ts. Mätarna får sitt genom `visaMatare` därifrån.
 */
import '@fontsource-variable/familjen-grotesk/wght.css'
import { useKrig } from '../lager'
import { Bygge } from './Bilder'
import { Matare } from './Matare'
import { Meny } from './Meny'
import { Paus } from './Paus'
import { Resultat } from './Resultat'
import './krig.css'

function Laddar() {
  const { andel, vad } = useKrig((s) => s.laddar), sno = useKrig((s) => s.arstid === 'jul')
  return (
    <section className="sk-ark sk-laddar">
      <Bygge andel={andel} sno={sno} />
      <p role="progressbar" aria-label="Laddar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(andel * 100)}>{vad || (sno ? 'Bygger snöfort' : 'Staplar halmbalar')}</p>
    </section>
  )
}

export function Krigsrutor() {
  const skede = useKrig((s) => s.skede), arstid = useKrig((s) => s.arstid), nyar = useKrig((s) => s.nyar), enhet = useKrig((s) => s.enhet), borta = useKrig((s) => s.borta)
  // Har datorns grafik startat om säger sidan själv vad man gör
  if (borta) return null
  return (
    <div className="sk" data-skede={skede} data-arstid={arstid} data-nyar={nyar || undefined} data-enhet={enhet}>
      {(skede === 'kor' || skede === 'paus') && <Matare />}
      {skede === 'meny' && <Meny />}
      {skede === 'laddar' && <Laddar />}
      {skede === 'paus' && <Paus />}
      {skede === 'resultat' && <Resultat />}
    </div>
  )
}
