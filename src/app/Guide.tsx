/** Knappguiden nere i bilden: så här tittar och går man. Den visas en gång per sätt att röra sig och går att öppna igen. När man går finns också tangenterna att trycka på. */
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { adress } from './adress'
import { las, useLager } from './lager'
import { gaPaGatan, stannaKvar, tryck } from './styr'
import type { Knapp } from './titta/titta'

const MINNE = 'rallarringen-guide'
const sedda = (): string[] => { try { return (localStorage.getItem(MINNE) ?? '').split(' ') } catch { return [] } }
const minns = (vad: string) => { try { localStorage.setItem(MINNE, [...new Set([...sedda(), vad])].join(' ').trim()) } catch { /* spärrad lagring */ } }

/** Små ritningar i samma streck som laddningsbilden. */
const RIT: Record<string, ReactNode> = {
  dra: <><rect x="15" y="5" width="14" height="22" rx="7" /><path d="M22 5v8M15 13h14M9 12l-5 4 5 4M35 12l5 4-5 4" /></>,
  rulla: <><rect x="15" y="5" width="14" height="22" rx="7" /><path d="M22 10v6M36 13l3-5 3 5M36 19l3 5 3-5" /></>,
  klick: <><path d="M17 4l12 12-6 .6 3.4 7-3 1.4-3.3-7L16 22z" /><ellipse cx="21" cy="28" rx="13" ry="2.6" /></>,
  finger: <><path d="M19 27l-5-7c-1-2 1-3.500 2.600-2l2.400 2V8a2 2 0 0 1 4 0v7l5 1.200c1.600.4 2.400 1.600 2.200 3.200L29 27M9 7L4 11l5 4M35 7l5 4-5 4" /></>,
  nyp: <><circle cx="13" cy="22" r="4" /><circle cx="31" cy="10" r="4" /><path d="M18 19l3-2M26 13l-3 2M8 27l-3 2M36 7l3-2" /></>,
  tryck: <><path d="M19 23l-4-6c-1-2 1-3.400 2.500-2l1.500 1.500V7a2 2 0 0 1 4 0v5.500l4.500 1c1.600.4 2.300 1.500 2.100 3L29 23" /><ellipse cx="22" cy="27.500" rx="14" ry="2.800" /></>
}
const Rit = ({ vad }: { vad: string }) => <svg viewBox="0 0 44 32" aria-hidden="true">{RIT[vad]}</svg>
const Tangent = ({ children, bred }: { children: ReactNode; bred?: boolean }) => <kbd data-bred={bred || undefined}>{children}</kbd>
const Rad = ({ bild, vad, gor }: { bild: ReactNode; vad: string; gor: string }) => <li><span className="guide-bild">{bild}</span><span><b>{vad}</b> {gor}</span></li>

const PIL: Partial<Record<Knapp, string>> = { fram: 'M12 19V5M6 11l6-6 6 6', bak: 'M12 5v14M6 13l6 6 6-6', vanster: 'M19 12H5M11 6l-6 6 6 6', hoger: 'M5 12h14M13 6l6 6-6 6' }
const KORS: [Knapp, string][] = [['fram', 'Gå framåt'], ['vanster', 'Vrid åt vänster'], ['bak', 'Gå bakåt'], ['hoger', 'Vrid åt höger']]

/** Går att hålla ner med mus, finger och tangentbord. */
function Kors() {
  const ned = useLager((s) => s.nedtryckt)
  const pa = (k: Knapp) => (e: PointerEvent<HTMLButtonElement>) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); tryck(k, true) }
  useEffect(() => () => KORS.forEach(([k]) => tryck(k, false)), [])
  return (
    <div className="kors" role="group" aria-label="Gå">
      {KORS.map(([k, namn]) => (
        <button key={k} type="button" data-k={k} data-ned={ned.has(k) || undefined} aria-label={namn} onPointerDown={pa(k)} onPointerUp={() => tryck(k, false)} onPointerCancel={() => tryck(k, false)} onLostPointerCapture={() => tryck(k, false)}
          onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tryck(k, true) } }} onKeyUp={() => tryck(k, false)} onBlur={() => tryck(k, false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PIL[k]} /></svg>
        </button>
      ))}
    </div>
  )
}

export function Guide({ gomd }: { gomd: boolean }) {
  const laget = useLager((s) => s.laget), del = laget === 'gar' ? 'ga' : 'titta'
  // När kameran följer någon, i "Livet på gatan" eller "Följ någon", står det ingen text i bilden. Guiden kommer när besökaren tar över, och öppnas inte heller av sig själv strax innan
  // Den som skrivit ett husnummer i adressen ska få se gatan och huset. I en telefon täcker guiden halva huset
  const livet = useLager((s) => !!s.folj || (s.laget === 'tur' && s.vy === 'livet')), tyst = useLager((s) => (s.hus ? s.hus === adress.husnr : s.laget === 'tur' && (adress.livsstart || !!adress.husnr))) || livet, sjalv = () => !tyst && !sedda().includes(del)
  const [oppen, sattOppen] = useState(sjalv), [finger, sattFinger] = useState(() => matchMedia('(pointer: coarse)').matches)

  // Fokus följer med när guiden byts mot knappen och tillbaka
  const rot = useRef<HTMLDivElement>(null), flytta = useRef(false)
  useEffect(() => { if (flytta.current) rot.current?.querySelector<HTMLElement>('.stang, .guide-knapp')?.focus(); flytta.current = false }, [oppen])

  useEffect(() => {
    const m = matchMedia('(pointer: coarse)'), byt = () => sattFinger(m.matches)
    m.addEventListener('change', byt)
    return () => m.removeEventListener('change', byt)
  }, [])
  useEffect(() => sattOppen(sjalv()), [del, tyst])
  // Guiden stänger sig själv en stund efter att man kommit igång
  useEffect(() => {
    if (!oppen || laget === 'tur' || sedda().includes(del)) return
    const t = setTimeout(() => { minns(del); flytta.current = !!rot.current?.contains(document.activeElement) && !document.activeElement?.closest('.kors'); sattOppen(false) }, 14000)
    return () => clearTimeout(t)
  }, [oppen, laget, del])
  useEffect(() => {
    const av = (e: KeyboardEvent) => { if (e.key === 'Escape' && las().laget === 'gar' && !document.querySelector('dialog[open], .karta') && !document.fullscreenElement) gaPaGatan() }
    addEventListener('keydown', av)
    return () => removeEventListener('keydown', av)
  }, [])
  const stang = () => { minns(del); flytta.current = true; sattOppen(false) }

  if (gomd || livet) return null
  return (
    <div ref={rot} className="hjalp" data-del={del}>
      {del === 'ga' && <Kors />}
      {oppen ? (
        <section className="guide" aria-label="Så styr du">
          <div className="guide-topp">
            <h2>{del === 'ga' ? 'Du går på gatan' : 'Så tittar du runt'}</h2>
            <button type="button" className="stang" aria-label="Stäng guiden" onClick={stang}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
          </div>
          <ul>
            {del === 'titta' ? (finger ? <>
              <Rad bild={<Rit vad="finger" />} vad="Dra" gor="med ett finger för att titta runt" />
              <Rad bild={<Rit vad="nyp" />} vad="Dra isär" gor="två fingrar för att komma närmare" />
              <Rad bild={<Rit vad="tryck" />} vad="Tryck på gatan" gor="för att gå dit" />
            </> : <>
              <Rad bild={<Rit vad="dra" />} vad="Dra" gor="i bilden för att titta runt" />
              <Rad bild={<Rit vad="rulla" />} vad="Rulla" gor="för att komma närmare" />
              <Rad bild={<Rit vad="klick" />} vad="Klicka på gatan" gor="för att gå dit" />
              <Rad bild={<span className="tangenter"><Tangent>W</Tangent><Tangent>A</Tangent><Tangent>S</Tangent><Tangent>D</Tangent></span>} vad="Gå" gor="med W, A, S, D eller pilarna" />
            </>) : (finger ? <>
              <Rad bild={<svg viewBox="0 0 24 24" aria-hidden="true"><path d={PIL.fram} /></svg>} vad="Håll ner pilarna" gor="för att gå" />
              <Rad bild={<Rit vad="finger" />} vad="Dra" gor="i bilden för att se dig omkring" />
              <Rad bild={<Rit vad="tryck" />} vad="Tryck på marken" gor="för att gå dit" />
            </> : <>
              <Rad bild={<span className="tangenter"><Tangent>W</Tangent><Tangent>A</Tangent><Tangent>S</Tangent><Tangent>D</Tangent></span>} vad="Gå" gor="med W, A, S, D eller pilarna" />
              <Rad bild={<Rit vad="dra" />} vad="Dra" gor="i bilden för att se dig omkring" />
              <Rad bild={<Rit vad="klick" />} vad="Klicka på marken" gor="för att gå dit" />
              <Rad bild={<Tangent bred>Skift</Tangent>} vad="Håll ner Skift" gor="för att springa" />
              <Rad bild={<Tangent bred>Esc</Tangent>} vad="Sluta gå" gor="och se gatan uppifrån" />
            </>)}
          </ul>
        </section>
      ) : <button type="button" className="knapp guide-knapp" onClick={() => { stannaKvar(); flytta.current = true; sattOppen(true) }}>Så styr du</button>}
    </div>
  )
}
