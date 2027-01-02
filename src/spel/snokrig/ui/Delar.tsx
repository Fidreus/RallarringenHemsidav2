/** Små delar som flera rutor använder. */
import type { ReactNode } from 'react'
import { krig, useKrig } from '../lager'
import type { Svarighet } from '../typer'

export const SVAR: Record<Svarighet, string> = { lugn: 'Lugn', lagom: 'Lagom', vild: 'Vild' }
export const ARSTID = { dag: 'sommar', jul: 'vinter' } as const
export const HEMLIG = 'Hemlig spelare'
export const LAGNAMN = ['Röda', 'Blå'] as const
export const stort = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Ett val av några få: klossar bredvid varandra, den valda i lagets röda. */
export function Klossar<T extends string>({ namn, etikett, val, nu, valj }: { namn: string; etikett: string; val: readonly (readonly [T, string])[]; nu: T; valj(v: T): void }) {
  return (
    <fieldset className="sk-klossar">
      <legend>{etikett}</legend>
      {val.map(([v, t]) => (
        <label key={v}>
          <input type="radio" name={`sk-${namn}`} value={v} checked={nu === v} onChange={() => valj(v)} />
          <span className="sk-kloss">{t}</span>
        </label>
      ))}
    </fieldset>
  )
}

export const Omkopplare = ({ pa, byt, last, children }: { pa: boolean; byt(pa: boolean): void; last?: boolean; children: ReactNode }) => (
  <label className="sk-kopplare">
    <input type="checkbox" role="switch" checked={pa} disabled={last} onChange={(e) => byt(e.target.checked)} />
    <span>{children}</span>
  </label>
)

export const Ljudknapp = () => <Omkopplare pa={useKrig((s) => s.val.ljud)} byt={krig.sattLjud}>Ljud</Omkopplare>

/** Rubriken som två tegel i lagens färger: Snöbolls + kriget. */
export function Titel({ spel, id }: { spel: string; id?: string }) {
  const forst = spel.replace(/kriget$/, '')
  return (
    <h1 id={id} className="sk-titel" aria-label={spel}>
      <span aria-hidden="true">{forst}</span>
      <span aria-hidden="true">kriget</span>
    </h1>
  )
}
