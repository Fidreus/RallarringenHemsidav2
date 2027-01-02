/** Så spelar du: högst fyra rader, med rätt knappar för det man har i handen. Byts av sig själv när man tar i något annat. */
import type { Lage } from '../../../varld/typer'
import type { Enhet } from '../lager'
import { ORD } from '../ord'

export function rader(enhet: Enhet, arstid: Lage): [vad: string, knappar: string[]][] {
  const o = ORD[arstid], gor = arstid === 'jul' ? 'krama bollar' : 'fylla ballonger'
  if (enhet === 'pek') return [
    ['Vänster tumme går', []],
    ['Dra med höger tumme för att sikta', []],
    ['Håll in Kasta och släpp', []],
    [`Små knappar för att ducka och ${gor}`, []]
  ]
  if (enhet === 'handkontroll') return [
    ['Gå', ['Vänster spak']],
    ['Sikta', ['Höger spak']],
    ['Kasta, håll och släpp', ['RT', 'RB']],
    [`Ducka och ${gor}`, ['LT', 'X']]
  ]
  return [
    ['Gå', ['W', 'A', 'S', 'D']],
    ['Sikta', ['Musen', 'Pilarna']],
    ['Kasta, håll och släpp', ['Klick', 'Mellanslag']],
    [`Ducka och ${o.gorBoll.split(' ')[0].toLowerCase()} ${o.bollar}`.replace('vattenballonger', 'ballonger'), ['Skift', 'E']]
  ]
}

export function Hjalp({ enhet, arstid }: { enhet: Enhet; arstid: Lage }) {
  return (
    <dl className="sk-hjalp" data-enhet={enhet}>
      {rader(enhet, arstid).map(([vad, knappar]) => (
        <div key={vad}>
          <dt>{vad}</dt>
          {knappar.length > 0 && <dd>{knappar.map((k) => <kbd key={k}>{k}</kbd>)}</dd>}
        </div>
      ))}
    </dl>
  )
}
