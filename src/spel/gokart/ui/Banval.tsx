/** Banvalet: en vågrät rad med varje banas form, namn och längd. Får banorna inte plats rullar raden i sidled. */
import { useEffect, useRef } from 'react'
import { BANID, BANOR } from '../banor/lista'
import { andraVal, lasSpel, useSpel } from '../lager'
import type { BanId } from '../typer'
import { BANFORM } from './banform'

/** Banan sedd uppifrån, liten. */
function Bankarta({ bana }: { bana: BanId }) {
  const f = BANFORM[bana], luft = 0.03 * Math.max(f.b, f.h)
  return <svg className="rr-bankarta" viewBox={[f.x0 - luft, f.z0 - luft, f.b + 2 * luft, f.h + 2 * luft].map(Math.round).join(' ')} aria-hidden="true"><path d={f.vag} /></svg>
}

/** Byter bana. Har den inte det valda läget blir det banans första. */
const valj = (bana: BanId) => andraVal({ bana, ...(!BANOR[bana].lagen.includes(lasSpel().val.lage) && { lage: BANOR[bana].lagen[0] }) })

export function Banval() {
  const bana = useSpel((s) => s.val.bana), rad = useRef<HTMLFieldSetElement>(null)
  // Den valda ska synas också när den ligger långt ut i raden
  useEffect(() => void rad.current!.querySelector(':checked')?.parentElement!.scrollIntoView({ block: 'nearest', inline: 'nearest' }), [])
  return (
    <div className="rr-banblock">
      <fieldset ref={rad} className="rr-banrad">
        <legend>Bana</legend>
        {BANID.map((id) => (
          <label key={id}>
            <input type="radio" name="rr-bana" value={id} checked={bana === id} aria-label={`${BANOR[id].namn}, ${BANOR[id].langd}`} onChange={() => valj(id)} />
            <span><Bankarta bana={id} /><span className="rr-bannamn"><b>{BANOR[id].namn}</b><small>{BANOR[id].langd}</small></span></span>
          </label>
        ))}
      </fieldset>
    </div>
  )
}
