/** Startmenyn: den valda figuren bakom fortet, valen som klossar och topplistan bredvid. */
import { useEffect, useRef, useState } from 'react'
import { andraVal, FIGUR_ID, krig, SVARIGHETER, useKrig } from '../lager'
import { ORD } from '../ord'
import { FIGURER, FLAGGPOANG, MATCHTID, TRAFFPOANG } from '../typer'
import { Figur, Scen } from './Bilder'
import { Klossar, Ljudknapp, Omkopplare, SVAR, Titel } from './Delar'
import { useMenystyrning } from './fokus'
import { Hjalp } from './Hjalp'
import { Tavla, Topplista, useHamtning } from './Topplista'

const SVARVAL = SVARIGHETER.map((s) => [s, SVAR[s]] as const)
const OM_SVAR = { lugn: 'De andra tar det lugnt och missar ofta.', lagom: 'Jämn match för den som spelat förut.', vild: 'De andra siktar bra och duckar snabbt.' }

export function Meny() {
  const { val, arstid, nyar, fel, enhet, vantar } = useKrig()
  const [lista, sattLista] = useState(false), fran = useRef(false)
  useHamtning(arstid)
  if (lista) return <Topplista arstid={arstid} svarighet={val.svarighet} stang={() => { fran.current = true; sattLista(false) }} />
  return <Valark {...{ val, arstid, nyar, fel, enhet, vantar, fran }} visa={() => sattLista(true)} />
}

type Props = Pick<ReturnType<typeof useKrig.getState>, 'val' | 'arstid' | 'nyar' | 'fel' | 'enhet' | 'vantar'> & { fran: { current: boolean }; visa(): void }

function Valark({ val, arstid, nyar, fel, enhet, vantar, fran, visa }: Props) {
  const ref = useMenystyrning<HTMLFormElement>(krig.avsluta), ord = ORD[arstid], f = FIGURER[val.figur], pek = enhet === 'pek'
  // Den som stänger topplistan är kvar på knappen som öppnade den
  useEffect(() => { if (fran.current) ref.current?.querySelector<HTMLElement>('[data-topp]')?.focus({ preventScroll: true }); fran.current = false }, [fran, ref])
  return <>
    <form ref={ref} className="sk-ark sk-meny" aria-label={ord.spel} onSubmit={(e) => { e.preventDefault(); krig.starta() }}>
      <div className="sk-topp">
        <div className="sk-scen"><Scen figur={val.figur} arstid={arstid} nyar={nyar} /></div>
        <Titel spel={ord.spel} />
      </div>
      <div className="sk-val">
        <p className="sk-ingress">Röda mot blå i {MATCHTID / 60} minuter. En träff ger {TRAFFPOANG} poäng, deras flagga hem ger {FLAGGPOANG}.</p>
        <div>
          <fieldset className="sk-figurer">
            <legend>Din figur</legend>
            {FIGUR_ID.map((id) => (
              <label key={id}>
                <input type="radio" name="sk-figur" value={id} checked={val.figur === id} aria-label={`${FIGURER[id].namn}. ${FIGURER[id].text}.`} onChange={() => andraVal({ figur: id })} />
                <span className="sk-kloss"><Figur id={id} sno={arstid === 'jul'} /><b>{FIGURER[id].namn}</b></span>
              </label>
            ))}
          </fieldset>
          <p className="sk-rad" aria-hidden="true">{f.text}</p>
        </div>
        <div>
          <Klossar namn="svar" etikett="Svårighet" val={SVARVAL} nu={val.svarighet} valj={(svarighet) => andraVal({ svarighet })} />
          <p className="sk-rad sk-om-svar" aria-live="polite">{OM_SVAR[val.svarighet]}</p>
        </div>
        <div className="sk-kopplingar">
          {/* Med tummarna går det inte att sikta utan stöd */}
          <Omkopplare pa={val.siktstod || pek} last={pek} byt={(siktstod) => andraVal({ siktstod })}><b>Siktstöd{pek && <span className="sk-langt">, alltid på</span>}</b></Omkopplare>
          <Ljudknapp />
        </div>
        <Hjalp enhet={enhet} arstid={arstid} />
      </div>
      <div className="sk-knapprad">
        {fel && <p className="sk-fel" role="alert">{fel}</p>}
        <button type="submit" className="sk-stor" data-forst aria-disabled={vantar || undefined}>{vantar ? 'Strax klart' : 'Starta'}</button>
        <button type="button" className="sk-lank sk-listknapp" data-topp onClick={visa}>Topplista</button>
        <button type="button" className="sk-lank" onClick={krig.avsluta}>Tillbaka till gatan</button>
      </div>
    </form>
    <Tavla arstid={arstid} svarighet={val.svarighet} />
  </>
}
