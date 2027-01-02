import { useEffect, useRef, useState, type ComponentType } from 'react'
import { adress, mitti, visningen, type SpelId, type Visning } from './adress'
import { useBakat } from './bakat'
import { Foljlista } from './Foljlista'
import { Gatukarta } from './Gatukarta'
import { Guide } from './Guide'
import { Kvalitet, slapp } from './Kvalitet'
import { satt, useLager, type Fas } from './lager'
import { Om } from './Om'
import { Ritning } from './Ritning'
import { SPEL, useOppet, vanta } from './spelen'
import { Spelram } from './Spelram'
import { foljHash, forsokIgen, forsokNyar, forsokSpelet, gaPaGatan, hamtaSpel, oppnaSpel, starta, stoppa, tillGatan, tolvslaget, valjHus, valjLage, valjVy, vaxlaLjud } from './styr'
import { vyerFor } from './titta/vyer'

/** Telefon, på höjden eller tvären: kartan och listorna täcker hela bilden. */
const smal = () => matchMedia('(max-width: 720px), (max-height: 480px)').matches

const NAMN: Record<Visning, string> = { dag: 'Sommar', vinter: 'Vinter', jul: 'Jul', nyar: 'Nyår' }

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

/** I helskärm göms raden tills användaren rör sig. */
function useHelskarm() {
  const [pa, sattPa] = useState(false), [framme, sattFramme] = useState(true), rad = useRef<HTMLElement>(null)
  // Raden ligger då över bilden. Guiden, pilarna och listan håller sig ovanför den, hur många rader den än har (--radhojd i stil.css)
  useEffect(() => {
    const e = rad.current!, ram = e.parentElement!, matt = () => {
      // Med mycket stor text går det inte ihop: då bryts allt där det behövs, och raden rullar i stället för att bilden försvinner
      ram.removeAttribute('data-trang'); ram.removeAttribute('data-hograd')
      ram.toggleAttribute('data-trang', [e, ...e.children].some((d) => (getComputedStyle(d).overflowX === 'visible' ? d.scrollWidth > d.clientWidth + 1 : d.clientWidth < 40 && d.matches('.vyer'))))
      ram.toggleAttribute('data-hograd', e.scrollHeight > innerHeight * 0.7)
      ram.style.setProperty('--radhojd', `${e.offsetHeight}px`)
    }
    // Växeln följer textens storlek, också när raden själv är lika stor. Och reservtypsnittet är bredare än det riktiga
    const o = new ResizeObserver(matt)
    o.observe(e)
    o.observe(e.querySelector('.vaxel')!)
    document.fonts.addEventListener('loadingdone', matt)
    return () => { o.disconnect(); document.fonts.removeEventListener('loadingdone', matt) }
  }, [])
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
  return { pa, framme, vaxla, rad }
}

/** Spelens knappar turas om att blinka till som ett par strålkastare då och då, tills man har öppnat ett spel en gång. */
function useBlink(pa: boolean) {
  const [blinkar, satt] = useState<SpelId | null>(null)
  useEffect(() => {
    if (!pa) return satt(null)
    let nr = 0, t = window.setTimeout(function blinka() {
      satt(document.hidden ? null : nr++ % 2 ? 'snokrig' : 'gokart')
      t = window.setTimeout(() => { satt(null); t = window.setTimeout(blinka, 13000) }, 1600)
    }, 5000)
    return () => clearTimeout(t)
  }, [pa])
  return blinkar
}

export function App() {
  const bild = useRef<HTMLDivElement>(null)
  const { fas, andel, vad, lage, nyar, vinter, vy, hus, liv, folj, laget, byter, bygger, besked, spelfel, nyarsfel, repris, ljud } = useLager()
  const { id: spel, skede } = useOppet(), spelar = !!spel
  const [om, sattOm] = useState(false), [karta, sattKarta] = useState(false), [lista, sattLista] = useState(false)
  const skarm = useHelskarm(), harKort = useRef(false)
  if (spelar) harKort.current = true
  const Nyar = useNedrakning(nyar && fas === 'klar' && adress.ui)
  const blinkar = useBlink(fas === 'klar' && !harKort.current)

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

  useEffect(() => { if (spelar) { sattKarta(false); sattLista(false) } }, [spelar])
  // Spelet börjar inte förrän årstiden är på plats och bilden klar: annars avbryts det när nyår är hämtat, eller står stilla medan världen byggs om
  useEffect(() => { vanta(byter || bygger) }, [spel, byter, bygger])
  // Tillbaka från ett spel. Knappen man tryckte på där finns inte längre, så fokus går till den som öppnade spelet
  const spelade = useRef<SpelId | null>(null)
  useEffect(() => {
    const id = spelade.current
    spelade.current = spel
    if (spel || !id) return
    tillGatan()
    const knapp = document.querySelector<HTMLElement>(`.gor [data-id=${id}]`)
    if (!knapp || document.activeElement !== document.body) return
    knapp.focus({ preventScroll: true })
    slapp(knapp)
  }, [spel])
  useEffect(() => { if (!liv.length) sattLista(false) }, [liv])
  // I pausen räknas inget nytt steg: den kan ha börjat med bakåtknappen
  useBakat(!spel ? +om + +(karta || lista) : skede === 'paus' ? null : skede === 'meny' ? 1 : 2, (till) => {
    if (om) sattOm(false)
    else if (!spel) { sattKarta(false); sattLista(false) }
    else if (skede === 'kor') SPEL[spel].lager.paus()
    else if (till) SPEL[spel].lager.tillMenyn()
    else SPEL[spel].lager.avsluta()
  })
  useEffect(() => { document.querySelector('.vyer [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [vy, folj, spelar])

  const fel = FEL[fas]
  // Utan djur och grannar finns inget liv att visa
  const vyer = vyerFor(lage).filter((v) => v.id !== 'livet' || liv.length), procent = Math.round(andel * 100)
  return (
    <div className="ram" data-ui={adress.ui ? undefined : 'nej'} data-foto={adress.foto || undefined} data-helskarm={skarm.pa || undefined} data-framme={skarm.framme || undefined} data-spel={spelar ? (skede === 'meny' ? 'meny' : 'kor') : undefined}>
      <main className="bild">
        <div ref={bild} className="duk" role="application" tabIndex={fas === 'klar' ? 0 : -1} aria-label={spel ? SPEL[spel].duk(lage) : `${hus ? `Rallarringen ${hus}` : 'Rallarringen'} ${nyar ? 'på nyår' : vinter ? 'på vintern' : lage === 'jul' ? 'i juletid' : 'på sommaren'}. ${laget === 'gar' ? 'Pil upp och ner går, pil åt sidan vrider. Escape tar dig upp över gatan igen.' : 'Piltangenterna tar dig ner på gatan. Zooma med plus och minus.'}`} />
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
        {karta && fas === 'klar' && <Gatukarta valt={hus} valj={(nr) => { valjHus(nr); if (smal()) sattKarta(false) }} stang={() => sattKarta(false)} />}
        {!spelar && fas === 'klar' && adress.ui && <Guide gomd={karta || (lista && smal())} />}
        {lista && !spelar && fas === 'klar' && <Foljlista stang={() => sattLista(false)} />}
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

      <header ref={skarm.rad} className="rad">
        <h1>Rallarringen</h1>
        <fieldset className="vaxel" role="radiogroup" aria-label="Årstid">
          {(['dag', 'vinter', 'jul', ...(adress.nyarIgang || nyar ? ['nyar'] : [])] as Visning[]).map((l) => (
            <label key={l}>
              <input type="radio" name="lage" value={l} checked={visningen({ lage, nyar, vinter }) === l} onClick={(e) => slapp(e.currentTarget)} onChange={(e) => { void valjLage(l); slapp(e.target) }} />
              <span>{NAMN[l]}</span>
            </label>
          ))}
        </fieldset>
        {!spelar && <nav className="vyer" aria-label="Vyer">
          {vyer.map((v) => (
            <button key={v.id} type="button" aria-pressed={vy === v.id} disabled={fas !== 'klar'} onClick={() => { sattLista(false); valjVy(v.id) }}>{v.namn}</button>
          ))}
          {!!liv.length && <button type="button" data-pa={!!folj || undefined} aria-expanded={lista} disabled={fas !== 'klar'} onClick={() => { sattKarta(false); sattLista(!lista) }}>{folj ? `Följer ${mitti(liv.find((f) => f.id === folj)?.namn)}` : 'Följ någon'}</button>}
        </nav>}
        {nyar && !spelar && <div className="festen">
          <button type="button" className="knapp tolv" disabled={fas !== 'klar' || byter || bygger} data-pa={repris || undefined} aria-label={repris ? 'Avbryt tolvslaget' : 'Tolvslaget'} onClick={(e) => { sattKarta(false); sattLista(false); void tolvslaget(); slapp(e.currentTarget) }}>{repris ? 'Avbryt' : 'Tolvslaget'}</button>
          <button type="button" className="knapp ljud" disabled={fas !== 'klar'} data-pa={ljud || undefined} aria-pressed={ljud} aria-label="Ljud från fyrverkerierna" onClick={(e) => { vaxlaLjud(); slapp(e.currentTarget) }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 9.500v5h3.700l5.300 4.200V5.300L7.200 9.500z" /><path d={ljud ? 'M15.700 9.200a4.300 4.300 0 0 1 0 5.600M18.300 6.600a8 8 0 0 1 0 10.800' : 'M16 9.500l5 5M21 9.500l-5 5'} /></svg>
            <span>Ljud</span>
          </button>
        </div>}
        {!spelar && <div className="gor">
          <button type="button" className="knapp" disabled={fas !== 'klar'} data-pa={laget === 'gar' || undefined} onClick={(e) => { sattKarta(false); sattLista(false); gaPaGatan(); slapp(e.currentTarget) }}>{laget === 'gar' ? 'Sluta gå' : 'Gå på gatan'}</button>
          <button type="button" className="knapp" disabled={fas !== 'klar'} aria-expanded={karta} onClick={() => { sattLista(false); sattKarta(!karta) }}>{hus ? `Hus nr ${hus}` : 'Hitta ditt hus'}</button>
          {(['gokart', 'snokrig'] as const).map((id) => (
            <button key={id} type="button" className="knapp kor" data-id={id} data-blinkar={blinkar === id || undefined} disabled={fas !== 'klar'} onPointerEnter={() => hamtaSpel(id)} onFocus={() => hamtaSpel(id)} onClick={() => oppnaSpel(id)}>{SPEL[id].knapp(lage)}</button>
          ))}
        </div>}
        {!spelar && <div className="verktyg">
          <Kvalitet />
          {document.fullscreenEnabled && <button type="button" onClick={skarm.vaxla}>{skarm.pa ? 'Avsluta helskärm' : 'Helskärm'}</button>}
          <button type="button" onClick={() => sattOm(true)}>Om sidan</button>
        </div>}
      </header>
      {om && <Om stang={() => sattOm(false)} nyar={() => void valjLage('nyar')} />}
    </div>
  )
}
