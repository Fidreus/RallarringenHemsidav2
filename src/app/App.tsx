import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import { adress, ARSTIDER, HOGTIDER, iVaxeln, mitti, visningen, type Val } from './adress'
import { useBakat } from './bakat'
import { Foljlista } from './Foljlista'
import { Gatukarta } from './Gatukarta'
import { Guide } from './Guide'
import { Kvalitet, slapp } from './Kvalitet'
import { satt, useLager, type Fas } from './lager'
import { Ark, Avdelning, Menyknapp, Spelen, useRaden } from './Meny'
import { Om } from './Om'
import { Ritning } from './Ritning'
import { SPEL, useOppet, vanta } from './spelen'
import { Spelram } from './Spelram'
import { foljHash, forsokIgen, forsokNyar, forsokSpelet, gaPaGatan, starta, stoppa, tillGatan, tolvslaget, valjHus, valjLage, valjVy, vaxlaLjud } from './styr'
import { vyerFor } from './titta/vyer'

type Nedrakning = ComponentType<{ spelar: boolean }>
/** Nedräkningen och ljudet hämtas först när nyår visas. Går de inte att hämta klarar sig sidan utan, och försöker igen efter en stund. */
function useNedrakning(pa: boolean) {
  const [del, satt] = useState<{ Del: Nedrakning } | null>(null)
  useEffect(() => {
    if (!pa || del) return
    let t = 0, kvar = true
    const hamta = () => void import('./nyar/Nyar').then((m) => { if (kvar) satt({ Del: m.default }) }, () => { if (kvar) t = window.setTimeout(hamta, 20000) })
    hamta()
    return () => { kvar = false; clearTimeout(t) }
  }, [pa, del])
  return pa ? del?.Del : undefined
}

const FEL: Partial<Record<Fas, { text: string; knapp?: string }>> = {
  saknas: { text: 'Den här webbläsaren kan inte visa bilden. Uppdatera den, eller prova Chrome, Edge, Firefox eller Safari.', knapp: 'Försök igen' },
  forlorad: { text: 'Datorns grafik stannade och bilden försvann. Det går oftast bra att starta den igen.', knapp: 'Visa bilden igen' },
  fel: { text: 'Bilden gick inte att visa. Kontrollera att du har internet och försök igen.', knapp: 'Försök igen' }
}

/** Med mycket stor text går raden inte ihop: då bryts den där det behövs, och rullar i stället för att bilden försvinner. */
function useRadmatt() {
  const rad = useRef<HTMLElement>(null)
  const matt = () => {
    const e = rad.current!, ram = e.parentElement!
    ram.removeAttribute('data-trang'); ram.removeAttribute('data-hograd')
    ram.toggleAttribute('data-trang', [e, ...e.children].some((d) => d.scrollWidth > d.clientWidth + 1))
    ram.toggleAttribute('data-hograd', e.scrollHeight > innerHeight * 0.7)
  }
  useLayoutEffect(matt) // raden kan ha fått andra knappar
  useEffect(() => {
    // Namnet följer textens storlek, också när raden själv är lika stor. Och reservtypsnittet är bredare än det riktiga
    const o = new ResizeObserver(matt)
    o.observe(rad.current!)
    o.observe(rad.current!.querySelector('h1')!)
    document.fonts.addEventListener('loadingdone', matt)
    return () => { o.disconnect(); document.fonts.removeEventListener('loadingdone', matt) }
  }, [])
  return rad
}

const MENYN = 'rallarringen-meny'
const gomdForut = () => { try { return localStorage.getItem(MENYN) === 'gomd' } catch { return false } }
/** Helskärmen, och om raden och menyn är gömda bakom en knapp. Annars minns webbläsaren valet, men helskärm börjar alltid med dem gömda, och det man väljer där gäller bara så länge den varar. */
function useSkarm() {
  const [hel, sattHel] = useState(false), [gomdHel, sattGomdHel] = useState(true), [gomdAnnars, sattGomdAnnars] = useState(gomdForut), gomd = hel ? gomdHel : gomdAnnars, forra = useRef(gomd)
  useEffect(() => {
    const andra = () => { sattHel(!!document.fullscreenElement); sattGomdHel(true) }
    document.addEventListener('fullscreenchange', andra)
    return () => document.removeEventListener('fullscreenchange', andra)
  }, [])
  useEffect(() => {
    if (gomd !== forra.current) satt({ besked: gomd ? 'Menyn är gömd. Knappen Meny tar fram den' : 'Menyn visas alltid' })
    forra.current = gomd
  }, [gomd])
  const gom = (v: boolean) => {
    if (hel) return sattGomdHel(v)
    sattGomdAnnars(v)
    try { localStorage.setItem(MENYN, v ? 'gomd' : 'framme') } catch { /* spärrad lagring */ }
  }
  const vaxla = () => void (hel ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
  return { hel, gomd, gom, vaxla }
}

/** Knappen Spel blinkar till som ett par strålkastare då och då, tills man har öppnat ett spel en gång. */
function useBlink(pa: boolean) {
  const [blinkar, satt] = useState(false)
  useEffect(() => {
    if (!pa) return satt(false)
    let t = window.setTimeout(function blinka() {
      satt(!document.hidden)
      t = window.setTimeout(() => { satt(false); t = window.setTimeout(blinka, 13000) }, 1600)
    }, 5000)
    return () => clearTimeout(t)
  }, [pa])
  return blinkar
}

export function App() {
  const bild = useRef<HTMLDivElement>(null)
  const { fas, andel, vad, lage, nyar, vinter, vy, hus, liv, folj, laget, byter, bygger, besked, spelfel, nyarsfel, repris, ljud } = useLager()
  const { id: spel, skede } = useOppet(), spelar = !!spel
  const [om, sattOm] = useState(false), [ruta, sattRuta] = useState<'karta' | 'lista' | 'meny' | 'spel' | null>(null) // bara en åt gången
  const skarm = useSkarm(), rad = useRadmatt(), harKort = useRef(false), menyknapp = useRef<HTMLButtonElement>(null), spelknapp = useRef<HTMLButtonElement>(null), tangent = useRef(false)
  if (spelar) harKort.current = true
  const Nyar = useNedrakning(nyar && fas === 'klar' && adress.ui)
  const blinkar = useBlink(fas === 'klar' && !harKort.current && !ruta)

  useEffect(() => {
    starta(bild.current!).catch((e) => {
      const f = (window as never as { __foto?: { klar: boolean; fel?: string } }).__foto
      if (f) { f.fel = String(e?.stack ?? e); f.klar = true }
    })
    addEventListener('hashchange', foljHash)
    return () => { removeEventListener('hashchange', foljHash); stoppa() }
  }, [])
  useEffect(() => {
    const rot = document.documentElement
    rot.dataset.lage = lage
    rot.toggleAttribute('data-nyar', nyar)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', nyar ? '#080d18' : lage === 'jul' ? '#101a2a' : '#d2ccc0')
  }, [lage, nyar])

  const iRaden = useRaden(nyar), telefon = !iRaden.arstiden
  // Det som pågår går alltid att avbryta i raden, och där det är trångt står det i stället för Spel
  const gar = laget === 'gar', iStallet = nyar && repris && !iRaden.festen ? 'tolv' : gar && !iRaden.gatan ? 'ga' : null
  const vaxla = (r: typeof ruta) => sattRuta(ruta === r ? null : r), stangMenyn = () => sattRuta((r) => (r === 'karta' || r === 'lista' ? r : null))
  // Gömd: raden kommer fram med menyn eller Spel, och försvinner med dem
  const gomd = skarm.gomd && (ruta === 'meny' || ruta === 'spel' ? 'oppen' : 'stangd')

  useEffect(() => { if (spelar) sattRuta(null) }, [spelar])
  // Esc ur helskärm når aldrig fram som tangent, men den som trycker på Esc vill ha menyn stängd
  useEffect(stangMenyn, [skarm.hel])
  // Den som stod på en knapp i raden när den göms hamnar på knappen som är kvar
  useLayoutEffect(() => { if (gomd === 'stangd' && rad.current!.contains(document.activeElement)) menyknapp.current?.focus() }, [gomd])
  useEffect(() => { if (iStallet) sattRuta((r) => (r === 'spel' ? null : r)) }, [iStallet])
  // Spelet börjar inte förrän årstiden är på plats och bilden klar: annars avbryts det när nyår är hämtat, eller står stilla medan världen byggs om
  useEffect(() => { vanta(byter || bygger) }, [spel, byter, bygger])
  // Tillbaka från ett spel. Knappen man tryckte på där finns inte längre, så fokus går till knappen Spel, eller till menyknappen om raden är gömd
  useEffect(() => {
    if (spelar || !harKort.current) return
    tillGatan()
    const knapp = (skarm.gomd ? null : spelknapp.current) ?? menyknapp.current
    if (!knapp || document.activeElement !== document.body) return
    knapp.focus({ preventScroll: true })
    slapp(knapp)
  }, [spelar])
  useEffect(() => { if (!liv.length) sattRuta((r) => (r === 'lista' ? null : r)) }, [liv])
  // I pausen räknas inget nytt steg: den kan ha börjat med bakåtknappen
  useBakat(!spel ? +om + +!!ruta : skede === 'paus' ? null : skede === 'meny' ? 1 : 2, (till) => {
    if (om) sattOm(false)
    else if (!spel) sattRuta(null)
    else if (skede === 'kor') SPEL[spel].lager.paus()
    else if (till) SPEL[spel].lager.tillMenyn()
    else SPEL[spel].lager.avsluta()
  })

  const fel = FEL[fas]
  // Utan djur och grannar finns inget liv att visa
  const vyer = vyerFor(lage).filter((v) => v.id !== 'livet' || liv.length), procent = Math.round(andel * 100), redo = fas === 'klar'
  // Knapparna finns bara på ett ställe åt gången, i raden eller i menyn
  const visas = visningen({ lage, nyar, vinter }), vaxeln = (klass: 'vaxel' | 'hogtider', namn: string, val: readonly Val[]) => (
    <fieldset className={klass} role="radiogroup" aria-label={namn}>
      {val.map(({ id, namn }) => (
        <label key={id}>
          {/* Samma högtid kan stå både i raden och i menyn: har knapparna samma name där släcker de varandra */}
          <input type="radio" name={klass} value={id} checked={visas === id} onChange={() => void valjLage(id)}
            onClick={({ currentTarget: e }) => { if (!e.matches(':focus-visible')) stangMenyn(); slapp(e) }} />
          <span>{namn}</span>
        </label>
      ))}
    </fieldset>
  )
  const vyerna = (
    <nav className="vyer" aria-label="Vyer">
      {vyer.map((v) => (
        <button key={v.id} type="button" aria-pressed={vy === v.id} disabled={!redo} onClick={() => { sattRuta(ruta === 'karta' ? ruta : null); valjVy(v.id) }}>{v.namn}</button>
      ))}
      {!!liv.length && <button type="button" data-pa={!!folj || undefined} aria-expanded={ruta === 'lista'} disabled={!redo} onClick={() => vaxla('lista')}>{folj && !iRaden.vyerna ? `Följer ${mitti(liv.find((f) => f.id === folj)?.namn)}` : 'Följ någon'}</button>}
    </nav>
  )
  const ga = <button type="button" className="knapp" disabled={!redo} data-pa={gar || undefined} onClick={(e) => { sattRuta(null); gaPaGatan(); slapp(e.currentTarget) }}>{gar ? 'Sluta gå' : 'Gå på gatan'}</button>
  const hitta = <button type="button" className="knapp" disabled={!redo} aria-expanded={ruta === 'karta'} onClick={() => vaxla('karta')}>{hus ? `Hus nr ${hus}` : 'Hitta ditt hus'}</button>
  const tolv = <button type="button" className="knapp tolv" disabled={!redo || byter || bygger} data-pa={repris || undefined} aria-label={repris ? 'Avbryt tolvslaget' : 'Tolvslaget'} onClick={(e) => { sattRuta(null); void tolvslaget(); slapp(e.currentTarget) }}>{repris ? 'Avbryt' : 'Tolvslaget'}</button>
  const ljudet = (
    <button type="button" className="knapp ljud" disabled={!redo} data-pa={ljud || undefined} aria-pressed={ljud} aria-label="Ljud från fyrverkerierna" onClick={(e) => { vaxlaLjud(); slapp(e.currentTarget) }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 9.500v5h3.700l5.300 4.200V5.300L7.200 9.500z" /><path d={ljud ? 'M15.700 9.200a4.300 4.300 0 0 1 0 5.600M18.300 6.600a8 8 0 0 1 0 10.800' : 'M16 9.500l5 5M21 9.500l-5 5'} /></svg>
      <span>Ljud</span>
    </button>
  )
  const mer = (
    <div className="verktyg">
      <Kvalitet />
      <button type="button" onClick={() => { stangMenyn(); skarm.gom(!skarm.gomd) }}>{skarm.gomd ? <>Visa menyn <br />alltid</> : 'Göm menyn'}</button>
      {document.fullscreenEnabled && <button type="button" onClick={() => { stangMenyn(); skarm.vaxla() }}>{skarm.hel ? <>Avsluta <br />helskärm</> : 'Helskärm'}</button>}
      <button type="button" onClick={() => { stangMenyn(); sattOm(true) }}>Om sidan</button>
    </div>
  )
  return (
    <div className="ram" data-ui={adress.ui ? undefined : 'nej'} data-foto={adress.foto || undefined} data-gomd={gomd || undefined} data-spel={spelar ? (skede === 'meny' ? 'meny' : 'kor') : undefined}>
      <main className="bild">
        <div ref={bild} className="duk" role="application" tabIndex={fas === 'klar' ? 0 : -1} aria-label={spel ? SPEL[spel].duk(lage) : `${hus ? `Rallarringen ${hus}` : 'Rallarringen'} ${nyar ? 'på nyår' : vinter ? 'på vintern' : lage === 'jul' ? 'i juletid' : 'på sommaren'}. ${gar ? 'Pil upp och ner går, pil åt sidan vrider. Escape tar dig upp över gatan igen.' : 'Piltangenterna tar dig ner på gatan. Zooma med plus och minus.'}`} />
        {Nyar && <Nyar spelar={spelar} />}
        {spel && fas === 'klar' && <Spelram key={spel} id={spel} />}
        {spelfel && !spelar && fas === 'klar' && (
          <div className="fel spelfel" role="alert">
            <p>Spelet gick inte att visa. Kontrollera att du har internet och försök igen.</p>
            <div><button type="button" className="knapp" onClick={forsokSpelet}>Försök igen</button><button type="button" className="knapp" onClick={() => satt({ spelfel: false })}>Stäng</button></div>
          </div>
        )}
        {nyarsfel && !nyar && !spelfel && !spelar && fas === 'klar' && adress.ui && (
          <div className="fel spelfel" role="alert">
            <p>Nyår gick inte att hämta. Kontrollera att du har internet och försök igen.</p>
            <div><button type="button" className="knapp" onClick={forsokNyar}>Försök igen</button><button type="button" className="knapp" onClick={() => satt({ nyarsfel: false })}>Stäng</button></div>
          </div>
        )}
        {ruta === 'karta' && fas === 'klar' && <Gatukarta valt={hus} valj={(nr) => { valjHus(nr); if (telefon) sattRuta(null) }} stang={() => sattRuta(null)} />}
        {!spelar && fas === 'klar' && adress.ui && <Guide gomd={ruta === 'karta' || (!!ruta && (!iRaden.gatan || gar)) || gomd === 'oppen'} />}
        {ruta === 'lista' && !spelar && fas === 'klar' && <Foljlista stang={() => sattRuta(null)} />}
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

      <header ref={rad} className="rad">
        <h1>Rallarringen</h1>
        {(!telefon || spelar) && vaxeln('vaxel', 'Årstid', iVaxeln(visas))}
        {!spelar && <>
          {iRaden.vyerna && vyerna}
          {nyar && (iRaden.festen || iStallet === 'tolv') && <div className="festen">{tolv}{iRaden.festen && ljudet}</div>}
          {(iRaden.gatan || iStallet === 'ga') && <div className="gor">{ga}{iRaden.gatan && hitta}</div>}
          {!iStallet && <button ref={spelknapp} type="button" className="knapp kor spelaknapp" data-blinkar={blinkar || undefined} disabled={!redo} aria-expanded={ruta === 'spel'} aria-controls="spelval" onClick={(e) => { tangent.current = !e.detail; vaxla('spel') }}>Spel</button>}
          <Menyknapp oppen={ruta === 'meny'} knapp={menyknapp} vaxla={(e) => { tangent.current = !e.detail; vaxla('meny') }} />
        </>}
      </header>
      {!spelar && <>
        <Ark id="spelval" namn="Spel" oppen={ruta === 'spel'} knapp={gomd ? menyknapp : spelknapp} tangent={tangent} stang={() => sattRuta(null)}><Spelen kort lage={lage} redo={redo} /></Ark>
        <Ark id="meny" namn="Meny" oppen={ruta === 'meny'} knapp={menyknapp} tangent={tangent} stang={() => sattRuta(null)}>
          <Avdelning del="spel" namn="Spel"><div className="gor"><Spelen lage={lage} redo={redo} /></div></Avdelning>
          {telefon && <Avdelning del="arstid" namn="Årstid">{vaxeln('vaxel', 'Årstid', ARSTIDER)}</Avdelning>}
          <Avdelning del="hogtider" namn="Högtider">{vaxeln('hogtider', 'Högtider', HOGTIDER)}</Avdelning>
          {!iRaden.gatan && <Avdelning del="gatan" namn="På gatan"><div className="gor">{iStallet !== 'ga' && ga}{hitta}</div></Avdelning>}
          {!iRaden.vyerna && <Avdelning del="titta" namn="Titta">{vyerna}</Avdelning>}
          {nyar && !iRaden.festen && <Avdelning del="nyar" namn="Nyår"><div className="festen">{iStallet !== 'tolv' && tolv}{ljudet}</div></Avdelning>}
          <Avdelning del="mer" namn="Mer">{mer}</Avdelning>
        </Ark>
      </>}
      {om && <Om stang={() => sattOm(false)} iMenyn={{ vyerna: !iRaden.vyerna, tolv: !iRaden.festen }} />}
    </div>
  )
}
