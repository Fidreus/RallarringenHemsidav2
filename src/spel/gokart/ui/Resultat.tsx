import { useState } from 'react'
import { BANOR } from '../banor/lista'
import { spel, useSpel, type Resultat as Data } from '../lager'
import type { Listslag } from '../topplista'
import { FORARE } from '../typer'
import { Pall } from './Affisch'
import { Gomd, Portratt } from './Bilder'
import { useMenystyrning } from './fokus'
import { GOMDA, ORDNING, PLATSORD, SVAR, antal, skillnad, tidtext } from './text'
import { Topplista, Toppruta } from './Topplista'

function rubrik(r: Data) {
  if (r.lage === 'lopp') return r.tid === null ? 'Loppet är slut' : PLATSORD[r.plats]
  if (r.lage === 'tid') return tidtext(r.bastaVarv)
  return r.hittade === r.gomda ? 'Du hittade alla' : `${antal(r.hittade)} av ${antal(r.gomda).toLowerCase()}`
}

function omRekordet({ bastaVarv, forra, rekord }: Data) {
  if (bastaVarv === null) return 'Du hann inte ett helt varv den här gången.'
  if (forra === null) return 'Ditt första rekord. Nästa gång kör det bredvid dig som spökförare.'
  const d = bastaVarv - forra
  if (rekord) return `${skillnad(d)} sekunder mot ditt gamla rekord, ${tidtext(forra)}.`
  return Math.abs(d) < 0.005 ? `Precis lika fort som rekordet, ${tidtext(forra)}.` : `Rekordet ${tidtext(forra)} står kvar. Det skilde ${skillnad(d).slice(1)} sekunder.`
}

export function Resultat() {
  const r = useSpel((s) => s.resultat), [topp, sattTopp] = useState<Listslag | null>(null), [last, sattLast] = useState(false)
  if (topp && r) return <Topplista slag={topp} bana={r.bana} stang={() => { sattLast(true); sattTopp(null) }} />
  return r && <Blad r={r} vila={last ? 0 : VILA} topp={sattTopp} />
}

/** Så länge tar arket inte emot tryck (ms). Den som sladdar över mållinjen har tummen på mellanslag, och ska hinna se hur det gick. */
const VILA = 1200

function Blad({ r, vila, topp }: { r: Data; vila: number; topp(slag: Listslag): void }) {
  const ref = useMenystyrning<HTMLElement>(spel.tillMenyn, false, vila), [a, b, c] = r.rader, lopp = r.lage === 'lopp', { prova } = r
  const basta = r.varvtider.length ? Math.min(...r.varvtider) : null, forst = a?.tid ?? null
  // Vid ett enda varv är bästa varvet samma sak som tiden: då står den bara en gång
  const ett = BANOR[r.bana].regler(1).varv[r.lage === 'tid' ? 'tid' : 'lopp'] === 1
  const bastaTid = r.forra === null ? '' : r.rekord ? `Din förra bästa tid var ${tidtext(r.forra)}.` : `Din bästa tid är ${tidtext(r.forra)}.`
  return (
    <section ref={ref} className="rr-ark rr-resultat" aria-labelledby="rr-resultat">
      {lopp && c ? <Pall bana={r.bana} etta={a.forare} tva={b.forare} tre={c.forare} arstid={r.arstid} /> : <Pall bana={r.bana} etta={r.forare} arstid={r.arstid} />}
      <div className="rr-val">
        <div className="rr-rubrikrad">
          <h2 id="rr-resultat" className="rr-rubrik">{rubrik(r)}</h2>
          {r.stampel && <p className="rr-stampel">{r.stampel}</p>}
        </div>
        <Toppruta oppna={topp} />
        {lopp && (
          <table className="rr-tabell" data-ett={ett || undefined}>
            <caption>Så gick loppet på {BANOR[r.bana].ord.i}, {SVAR[r.svarighet].toLowerCase()} svårighet</caption>
            <thead><tr><th scope="col">Plats</th><th scope="col">Förare</th><th scope="col">Tid</th>{!ett && <th scope="col">Bästa varv</th>}</tr></thead>
            <tbody>
              {r.rader.map((x) => (
                <tr key={x.forare} data-jag={x.jag || undefined}>
                  <td>{ORDNING[x.plats]}</td>
                  <th scope="row"><span className="rr-namn"><span className="rr-mini" style={{ background: FORARE[x.forare].farg }}><Portratt id={x.forare} arstid={r.arstid} /></span>{FORARE[x.forare].namn}{x.jag && <span className="rr-dold"> (du)</span>}</span></th>
                  <td>{x.tid === null ? 'Ej i mål' : x.plats === 1 || forst === null ? tidtext(x.tid) : skillnad(x.tid - forst)}</td>
                  {!ett && <td>{tidtext(x.bastaVarv)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {r.lage === 'tid' && (
          <>
            <p className="rr-rad">{omRekordet(r)}</p>
            {!ett && <ol className="rr-varvlista">{r.varvtider.map((t, i) => <li key={i} data-bast={t === basta || undefined}><span>Varv {i + 1}</span><b>{tidtext(t)}</b></li>)}</ol>}
          </>
        )}
        {r.lage === 'fri' && (
          <>
            <p className="rr-rad">{r.hittade === r.gomda ? `Alla ${r.gomda} ${GOMDA[r.arstid]} på ${tidtext(r.tid)}.${!r.rekord && r.forra ? ` Rekordet är ${tidtext(r.forra)}.` : ''}` : `Resten av ${GOMDA[r.arstid] === 'bullar' ? 'bullarna' : 'pepparkakorna'} ligger kvar.`}</p>
            <p className="rr-bullrad" aria-hidden="true">{Array.from({ length: r.gomda }, (_, i) => <span key={i} data-ja={i < r.hittade || undefined}><Gomd arstid={r.arstid} /></span>)}</p>
          </>
        )}
        {lopp && r.varvtider.length > 0 && (ett ? bastaTid && <p className="rr-rad">{bastaTid}</p> : <p className="rr-rad">Dina varv: {r.varvtider.map(tidtext).join(', ')}.{bastaTid && ` ${bastaTid}`}</p>)}
      </div>
      <div className="rr-knapprad">
        <button type="button" className="rr-stor" data-forst onClick={spel.korIgen}>Kör igen</button>
        {prova && <button type="button" className="rr-prova" onClick={() => spel.prova(prova)}>{prova.text}</button>}
        <button type="button" className="rr-liten" onClick={spel.tillMenyn}>Byt bana eller förare</button>
        <button type="button" className="rr-liten" onClick={spel.avsluta}>Tillbaka till gatan</button>
      </div>
    </section>
  )
}
