/**
 * Ritar mätarna medan man kör. Rör bara det som ändrats sedan sist. Fart och placering hämtas ur färdiga texter,
 * så att det inte skapas något nytt för varje bild.
 */
import { lasSpel, spel } from '../lager'
import { pekratt } from '../styrning'
import { FORARE, TOPPFART, type Handelse, type Kart, type Lopp, type SakId } from '../typer'
import { Minikarta } from './minikarta'
import { GOMDA, ORDNING, PLATSORD, SAK, SAKOM, antal, antalSaker, tidtext, trafftext } from './text'

const SIFFRA = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
const TAL = Array.from({ length: 200 }, (_, i) => String(i))
/** Meter per sekund till det mätaren visar. Den ljuger uppåt: full fart är 75 och turbo över 90. */
const FARTSKALA = 75 / TOPPFART, FULL = 95
const GASANU = 1.15 // sekunder före start: nu ger gasen rivstart
const LETAT = 45 //    sekunder utan att hitta något innan kartan börjar hjälpa till
const SAKER: SakId[] = ['bulle', 'boll', 'pol', 'klippare', 'bullar', 'vast', 'fika']

/** Sträckan kvar i hela tiotal meter: "1,8 km", och under en kilometer "640 m". */
const strackatext = (tio: number) => (tio >= 100 ? `${(tio / 100).toFixed(1).replace('.', ',')} km` : `${tio * 10} m`)

/** 83.4 → "1:23,4". Skrivs om tio gånger i sekunden. */
class Klocka {
  #nu = -1
  constructor(private el: HTMLElement) {}
  visa(s: number) {
    const t = Math.max(0, Math.floor(s * 10))
    if (t === this.#nu) return
    this.#nu = t
    const sek = Math.floor(t / 10) % 60
    this.el.textContent = `${Math.floor(t / 600)}:${sek < 10 ? '0' : ''}${sek},${t % 10}`
  }
}

const IN: Keyframe[] = [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(0.94)', opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }]
const HOPP: Keyframe[] = [{ transform: 'none' }, { transform: 'scale(1.22)', offset: 0.35 }, { transform: 'none' }]
const TONA: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }]
const RAD: Keyframe[] = [{ transform: 'translateX(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }]

export class Matverk {
  #d: Record<string, HTMLElement> = {}
  #karta: Minikarta | null
  #lugn = matchMedia('(prefers-reduced-motion: reduce)')
  #lopp: Lopp | null = null
  #jag!: Kart
  #klocka: Klocka | null = null
  #storlek: ResizeObserver
  #rader: { el: HTMLElement; kvar: number }[]
  #skivor = new Map<string, HTMLElement>()
  #ropKvar = 0
  #felTid = 0
  #lottTid = 0
  #lottNr = 0
  #ratt = { x: NaN, y: NaN, vilaX: 0, vilaY: 0, vrid: 0 }
  #skamt = new Set<string>()
  // Det som visas nu
  #v = { plats: 0, varv: -1, basta: -2, fart: -1, andel: -1, turbo: false, sak: '' as string, antal: -1, hittade: -1, doft: -1, felhall: false, sigge: false, snabb: -1, start: -1, nere: false, dar: '', kvar: -1 }
  #letat = 0
  #ringad = -1
  #hall = ''
  #forstaVarvet = false
  #halvvags = false

  constructor(private rot: HTMLElement) {
    for (const el of rot.querySelectorAll<HTMLElement>('[data-m]')) this.#d[el.dataset.m!] = el
    for (const el of rot.querySelectorAll<HTMLElement>('[data-sak]')) this.#skivor.set(el.dataset.sak!, el)
    this.#karta = this.#d.karta ? new Minikarta(this.#d.karta as HTMLCanvasElement) : null
    if (this.#d.klocka) this.#klocka = new Klocka(this.#d.klocka)
    this.#rader = [...this.#d.rader.children].map((el) => ({ el: el as HTMLElement, kvar: 0 }))
    this.#storlek = new ResizeObserver(() => { this.#ratt.x = NaN; if (this.#lopp) this.#karta?.stall(this.#lopp) })
    this.#storlek.observe(rot)
  }

  kasta() { this.#storlek.disconnect() }

  rita = (lopp: Lopp, handelser: readonly Handelse[], dt: number) => {
    if (lopp !== this.#lopp) this.#borja(lopp)
    for (let i = 0; i < handelser.length; i++) this.#handelse(handelser[i], lopp)
    const jag = this.#jag, d = this.#d, v = this.#v, lage = lopp.val.lage

    if (lage === 'lopp' && jag.plats !== v.plats && jag.plats > 0) {
      d.siffra.textContent = SIFFRA[jag.plats]
      d.andelse.textContent = jag.plats < 3 ? ':a' : ':e'
      if (v.plats && lopp.fas === 'kor') this.#ror(d.plats, HOPP, 260)
      v.plats = jag.plats
    }
    if (lage !== 'fri') {
      if (d.varv) {
        const varv = Math.max(1, Math.min(lopp.val.varv, jag.varv + 1))
        if (varv !== v.varv) d.varv.textContent = `${(v.varv = varv)} av ${lopp.val.varv}`
      }
      if (d.kvar) this.#kvar(lopp)
      const b = jag.bastaVarv ?? -1
      if (d.basta && b !== v.basta) d.basta.textContent = (v.basta = b) < 0 ? '–' : tidtext(b)
      this.#klocka?.visa(lage === 'tid' ? jag.varvtid : jag.mal ?? lopp.tid)
    } else if (d.antal) this.#leta(lopp, dt)

    const fart = Math.min(TAL.length - 1, Math.round(Math.abs(jag.fart) * FARTSKALA))
    if (fart !== v.fart) d.fart.textContent = TAL[(v.fart = fart)]
    const andel = Math.min(26, Math.round((fart / FULL) * 26)) // halva vimplar
    if (andel !== v.andel) d.vimplar.style.clipPath = `inset(0 ${100 - ((v.andel = andel) / 26) * 100}% 0 0)`
    const turbo = jag.turbo > 0
    if (turbo !== v.turbo) d.vimplar.toggleAttribute('data-turbo', (v.turbo = turbo))

    this.#sak(jag, dt)
    this.#felhall(jag, lopp, dt)
    this.#sigge(jag, lopp)
    this.#stunder(lopp, dt)
    this.#pek(lopp)
    this.#karta?.rita(lopp, jag)
  }

  #borja(lopp: Lopp) {
    this.#lopp = lopp
    this.#jag = lopp.karts.find((k) => k.manniska) ?? lopp.karts[0]
    this.#karta?.stall(lopp)
    this.#skamt.clear()
    this.#v.plats = 0
    this.#v.hittade = this.#v.varv = this.#v.doft = this.#v.kvar = this.#v.basta = -1
    if (this.#d.basta) this.#d.basta.textContent = '–'
    this.#halvvags = false
    this.#letat = 0
    this.#ringad = -1
    this.#forstaVarvet = lopp.val.lage === 'tid' && !lopp.val.spoke && !lopp.val.rekord
    this.#karta?.sok(-1)
    this.#ropKvar = this.#felTid = 0
    this.#d.rop.removeAttribute('data-pa')
    this.rot.removeAttribute('data-mal')
    for (const r of this.#rader) { r.kvar = 0; r.el.removeAttribute('data-pa') }
  }

  /** Ett enda varv: sträckan kvar till mål, och ett besked på halva vägen. */
  #kvar(lopp: Lopp) {
    const jag = this.#jag, L = lopp.bana.langd, v = this.#v
    const tio = Math.round(Math.max(0, Math.min(L, lopp.val.varv * L - jag.strack)) / 10)
    if (tio !== v.kvar) this.#d.kvar.textContent = strackatext((v.kvar = tio))
    if (this.#halvvags || lopp.fas !== 'kor' || jag.strack < (lopp.val.varv * L) / 2) return
    this.#halvvags = true
    this.#sag('Halvvägs')
    this.#rop('remsa', 'Halvvägs', '', 2)
  }

  #ror(el: HTMLElement, k: Keyframe[], ms: number) { el.animate(this.#lugn.matches ? TONA : k, { duration: ms, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }) }

  /** Stora ord mitt på skärmen. */
  #rop(slag: 'tal' | 'kor' | 'ord' | 'remsa', stort: string, litet: string, sek: number) {
    const d = this.#d
    d.rop.dataset.slag = slag
    d.ropstort.textContent = stort
    d.roplitet.textContent = litet
    d.rop.dataset.pa = ''
    this.#ropKvar = sek
    this.#ror(d.rop, IN, 300)
  }

  /** En rad till vänster om vem som gjorde vad. Mina egna får alltid plats. */
  #rad(text: string, min: boolean) {
    const r = this.#rader
    if (this.#jag.mal !== null) return // efter mål är det bara den egna placeringen som räknas
    let plats = r.findIndex((x) => x.kvar <= 0)
    if (plats < 0) {
      if (!min) return
      plats = r.reduce((a, x, i) => (x.kvar < r[a].kvar ? i : a), 0)
    }
    const { el } = r[plats]
    r[plats].kvar = min ? 3.2 : 2.2
    el.textContent = text
    el.toggleAttribute('data-min', min)
    el.dataset.pa = ''
    this.#ror(el, RAD, 180)
  }

  #sag(text: string) { this.#d.hor.textContent = text }

  #handelse(h: Handelse, lopp: Lopp) {
    const jag = this.#jag, { arstid, varv, lage } = lopp.val, min = 'kart' in h && h.kart === jag.id
    switch (h.typ) {
      case 'rakna':
        if (h.n) this.#rop('tal', SIFFRA[h.n], h.n === 1 && lasSpel().sett < 4 ? 'Gasa nu' : '', 1.1)
        else this.#rop('kor', 'Kör!', '', 0.9)
        break
      case 'rivstart': if (min) this.#rad(h.lyckad ? 'Rivstart' : 'För tidigt, hjulen spinner', true); break
      case 'traff': {
        const vem = lopp.karts[h.kart], av = lopp.karts[h.av]
        if (vem) this.#rad(trafftext(min ? null : vem.forare, !av || av === jag ? null : av.forare, h.av === h.kart, h.med, arstid), min || av === jag)
        break
      }
      case 'skyddad': if (min) this.#rad('Västen tog smällen', true); break
      case 'fikapaus': break // raden kommer när kaffet bjuds
      case 'anvande':
        if (h.sak === 'fika') this.#rad(min ? 'Du bjuder på fika. Alla framför tar paus' : `${FORARE[lopp.karts[h.kart].forare].namn} bjuder på fika`, true)
        break
      case 'sigge': if (min) { this.#rad(h.vad === 'spinner' ? 'Tätt förbi. Sigge spinner' : 'Sigge flyttar sig inte', true); this.#sag(h.vad === 'spinner' ? 'Sigge spinner' : 'Du sladdade runt Sigge') } break
      case 'fick': if (min) this.#ror(this.#d.sak, HOPP, 280); break
      case 'varv':
        if (!min) break
        this.#sag(`Varv ${h.varv}, ${tidtext(h.tid)}`)
        if (h.varv < varv || lage === 'tid') this.#rop('ord', tidtext(h.tid), h.rekord && !this.#forstaVarvet ? 'Nytt rekord' : h.varv > 1 && h.tid === jag.bastaVarv ? 'Ditt bästa varv' : `Varv ${h.varv}`, 1.7)
        this.#forstaVarvet = false
        break
      case 'sistaVarvet': if (min) { this.#sag('Sista varvet'); this.#rop('remsa', 'Sista varvet', '', 2) } break
      case 'mal':
        if (!min) { if (h.plats <= 3 && jag.mal === null) this.#rad(`${FORARE[lopp.karts[h.kart].forare].namn} i mål som ${ORDNING[h.plats]}`, false); break }
        this.#sag(lage === 'lopp' ? `${PLATSORD[h.plats]}, ${tidtext(h.tid)}` : `I mål, ${tidtext(h.tid)}`)
        for (const r of this.#rader) { r.kvar = 0; r.el.removeAttribute('data-pa') }
        this.rot.dataset.mal = ''
        this.#rop('remsa', 'I mål', lage === 'lopp' ? PLATSORD[h.plats] : tidtext(h.tid), 6)
        break
      case 'hittade':
        if (min) this.#rop('ord', h.kvar ? `${lopp.hittade.length - h.kvar} av ${lopp.hittade.length}` : 'Alla hittade', h.kvar ? `${h.kvar} ${GOMDA[arstid]} kvar` : `Gatan är tömd på ${GOMDA[arstid]}`, 1.9)
        break
      case 'krock':
        // En gång per lopp räcker.
        if (min && h.mot === 'losdel' && h.slag && !this.#skamt.has(h.slag)) {
          this.#skamt.add(h.slag)
          if (h.slag === 'sopkarl') this.#rad('Det där var inte tömningsdag', true)
          if (h.slag === 'snogubbe') this.#rad('Förlåt, snögubben', true)
        }
    }
  }

  #sak(jag: Kart, dt: number) {
    const v = this.#v, d = this.#d
    let sak: string = jag.sak ?? ''
    if (jag.lottar > 0) {
      // Lotteriet saktar in mot slutet
      this.#lottTid -= dt
      if (this.#lottTid <= 0) { this.#lottNr = (this.#lottNr + 1) % SAKER.length; this.#lottTid = 0.06 + 0.12 / (1 + jag.lottar * 4) }
      sak = SAKER[this.#lottNr]
    }
    const antal = jag.lottar <= 0 && jag.sak === 'bullar' ? jag.antal : 0, lottar = jag.lottar > 0, nyckel = lottar ? `?${sak}` : sak
    if (nyckel !== v.sak) {
      this.#skivor.get(v.sak.replace('?', ''))?.removeAttribute('data-pa')
      if (sak) this.#skivor.get(sak)?.setAttribute('data-pa', '')
      d.sak.dataset.har = lottar ? 'lott' : sak ? 'ja' : 'nej'
      const { arstid, saksett } = lasSpel(), ny = !!sak && !lottar && (saksett[sak as SakId] ?? 0) < 2
      d.saknamn.textContent = sak && !lottar ? SAK[sak as SakId][arstid] : ''
      d.sakom.textContent = ny ? SAKOM[sak as SakId] : ''
      if (ny) spel.saksett(sak as SakId)
      v.sak = nyckel
      v.antal = -1
    }
    if (antal !== v.antal) {
      d.sakantal.textContent = (v.antal = antal) ? TAL[antal] : ''
      if (antal) d.saknamn.textContent = antalSaker(antal, lasSpel().arstid)
    }
  }

  #felhall(jag: Kart, lopp: Lopp, dt: number) {
    this.#felTid = jag.felhall && lopp.fas === 'kor' && lopp.val.lage !== 'fri' ? this.#felTid + dt : 0
    const pa = this.#felTid > 0.5, v = this.#v
    if (pa === v.felhall) return
    v.felhall = pa
    this.#d.felhall.toggleAttribute('data-pa', pa)
    if (pa) { this.#sag('Fel håll'); this.#ror(this.#d.felhall, IN, 240) }
  }

  /** Skylten på skärmen: han är ute på vägen, en bit framför mig. */
  #sigge(jag: Kart, lopp: Lopp) {
    const S = lopp.sigge, L = lopp.bana.langd, d = S ? (((S.s - jag.s) % L) + L) % L : 0, v = this.#v
    const pa = !!S?.ute && lopp.fas === 'kor' && !jag.felhall && d > (v.sigge ? 5 : 14) && d < 75 && Math.abs(jag.sida) < 12
    if (pa === v.sigge) return
    v.sigge = pa
    this.#d.sigge.toggleAttribute('data-pa', pa)
    if (pa) { this.#sag('Sigge sitter på vägen'); this.#ror(this.#d.sigge, IN, 240) }
  }

  #stunder(lopp: Lopp, dt: number) {
    if (this.#ropKvar > 0 && (this.#ropKvar -= dt) <= 0) this.#d.rop.removeAttribute('data-pa')
    for (const r of this.#rader) if (r.kvar > 0 && (r.kvar -= dt) <= 0) r.el.removeAttribute('data-pa')
    const v = this.#v, snabb = lopp.fas === 'inflygning' ? 2 : lopp.fas === 'nedrakning' ? 1 : 0
    if (snabb !== v.snabb) {
      if (v.snabb > 0 && !snabb) spel.sett()
      v.snabb = snabb
      this.#d.snabb.hidden = !snabb
      this.#d.hoppa.hidden = snabb !== 2
      this.rot.toggleAttribute('data-flyger', snabb === 2)
    }
  }

  #leta(lopp: Lopp, dt: number) {
    const v = this.#v, d = this.#d, jag = this.#jag
    let n = 0, nara = Infinity, vilken = -1
    for (let i = 0; i < lopp.hittade.length; i++) {
      if (lopp.hittade[i]) { n++; continue }
      const g = lopp.bana.gomda[i]
      const a = (g[0] - jag.x) ** 2 + (g[1] - jag.z) ** 2
      if (a < nara) { nara = a; vilken = i }
    }
    if (n !== v.hittade) {
      v.hittade = n
      this.#letat = 0
      this.#ringad = -1
      this.#karta?.sok(-1)
      d.antal.textContent = TAL[n]
      for (let i = 0; i < d.bullar.children.length; i++) d.bullar.children[i].toggleAttribute('data-ja', i < n)
    }
    const doft = n === lopp.hittade.length ? 3 : nara < 81 ? 2 : nara < 400 ? 1 : 0
    // Den som letat länge får en ring på kartan runt den närmaste, och veta åt vilket håll den ligger
    if (doft < 3 && lopp.fas === 'kor') this.#letat += dt
    if (this.#letat > LETAT && vilken !== this.#ringad) {
      this.#ringad = vilken
      this.#karta?.sok(vilken)
      this.#hall = this.#karta?.hall(lopp.bana.gomda[vilken][0], lopp.bana.gomda[vilken][1]) ?? ''
    }
    const hjalp = doft === 0 && this.#letat > LETAT ? this.#hall : ''
    if (doft !== v.doft || hjalp !== v.dar) {
      v.doft = doft
      v.dar = hjalp
      const kaka = lopp.val.arstid === 'jul' ? 'pepparkaka' : 'kanel', kvar = lopp.hittade.length - n
      d.doft.textContent = hjalp ? `${antal(kvar)} kvar. ${kvar > 1 ? 'En' : 'Den'} ligger ${hjalp} på kartan` : ['Kör runt och leta', `Det doftar ${kaka}`, 'Alldeles i närheten', 'Alla är hittade'][doft]
      d.doft.dataset.doft = TAL[doft]
    }
  }

  /** Ratten under tummen. */
  #pek(lopp: Lopp) {
    const el = this.#d.ratt, r = this.#ratt, v = this.#v
    // Strax före start ger gasen rivstart. Innan dess är det ingen idé att trycka, så då säger ingenting att man ska
    const start = lopp.fas === 'nedrakning' && lopp.tid > -GASANU ? 1 : 0
    if (start !== v.start) {
      v.start = start
      if (this.#d.sladdord) this.#d.sladdord.textContent = start ? 'Gasa' : 'Sladda'
      this.rot.toggleAttribute('data-gasanu', !!start)
    }
    if (!el?.isConnected) return
    if (Number.isNaN(r.x)) {
      el.style.transform = 'none'
      const b = el.getBoundingClientRect()
      r.vilaX = b.left + b.width / 2
      r.vilaY = b.top + b.height / 2
    }
    const x = pekratt.nere ? pekratt.x - r.vilaX : 0, y = pekratt.nere ? pekratt.y - r.vilaY : 0
    if (x === r.x && y === r.y && pekratt.styr === r.vrid) return
    r.x = x; r.y = y; r.vrid = pekratt.styr
    el.style.transform = `translate(${x}px, ${y}px) rotate(${(pekratt.styr * 100).toFixed(1)}deg)`
    if (pekratt.nere !== v.nere) el.toggleAttribute('data-nere', (v.nere = pekratt.nere))
  }
}
