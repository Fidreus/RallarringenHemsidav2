/** Små delar som flera rutor använder. */
import type { ReactNode } from 'react'
import { spel, useSpel } from '../lager'

/** Ett val av några få, som sidans egen växel mellan dag och jul. */
export function Segment<T extends string>({ namn, etikett, val, nu, valj }: { namn: string; etikett: string; val: readonly (readonly [T, string])[]; nu: T; valj(v: T): void }) {
  return (
    <fieldset className="rr-segment">
      <legend>{etikett}</legend>
      {val.map(([v, t]) => (
        <label key={v}>
          <input type="radio" name={`rr-${namn}`} value={v} checked={nu === v} onChange={() => valj(v)} />
          <span>{t}</span>
        </label>
      ))}
    </fieldset>
  )
}

export const Omkopplare = ({ pa, byt, children }: { pa: boolean; byt(pa: boolean): void; children: ReactNode }) => (
  <label className="rr-kopplare">
    <input type="checkbox" role="switch" checked={pa} onChange={(e) => byt(e.target.checked)} />
    <span>{children}</span>
  </label>
)

export const Ljudknapp = () => <Omkopplare pa={useSpel((s) => s.val.ljud)} byt={spel.sattLjud}>Ljud</Omkopplare>
