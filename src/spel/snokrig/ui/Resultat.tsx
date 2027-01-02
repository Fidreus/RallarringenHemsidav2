/** Resultatet: vem som vann, ställningen, det egna i siffror, namnet till topplistan och alla åtta. */
import { useState } from 'react'
import { krig, useKrig, type Resultat as Data } from '../lager'
import { ORD } from '../ord'
import { FIGURER } from '../typer'
import { Figur } from './Bilder'
import { LAGNAMN, SVAR } from './Delar'
import { useMenystyrning } from './fokus'
import { Topplista, Toppruta } from './Topplista'

/** Så länge tar arket inte emot tryck (ms): den som just spelat har fingrarna på knapparna, och ska hinna se hur det gick. */
const VILA = 1200

const rubrik = ({ vinnare }: Data) => (vinnare === null ? 'Oavgjort' : `${LAGNAMN[vinnare]} vann`)
const omRekordet = ({ forra, rekord, jag }: Data) => (forra === null ? '' : rekord ? `Ditt förra bästa var ${forra} poäng.` : jag.poang === forra ? `Lika med ditt bästa, ${forra} poäng.` : `Ditt bästa är ${forra} poäng.`)

export function Resultat() {
  const r = useKrig((s) => s.resultat), [topp, sattTopp] = useState(false), [last, sattLast] = useState(false)
  if (topp && r) return <Topplista arstid={r.arstid} svarighet={r.svarighet} stang={() => { sattLast(true); sattTopp(false) }} />
  return r && <Blad r={r} vila={last ? 0 : VILA} topp={() => sattTopp(true)} />
}

function Blad({ r, vila, topp }: { r: Data; vila: number; topp(): void }) {
  const ref = useMenystyrning<HTMLElement>(krig.tillMenyn, false, vila), o = ORD[r.arstid], j = r.jag, sno = r.arstid === 'jul', { prova } = r
  const vann = r.vinnare === null ? 'lika' : r.vinnare ? 'bla' : 'rod', bast = omRekordet(r)
  return (
    <section ref={ref} className="sk-ark sk-sida sk-resultat" aria-labelledby="sk-resultat">
      <header data-vann={vann}>
        <p className="sk-efter">{o.spel}, {SVAR[r.svarighet].toLowerCase()}</p>
        <h2 id="sk-resultat">{rubrik(r)}</h2>
        <p className="sk-stallning">
          <span data-lag="0"><i>Röda</i> <b>{r.poang[0]}</b></span>
          <span className="sk-dold"> mot </span>
          <span data-lag="1"><b>{r.poang[1]}</b> <i>Blå</i></span>
        </p>
        {r.stampel && <p className="sk-stampel">{r.stampel}</p>}
      </header>
      <div className="sk-val">
        <div>
          <dl className="sk-egetsiffror">
            <div><dt>Poäng</dt><dd>{j.poang}</dd></div>
            <div><dt>Träffar</dt><dd>{j.traffar}<small> av {j.kast}<span className="sk-dold"> kast</span></small></dd></div>
            <div><dt>Flaggor</dt><dd>{j.flaggor}</dd></div>
            <div><dt>Lagat</dt><dd>{j.lagat}</dd></div>
          </dl>
          {bast && <p className="sk-rad">{bast}</p>}
        </div>
        <Toppruta oppna={topp} />
        <table className="sk-tabell">
          <caption>Alla åtta, flest poäng först</caption>
          <thead><tr><th scope="col">Spelare</th><th scope="col">Träffar</th><th scope="col">Flaggor</th><th scope="col">Poäng</th></tr></thead>
          <tbody>
            {r.rader.map((x) => (
              <tr key={x.id} data-jag={x.jag || undefined} data-lag={x.lag}>
                <th scope="row"><span className="sk-vem"><span className="sk-mini"><Figur id={x.figur} lag={x.lag} sno={sno} /></span><span>{x.jag ? 'Du' : FIGURER[x.figur].namn}</span><span className="sk-dold">, {LAGNAMN[x.lag].toLowerCase()} laget</span></span></th>
                <td>{x.traffar}</td>
                <td>{x.flaggor}</td>
                <td>{x.poang}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sk-knapprad">
        <button type="button" className="sk-stor" data-forst onClick={krig.korIgen}>Kör igen</button>
        {prova && <button type="button" className="sk-kloss sk-prova" onClick={() => krig.prova(prova)}>{prova.text}</button>}
        <button type="button" className="sk-lank" onClick={krig.tillMenyn}>Till menyn</button>
        <button type="button" className="sk-lank" onClick={krig.avsluta}>Tillbaka<span className="sk-langt"> till gatan</span></button>
      </div>
    </section>
  )
}
