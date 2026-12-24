/** Nyår i bilden: klockan den sista timmen, siffrorna de sista tio sekunderna och "Gott nytt år". Läser tablån en gång per bild och ritar bara om sig själv, inte resten av sidan. Laddas först när nyår visas. */
import { useEffect, useRef, useState } from 'react'
import { tabla } from '../../varld/nyar/tabla'
import { las, satt, useLager } from '../lager'
import { rad, Skrift, type Rad, type Ritning } from './skrift'
import { Smallar } from './smallar'

/** Så länge önskan står kvar, sekunder. */
const ONSKAN = 8.5
const mjuk = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const mitt = (r: Rad, bredd: number, y: number, h: number, skrivet: number, glod: number): Ritning => ({ rad: r, x: (bredd - (r.bredd * h) / 100) / 2, y, h, skrivet, glod })

/** Siffran `n`, `u` sekunder efter att den började skrivas. */
function siffran(n: number, u: number, bredd: number, hojd: number, lugn: boolean): Ritning[] {
  const h = Math.min(hojd * 0.72, bredd * 0.44)
  return [mitt(rad(String(n)), bredd, hojd * 0.1, h, lugn ? 1 : mjuk(u, -0.1, n > 9 ? 0.56 : 0.44), mjuk(u, 0, 0.09) * (1 - mjuk(u, 0.76, 1)))]
}
function onskan(ar: number, u: number, bredd: number, hojd: number, lugn: boolean): Ritning[] {
  const a = rad('Gott nytt år'), b = rad(String(ar)), h = Math.min((bredd * 86) / a.bredd, hojd * 0.27), h2 = Math.min(h * 1.7, hojd * 0.44), ut = mjuk(u, 0, 0.3) * (1 - mjuk(u, ONSKAN - 1.6, ONSKAN))
  return [mitt(a, bredd, hojd * 0.06, h, lugn ? 1 : mjuk(u, -0.5, 2.3), ut), mitt(b, bredd, hojd * 0.06 + h * 1.32, h2, lugn ? 1 : mjuk(u, 0.9, 2.9), ut)]
}

const tid = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function Nyar({ spelar }: { spelar: boolean }) {
  const ljud = useLager((s) => s.ljud), [kvar, sattKvar] = useState<number | null>(null)
  const duk = useRef<HTMLCanvasElement>(null), smallar = useRef<Smallar>(null), tyst = useRef(spelar), forut = useRef(ljud)
  tyst.current = spelar

  useEffect(() => {
    const d = duk.current!, l = (smallar.current = new Smallar()), mq = matchMedia('(prefers-reduced-motion: reduce)')
    let skrift = new Skrift(d, mq.matches), bild = 0, forra = 0, flagga: number | null = null, visas = false, raknat = false, borjan = -1
    const lugna = () => { skrift = new Skrift(d, mq.matches); if (!tyst.current) tabla.mangd = mq.matches ? 0.5 : 1 }
    const varv = (nu: number) => {
      bild = requestAnimationFrame(varv)
      const dt = Math.min(0.1, (nu - forra) / 1000), t = tabla, T = t.kvar === null ? null : -t.kvar
      forra = nu
      l.stega()
      if (las().repris !== t.arRepris) satt({ repris: t.arRepris })
      // Klockan den sista timmen. Under reprisen räcker siffrorna
      const f = T !== null && T < -10 && !t.arRepris ? Math.ceil(-T) : null
      if (f !== flagga) sattKvar((flagga = f))
      let rader: Ritning[] | null = null
      const W = d.parentElement!.clientWidth, bredd = Math.min(W, 940), hojd = d.parentElement!.clientHeight * 0.46
      if (T !== null && t.skede === 'nedrakning') {
        const n = Math.max(1, Math.ceil(-T))
        rader = siffran(n, n + T, bredd, hojd, skrift.lugn)
        if (!raknat && !tyst.current) satt({ besked: 'Tio sekunder kvar till tolvslaget' })
        raknat = true; borjan = -1
      } else if (T !== null && t.skede === 'tolvslag') {
        // Den som kommer tillbaka till fliken efter tolv får också sin önskan
        if (borjan < 0) { borjan = T < 1 ? 0 : T; if (!tyst.current) satt({ besked: `Gott nytt år ${t.ar}` }) }
        if (T - borjan < ONSKAN) rader = onskan(t.ar, T - borjan, bredd, hojd, skrift.lugn)
        raknat = false
      } else { raknat = false; borjan = -1 }
      if (tyst.current || las().bygger) rader = null // byggs världen om står tablån, och siffran, stilla
      if (!rader) { if (visas) { visas = false; d.hidden = true; skrift.rensa() } return }
      visas = true; d.hidden = false
      const tathet = Math.min(2, devicePixelRatio || 1), w = Math.round(bredd * tathet), h = Math.round(hojd * tathet)
      if (d.width !== w || d.height !== h) { d.width = w; d.height = h; d.style.width = `${bredd}px`; d.style.height = `${hojd}px` }
      d.dataset.visar = t.skede === 'nedrakning' ? String(Math.max(1, Math.ceil(-T!))) : `Gott nytt år ${t.ar}`
      skrift.rita(rader, dt)
    }
    lugna()
    mq.addEventListener('change', lugna)
    bild = requestAnimationFrame(varv)
    return () => {
      cancelAnimationFrame(bild)
      mq.removeEventListener('change', lugna)
      l.kasta()
      tabla.mangd = 1
      // Dag och jul har inget tolvslag
      if (tabla.arRepris) tabla.stoppaRepris()
      satt({ repris: false })
    }
  }, [])
  useEffect(() => {
    if (spelar && tabla.arRepris) tabla.stoppaRepris()
    if (!spelar) tabla.mangd = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.5 : 1
  }, [spelar])
  useEffect(() => {
    smallar.current!.pa = ljud && !spelar
    if (ljud && !forut.current) void smallar.current!.halsa()
    forut.current = ljud
  }, [ljud, spelar])

  return (
    <>
      <canvas ref={duk} className="himlaskrift" aria-hidden="true" hidden />
      {kvar !== null && !spelar && <p className="nyklocka" role="timer" aria-label={kvar > 60 ? `${Math.ceil(kvar / 60)} minuter kvar till tolvslaget` : 'Mindre än en minut kvar till tolvslaget'}><span>Tolvslaget om</span><b>{tid(kvar)}</b></p>}
    </>
  )
}
