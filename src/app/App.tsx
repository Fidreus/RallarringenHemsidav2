import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useSpel } from '../spel/gokart/lager'
import type { Lage } from '../varld/typer'
import { adress, type Kvalitetsval } from './adress'
import { Gatukarta } from './Gatukarta'
import { Guide } from './Guide'
import { useLager, type Fas } from './lager'
import { Om } from './Om'
import { Ritning } from './Ritning'
import { forsokIgen, gaPaGatan, hamtaRutor, hamtaSpel, oppnaSpel, starta, stoppa, valjHus, valjKvalitet, valjLage, valjVy } from './styr'
import { vyerFor } from './titta/vyer'

const Spelrutor = lazy(() => hamtaRutor().then((m) => ({ default: m.Spelrutor })))
const smal = () => matchMedia('(max-width: 720px)').matches

const NIVAER: [Kvalitetsval, string][] = [['lag', 'Låg'], ['mellan', 'Mellan'], ['hog', 'Hög']]
const FEL: Partial<Record<Fas, { text: string; knapp?: string }>> = {
  saknas: { text: 'Den här webbläsaren kan inte visa bilden. Uppdatera den, eller prova Chrome, Edge, Firefox eller Safari.', knapp: 'Försök igen' },
  forlorad: { text: 'Datorns grafik stannade och bilden försvann. Det går oftast bra att starta den igen.', knapp: 'Visa bilden igen' },
  fel: { text: 'Bilden gick inte att visa. Kontrollera att du har internet och försök igen.', knapp: 'Försök igen' }
}

/** I helskärm göms raden tills användaren rör sig. */
function useHelskarm() {
  const [pa, sattPa] = useState(false), [framme, sattFramme] = useState(true)
  useEffect(() => {
    const andra = () => sattPa(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', andra)
    return () => document.removeEventListener('fullscreenchange', andra)
  }, [])
  useEffect(() => {
    if (!pa) return sattFramme(true)
    let t = 0
    const visa = () => { sattFramme(true); clearTimeout(t); t = window.setTimeout(() => sattFramme(false), 2600) }
    visa()
    const h = ['pointermove', 'pointerdown', 'keydown'] as const
    h.forEach((n) => window.addEventListener(n, visa))
    return () => { clearTimeout(t); h.forEach((n) => window.removeEventListener(n, visa)) }
  }, [pa])
  const vaxla = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
  return { pa, framme, vaxla }
}

/** Efter ett val med mus eller finger ska tangenterna styra kameran igen, inte reglaget. Den som valde med tangentbordet är kvar i det. */
const slapp = (e: HTMLElement) => { if (!e.matches(':focus-visible')) e.blur() }

export function App() {
  const bild = useRef<HTMLDivElement>(null)
  const { fas, andel, vad, lage, vy, hus, laget, kvalitet, niva, byter, bygger, besked } = useLager()
  const spelar = useSpel((s) => s.oppet), skede = useSpel((s) => s.skede)
  const [om, sattOm] = useState(false), [karta, sattKarta] = useState(false)
  const skarm = useHelskarm()

  useEffect(() => {
    starta(bild.current!).catch((e) => {
      const f = (window as never as { __foto?: { klar: boolean; fel?: string } }).__foto
      if (f) { f.fel = String(e?.stack ?? e); f.klar = true }
    })
    return stoppa
  }, [])
  useEffect(() => {
    document.documentElement.dataset.lage = lage
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', lage === 'jul' ? '#101a2a' : '#d2ccc0')
  }, [lage])

  useEffect(() => { if (spelar) sattKarta(false) }, [spelar])
  useEffect(() => { document.querySelector('.vyer [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [vy, spelar])

  const fel = FEL[fas]
  const vyer = vyerFor(lage), procent = Math.round(andel * 100)
  return (
    <div className="ram" data-ui={adress.ui ? undefined : 'nej'} data-foto={adress.foto || undefined} data-helskarm={skarm.pa || undefined} data-framme={skarm.framme || undefined} data-spel={spelar ? (skede === 'meny' ? 'meny' : 'kor') : undefined}>
      <main className="bild">
        <div ref={bild} className="duk" role="application" tabIndex={fas === 'klar' ? 0 : -1} aria-label={spelar ? 'Gokartspelet Rallarrallyt' : `${hus ? `Rallarringen ${hus}` : 'Rallarringen'} ${lage === 'jul' ? 'i juletid' : 'på dagen'}. ${laget === 'gar' ? 'Pil upp och ner går, pil åt sidan vrider. Escape tar dig upp över gatan igen.' : 'Piltangenterna tar dig ner på gatan. Zooma med plus och minus.'}`} />
        {spelar && fas === 'klar' && <Suspense><Spelrutor /></Suspense>}
        {karta && fas === 'klar' && <Gatukarta valt={hus} valj={(nr) => { valjHus(nr); if (smal()) sattKarta(false) }} stang={() => sattKarta(false)} />}
        {!spelar && fas === 'klar' && adress.ui && <Guide gomd={karta} />}
        <div className="vantan" data-klar={fas === 'klar' || undefined} aria-hidden={fas === 'klar'}>
          <div className="vantan-inne">
            <Ritning andel={fel ? 1 : 0.13 + 0.87 * andel} />
            {fel ? (
              <div className="fel" role="alert">
                <p>{fel.text}</p>
                {fel.knapp && <button type="button" className="knapp" onClick={forsokIgen}>{fel.knapp}</button>}
              </div>
            ) : (
              <p className="forlopp" role="progressbar" aria-label="Laddar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={procent} aria-valuetext={`${vad}, ${procent} procent`}>
                <span>{vad}</span><span>{procent} %</span>
              </p>
            )}
          </div>
        </div>
        {bygger && !spelar && fas === 'klar' && <p className="bygger" aria-hidden="true"><span>Anpassar bilden till din dator</span><span>{procent} %</span></p>}
        <div className="byter" data-pa={((byter || bygger) && !spelar && fas === 'klar') || undefined} />
        <p className="dold" role="status">{besked}</p>
      </main>

      <header className="rad">
        <h1>Rallarringen</h1>
        <fieldset className="vaxel" role="radiogroup" aria-label="Dag eller jul">
          {(['dag', 'jul'] as Lage[]).map((l) => (
            <label key={l}>
              <input type="radio" name="lage" value={l} checked={lage === l} onChange={(e) => { void valjLage(l); slapp(e.target) }} />
              <span>{l === 'dag' ? 'Dag' : 'Jul'}</span>
            </label>
          ))}
        </fieldset>
        {!spelar && <nav className="vyer" aria-label="Vyer">
          {vyer.map((v) => (
            <button key={v.id} type="button" aria-pressed={vy === v.id} disabled={fas !== 'klar'} onClick={() => valjVy(v.id)}>{v.namn}</button>
          ))}
        </nav>}
        {!spelar && <div className="gor">
          <button type="button" className="knapp" disabled={fas !== 'klar'} data-pa={laget === 'gar' || undefined} onClick={(e) => { sattKarta(false); gaPaGatan(); slapp(e.currentTarget) }}>{laget === 'gar' ? 'Sluta gå' : 'Gå på gatan'}</button>
          <button type="button" className="knapp" disabled={fas !== 'klar'} aria-expanded={karta} onClick={() => sattKarta(!karta)}>{hus ? `Hus nr ${hus}` : 'Hitta ditt hus'}</button>
          <button type="button" className="knapp kor" disabled={fas !== 'klar'} onPointerEnter={hamtaSpel} onFocus={hamtaSpel} onClick={oppnaSpel}>Kör gokart</button>
        </div>}
        {!spelar && <div className="verktyg">
          <label className="kvalitet">
            <span>Bildkvalitet</span>
            <select value={kvalitet} disabled={fas !== 'klar'} onChange={(e) => { void valjKvalitet(e.target.value as Kvalitetsval); slapp(e.target) }}>
              <option value="auto">Automatisk{niva && kvalitet === 'auto' ? ` (${NIVAER.find(([v]) => v === niva)![1].toLowerCase()})` : ''}</option>
              {NIVAER.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
          {document.fullscreenEnabled && <button type="button" onClick={skarm.vaxla}>{skarm.pa ? 'Avsluta helskärm' : 'Helskärm'}</button>}
          <button type="button" onClick={() => sattOm(true)}>Om sidan</button>
        </div>}
      </header>
      {om && <Om stang={() => sattOm(false)} />}
    </div>
  )
}
