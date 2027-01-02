/** Knapparna, med rätt namn för det man har i handen. Byts av sig själva när man tar i något annat. */
import type { Lage } from '../../../varld/typer'
import type { Enhet } from '../lager'
import { ORD } from '../ord'

type Rad = [vad: string, knappar: string[]]
const gorord = (arstid: Lage) => ORD[arstid].gorBoll.split(' ')[0]
/** Knappen man håller in för nya bollar, som den heter på det man styr med. */
export const gorknapp = (enhet: Enhet, arstid: Lage) => ({ tangentbord: 'E', handkontroll: 'X', pek: gorord(arstid) })[enhet]

/** Gå, sikta och kasta först, i den ordningen: mätarna visar dem en i taget i början av de första matcherna. */
export function rader(enhet: Enhet, arstid: Lage): Rad[] {
  const nya = arstid === 'jul' ? 'nya bollar' : 'nya ballonger', fyll = `${gorord(arstid)} ${nya}, håll in`
  if (enhet === 'pek') return [
    ['Vänster tumme går', []],
    ['Dra med höger tumme för att sikta', []],
    ['Håll in Kasta och släpp', []],
    [`Håll in ${gorord(arstid)} för ${nya}`, []],
    ['Ducka gömmer dig bakom muren', []]
  ]
  if (enhet === 'handkontroll') return [
    ['Gå', ['Vänster spak']],
    ['Sikta', ['Höger spak']],
    ['Kasta, håll och släpp', ['RT', 'RB']],
    [fyll, ['X']],
    ['Ducka', ['LT', 'B']]
  ]
  return [
    ['Gå', ['W', 'A', 'S', 'D']],
    ['Sikta', ['Musen', 'Pilarna']],
    ['Kasta, håll och släpp', ['Klick', 'Mellanslag']],
    [fyll, ['E']],
    ['Ducka', ['Skift']]
  ]
}

export const Knappar = ({ knappar }: { knappar: string[] }) => knappar.map((k) => <kbd key={k}>{k}</kbd>)

export function Hjalp({ enhet, arstid }: { enhet: Enhet; arstid: Lage }) {
  return (
    <dl className="sk-hjalp" data-enhet={enhet}>
      {rader(enhet, arstid).map(([vad, knappar]) => (
        <div key={vad}>
          <dt>{vad}</dt>
          {knappar.length > 0 && <dd><Knappar knappar={knappar} /></dd>}
        </div>
      ))}
    </dl>
  )
}
