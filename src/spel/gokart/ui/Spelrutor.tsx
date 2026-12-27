/**
 * Alla rutor i Rallarrallyt. Läggs ovanpå duken i en ram som är `position: relative` eller `fixed`:
 *   {useSpel((s) => s.oppet) && <Spelrutor />}
 * Vad som visas styrs av skedet i lager.ts. Själva mätarna får sitt genom `visaMatare` därifrån.
 */
import '@fontsource-variable/familjen-grotesk/wght-italic.css'
import { useSpel } from '../lager'
import { Slinga } from './Affisch'
import { Matare } from './Matare'
import { Meny } from './Meny'
import { Paus } from './Paus'
import { Resultat } from './Resultat'
import { FORARE } from '../typer'
import './spel.css'

function Laddar() {
  const { andel, vad } = useSpel((s) => s.laddar), forare = useSpel((s) => s.val.forare), bana = useSpel((s) => s.val.bana)
  return (
    <section className="rr-ark rr-laddar" style={{ background: FORARE[forare].farg }}>
      <Slinga bana={bana} andel={andel} />
      <p role="progressbar" aria-label="Laddar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(andel * 100)}>{vad || 'Ställer fram konerna'}</p>
    </section>
  )
}

export function Spelrutor() {
  const skede = useSpel((s) => s.skede), arstid = useSpel((s) => s.arstid), nyar = useSpel((s) => s.nyar), enhet = useSpel((s) => s.enhet), borta = useSpel((s) => s.borta)
  // Har datorns grafik startat om säger sidan själv vad man gör
  if (borta) return null
  return (
    <div className="rr" data-skede={skede} data-arstid={arstid} data-nyar={nyar || undefined} data-enhet={enhet}>
      {(skede === 'kor' || skede === 'paus') && <Matare />}
      {skede === 'meny' && <Meny />}
      {skede === 'laddar' && <Laddar />}
      {skede === 'paus' && <Paus />}
      {skede === 'resultat' && <Resultat />}
    </div>
  )
}
