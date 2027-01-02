/**
 * Ritar mätarna medan man spelar, direkt i DOM. Rör bara det som ändrats sedan sist, så att det inte skapas något nytt för varje bild.
 */
import { krig, lasKrig } from '../lager'
import { ORD, type Ord } from '../ord'
import { mus, pekspak } from '../styrning'
import { MATCHTID, MEST_BOLLAR, type Handelse, type LagId, type Match, type Spelare } from '../typer'
import { LAGNAMN, stort } from './Delar'
import { gorknapp } from './Hjalp'

/** Så många matcher börjar med tipsen om knapparna, och så länge står ett tips kvar för den som inte provar det, sekunder. */
const TIPSGANGER = 3, TIPSTID = 8
/** Tipsen i den ordning de går att prova: siktet rör sig redan medan det räknas ner. */
const TIPS = ['sikta', 'ga', 'kasta'] as const
/** Så länge står det att man ska klicka för musen i de andra matcherna, och när musen rörs utan att vara fångad. */
const MUSTID = 10, MUSIGEN = 3
const GRADER = 180 / Math.PI

const IN: Keyframe[] = [{ transform: 'scale(1.6)', opacity: 0 }, { transform: 'scale(0.95)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }]
const HOPP: Keyframe[] = [{ transform: 'none' }, { transform: 'scale(1.2)', offset: 0.35 }, { transform: 'none' }]
const SKAK: Keyframe[] = [{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }]
const TONA: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }]
const RAD: Keyframe[] = [{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }]
const PLUS: Keyframe[] = [{ transform: 'translateY(14px) scale(0.6)', opacity: 0 }, { transform: 'translateY(0) scale(1.15)', opacity: 1, offset: 0.2 }, { transform: 'translateY(-6px)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-26px)', opacity: 0 }]

const klocktext = (s: number) => `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`

type Ropfarg = 'rod' | 'bla' | 'natt' | 'sno'

export class Matverk {
  #d: Record<string, HTMLElement> = {}
  #bollar: HTMLElement[]
  #rutor: HTMLElement[]
  #rader: { el: HTMLElement; kvar: number }[]
  #lugn = matchMedia('(prefers-reduced-motion: reduce)')
  #storlek: ResizeObserver
  #m: Match | null = null
  #ord: Ord = ORD.jul
  #ropKvar = 0
  #slagKvar = 0
  #poangTid = -9
  #b = 0
  #h = 0
  // Det som visas nu
  #v = { p0: -1, p1: -1, tid: -1, tidord: '', f0: false, f1: false, bollar: -1, andel: -1, gor: '', bollord: '', sno: -1, ner: false, hem: '', hemv: 999, varm: -1, tips: '', spann: -1, kan: '', slagv: 999, spakx: 0, spaky: 0, sx: 0, sy: 0, spak: false }
  /** Sekunder kvar för varje tips, och vad spelaren hunnit prova: hur mycket siktet vridits (radianer) och sekunder till fots. */
  #tipsKvar = { sikta: 0, ga: 0, kasta: 0, mus: 0 }
  #vridit = 0
  #gatt = 0
  #rikt = 0
  #lut = 0
  /** Har siktat eller kastat utan musen. */
  #utanMus = false

  constructor(private rot: HTMLElement) {
    for (const el of rot.querySelectorAll<HTMLElement>('[data-m]')) this.#d[el.dataset.m!] = el
    this.#bollar = [...this.#d.rad.children] as HTMLElement[]
    this.#rutor = [...this.#d.rutor.children] as HTMLElement[]
    this.#rader = [...this.#d.besked.children].map((el) => ({ el: el as HTMLElement, kvar: 0 }))
    this.#storlek = new ResizeObserver(([e]) => { this.#b = e.contentRect.width; this.#h = e.contentRect.height; this.#v.slagv = 999 })
    this.#storlek.observe(rot)
  }

  kasta() { this.#storlek.disconnect() }

  rita = (m: Match, handelser: readonly Handelse[], dt: number) => {
    const jag = m.spelare[0]
    if (m !== this.#m) this.#borja(m)
    for (let i = 0; i < handelser.length; i++) this.#handelse(handelser[i], m, jag)
    this.#stallning(m)
    this.#mig(m, jag)
    this.#hem(m, jag)
    this.#slag(jag)
    this.#stunder(dt)
    this.#tips(m, jag, dt)
    this.#pek(m, jag)
  }

  #borja(m: Match) {
    this.#m = m
    this.#ord = ORD[m.val.arstid]
    const v = this.#v
    v.p0 = v.p1 = v.tid = v.bollar = v.andel = v.sno = v.varm = v.spann = -1
    v.hemv = v.slagv = 999
    v.tidord = v.gor = v.bollord = v.hem = v.kan = '?'
    this.#ropKvar = this.#slagKvar = 0
    this.#poangTid = -9
    const nya = lasKrig().sett < TIPSGANGER, k = this.#tipsKvar
    if (nya) krig.sett()
    k.sikta = k.ga = k.kasta = nya ? TIPSTID : 0
    k.mus = nya ? 0 : MUSTID // de nya får det som första tips
    this.#vridit = this.#gatt = mus.rort = 0
    this.#rikt = m.spelare[0].rikt
    this.#lut = m.spelare[0].lut
    this.#utanMus = false
    this.#d.rop.removeAttribute('data-pa')
    this.#d.slag.removeAttribute('data-pa')
    this.#d.hor.textContent = ''
    for (const r of this.#rader) { r.kvar = 0; r.el.removeAttribute('data-pa') }
  }

  #ror(el: HTMLElement, k: Keyframe[], ms: number) { el.animate(this.#lugn.matches ? TONA : k, { duration: ms, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }) }
  #sag(text: string) { this.#d.hor.textContent = text }
  #stand(m: Match) { return `Röda ${m.poang[0]}, Blå ${m.poang[1]}` }

  /** Det stora beskedet mitt på skärmen. Läses också upp. */
  #rop(farg: Ropfarg, stort: string, litet: string, sek: number, tal = false) {
    const d = this.#d
    d.rop.dataset.farg = farg
    d.rop.toggleAttribute('data-tal', tal)
    d.ropstort.textContent = stort
    d.roplitet.textContent = litet
    d.rop.dataset.pa = ''
    this.#ropKvar = sek
    this.#ror(d.rop, IN, 300)
  }

  /** En rad under ställningen. Den äldsta får ge plats. */
  #besked(text: string, sek = 2.4) {
    const r = this.#rader
    let i = r.findIndex((x) => x.el.textContent === text && x.kvar > 0)
    if (i >= 0) return void (r[i].kvar = sek)
    i = r.findIndex((x) => x.kvar <= 0)
    if (i < 0) i = r[0].kvar < r[1].kvar ? 0 : 1
    r[i].kvar = sek
    r[i].el.textContent = text
    r[i].el.dataset.pa = ''
    this.#ror(r[i].el, RAD, 200)
  }

  #handelse(h: Handelse, m: Match, jag: Spelare) {
    const o = this.#ord, min = 'av' in h && h.av === jag.id, vart = (lag: LagId) => lag === jag.lag
    const farg = (lag: LagId): Ropfarg => (lag ? 'bla' : 'rod')
    switch (h.typ) {
      case 'nedrakning': this.#rop('sno', String(h.kvar), '', 1.05, true); break
      case 'start': this.#rop('rod', 'Börja', 'Ta deras flagga eller träffa dem', 1.3); this.#sag('Matchen har börjat'); break
      case 'klocka':
        if (h.kvar === 60 || h.kvar === 30) this.#besked(h.kvar === 60 ? 'En minut kvar' : '30 sekunder kvar', 2.6)
        else this.#ror(this.#d.tid, HOPP, 260)
        if (h.kvar === 60 || h.kvar === 30 || h.kvar === 10) this.#sag(`${h.kvar} sekunder kvar. ${this.#stand(m)}`)
        break
      case 'forlangning': this.#rop('natt', 'Förlängning', 'Nästa poäng vinner', 2.6); this.#sag(`Förlängning. Nästa poäng vinner. ${this.#stand(m)}`); break
      case 'slut': {
        const vem = h.vinnare === null ? 'Oavgjort' : `${LAGNAMN[h.vinnare]} vann`
        this.#rop(h.vinnare === null ? 'natt' : farg(h.vinnare), 'Slut', vem, 9)
        this.#sag(`Slut. ${vem}. ${this.#stand(m)}`)
        break
      }
      case 'traff': {
        if (h.pa === jag.id) {
          this.#slagKvar = 1.3
          this.#d.slag.dataset.pa = ''
          this.#ror(this.#d.slag, TONA, 90)
          this.#ror(this.#d.sno, SKAK, 320)
          if (h.nersnoad) { this.#rop('sno', stort(o.full), o.hem, 2.8); this.#sag(`${stort(o.full)}. ${o.hem}`) } else this.#sag(`Träffad, ${jag.sno} av 3`)
        } else if (min) {
          this.#ror(this.#d.plus, PLUS, 900)
          if (h.nersnoad) this.#besked(`Du fick en blå ${o.full}`)
        }
        break
      }
      case 'miss':
        if (min && h.mot === 'sigge') this.#besked('Sigge går inte att träffa')
        break
      case 'tom':
        if (min) {
          this.#ror(this.#d.bollar, SKAK, 340)
          const t = `Slut på ${o.bollar}. Håll in ${gorknapp(lasKrig().enhet, m.val.arstid)}`
          this.#besked(t)
          this.#sag(t)
        }
        break
      case 'gjord': if (min) this.#ror(this.#bollar[Math.max(0, Math.min(MEST_BOLLAR, h.antal) - 1)], HOPP, 220); break
      case 'lagad': if (min) this.#besked('Muren är lagad', 1.8); break
      case 'varm': if (min) { const t = m.val.arstid === 'jul' ? 'Varm igen' : 'Torr igen'; this.#besked(t); this.#sag(t) } break
      case 'flaggtagen': {
        const stort = min ? 'Du har flaggan' : vart(h.lag) ? 'Vår flagga är tagen' : 'Flaggan är tagen'
        const litet = min ? 'Spring hem till fortet' : vart(h.lag) ? 'Träffa den som bär den' : 'Vi bär hem deras flagga'
        this.#rop(farg(vart(h.lag) ? 1 : 0), stort, litet, 2.2)
        this.#sag(`${stort}. ${litet}.`)
        break
      }
      case 'flaggtappad': { const t = vart(h.lag) ? 'De tappade vår flagga' : 'Vi tappade deras flagga'; this.#besked(t); this.#sag(t); break }
      case 'flagghemma': {
        // Efter fem poäng säger det sig självt att flaggan är tillbaka
        if (m.tid - this.#poangTid < 1) break
        const t = vart(h.lag) ? 'Vår flagga är hemma' : 'Blå flagga är hemma'
        this.#rop(farg(h.lag), 'Flaggan hemma', t, 1.8)
        this.#sag(t)
        break
      }
      case 'flaggpoang': {
        const lag = (1 - h.lag) as LagId, vi = lag === jag.lag
        this.#poangTid = m.tid
        const litet = min ? 'Du tog hem flaggan' : vi ? 'Röda tog hem flaggan' : 'Blå tog hem vår flagga'
        this.#rop(farg(lag), vi ? 'Fem poäng' : 'Fem till Blå', litet, 2.8)
        this.#sag(`${litet}. ${this.#stand(m)}`)
        break
      }
      case 'sigge': if (h.gor === 'satter sig') this.#besked('Sigge sätter sig mitt på fältet', 3); break
      case 'lastare':
        if (h.gor === 'kommer') this.#besked('Johnny kommer med hjullastaren', 3)
        else if (h.gor === 'lagger') this.#besked(`Ny ${this.#ord.hog} att gömma sig bakom`, 3)
        break
    }
  }

  #stallning(m: Match) {
    const v = this.#v, d = this.#d, [p0, p1] = m.poang
    if (p0 !== v.p0) { d.p0.textContent = String(p0); if (v.p0 >= 0) this.#ror(d.p0, HOPP, 320); v.p0 = p0 }
    if (p1 !== v.p1) { d.p1.textContent = String(p1); if (v.p1 >= 0) this.#ror(d.p1, HOPP, 320); v.p1 = p1 }
    const tid = Math.max(0, Math.ceil((m.fas === 'nedrakning' ? MATCHTID : m.kvar) - 0.001))
    if (tid !== v.tid) {
      d.tid.textContent = klocktext((v.tid = tid))
      d.stand.toggleAttribute('data-brattom', m.fas === 'forlangning' || (m.fas === 'match' && tid <= 10))
    }
    const tidord = m.fas === 'forlangning' ? 'Förlängning' : ''
    if (tidord !== v.tidord) d.tidord.textContent = v.tidord = tidord
    // En liten flagga vid laget vars flagga inte står hemma
    for (const lag of [0, 1] as const) {
      const borta = !m.flaggor[lag].hemma, n = lag ? 'f1' : 'f0'
      if (borta !== v[n]) d[n].toggleAttribute('data-pa', (v[n] = borta))
    }
  }

  /** Mina bollar, träffar och det jag håller på med. */
  #mig(m: Match, jag: Spelare) {
    const v = this.#v, d = this.#d, o = this.#ord
    const gor = jag.gor ?? '', andel = gor ? Math.round(Math.max(0, Math.min(1, jag.gorAndel)) * 24) : 0
    if (jag.bollar !== v.bollar || gor !== v.gor || andel !== v.andel) {
      for (let i = 0; i < this.#bollar.length; i++) {
        const el = this.#bollar[i]
        el.toggleAttribute('data-full', i < jag.bollar)
        const kramas = gor === 'boll' && i === jag.bollar
        el.toggleAttribute('data-kramas', kramas)
        if (kramas) el.style.setProperty('--andel', `${(andel / 24) * 100}%`)
      }
      d.laga.hidden = gor !== 'mur'
      if (gor === 'mur') d.lagafyll.style.transform = `scaleX(${andel / 24})`
      v.bollar = jag.bollar
      v.gor = gor
      v.andel = andel
    }
    // Den som är nersnöad kan inte göra nya förrän hemma
    const slut = jag.bollar === 0 && !jag.nersnoad, bollord = slut ? `Slut, håll in ${gorknapp(lasKrig().enhet, m.val.arstid)}` : o.Bollar
    if (bollord !== v.bollord) {
      d.bollord.textContent = v.bollord = bollord
      d.bollar.toggleAttribute('data-slut', slut)
      d.gor.toggleAttribute('data-nu', slut)
    }
    const sno = jag.nersnoad ? 3 : jag.sno
    if (sno !== v.sno) {
      for (let i = 0; i < this.#rutor.length; i++) this.#rutor[i].toggleAttribute('data-full', i < sno)
      v.sno = sno
    }
    if (jag.nersnoad !== v.ner) this.rot.toggleAttribute('data-ner', (v.ner = jag.nersnoad))
    const varm = jag.nersnoad && jag.varm > 0 ? Math.round(Math.min(1, jag.varm) * 40) : 0
    if (varm !== v.varm) {
      d.varm.hidden = !varm
      d.varmfyll.style.transform = `scaleX(${varm / 40})`
      v.varm = varm
    }
  }

  /** Pilen hem när man är nersnöad eller bär flaggan. */
  #hem(m: Match, jag: Spelare) {
    const v = this.#v, d = this.#d, bas = m.falt.baser[jag.lag]
    const ner = jag.nersnoad && jag.varm === 0, bar = jag.bar !== null
    let text = '', grader = 0
    if ((ner || bar) && (m.fas === 'match' || m.fas === 'forlangning')) {
      const mx = ner ? bas.varm[0] : bas.x, mz = ner ? bas.varm[1] : bas.z, dx = mx - jag.x, dz = mz - jag.z, l = Math.hypot(dx, dz)
      if (l > 1.6) {
        text = `Hem ${Math.round(l)} m`
        // Riktningen växer åt vänster i världen och medurs på skärmen
        const a = jag.rikt - Math.atan2(dx, dz)
        grader = Math.round((Math.atan2(Math.sin(a), Math.cos(a)) * GRADER) / 3) * 3
      }
    }
    if (text !== v.hem) {
      d.hem.hidden = !text
      d.hemord.textContent = v.hem = text
    }
    if (text && grader !== v.hemv) d.pil.style.transform = `rotate(${(v.hemv = grader)}deg)`
  }

  /** Markeringen i kanten åt det håll man just träffades från. Den följer med när man vrider sig. */
  #slag(jag: Spelare) {
    if (this.#slagKvar <= 0) return
    const a = jag.rikt - jag.traffVinkel, grader = Math.round((Math.atan2(Math.sin(a), Math.cos(a)) * GRADER) / 3) * 3, v = this.#v
    if (grader === v.slagv) return
    v.slagv = grader
    const r = grader / GRADER
    this.#d.slag.style.transform = `translate(-50%, -50%) translate(${Math.round(Math.sin(r) * this.#b * 0.4)}px, ${Math.round(-Math.cos(r) * this.#h * 0.38)}px) rotate(${grader}deg)`
  }

  #stunder(dt: number) {
    if (this.#ropKvar > 0 && (this.#ropKvar -= dt) <= 0) this.#d.rop.removeAttribute('data-pa')
    if (this.#slagKvar > 0 && (this.#slagKvar -= dt) <= 0) this.#d.slag.removeAttribute('data-pa')
    for (const r of this.#rader) if (r.kvar > 0 && (r.kvar -= dt) <= 0) r.el.removeAttribute('data-pa')
  }

  /** Ett tips i taget: det första spelaren inte provat än. Sedan bara att man ska klicka, för den som vill sikta med musen. */
  #tips(m: Match, jag: Spelare, dt: number) {
    const k = this.#tipsKvar, v = this.#v
    this.#vridit += Math.abs(Math.sin(jag.rikt - this.#rikt)) + Math.abs(jag.lut - this.#lut)
    this.#rikt = jag.rikt
    this.#lut = jag.lut
    if (Math.hypot(jag.vx, jag.vz) > 0.8) this.#gatt += dt
    if (this.#vridit > 0.35) k.sikta = 0
    if (this.#gatt > 0.6) k.ga = 0
    if (jag.kast > 0) k.kasta = 0
    const fri = lasKrig().enhet === 'tangentbord' && !mus.fast && !mus.nekad
    if (fri && !this.#utanMus && (this.#vridit > 0.35 || jag.kast > 0)) { this.#utanMus = true; k.mus = 0 }
    if (mus.rort > 90) { mus.rort = 0; k.mus = Math.max(k.mus, MUSIGEN) }
    const prova = TIPS.find((t) => k[t] > 0)
    if (prova) k[prova] -= dt
    const nu = m.fas === 'slut' ? '' : prova === 'sikta' && fri ? 'mus' : prova ?? (fri && k.mus > 0 ? 'mus' : '')
    k.mus -= dt
    if (nu === v.tips) return
    if (v.tips) this.#d[`tips-${v.tips}`].hidden = true
    if (nu) this.#d[`tips-${nu}`].hidden = false
    v.tips = nu
  }

  /** Spaken under vänster tumme, laddningen i Kasta och vad krama-knappen gör. */
  #pek(m: Match, jag: Spelare) {
    if (lasKrig().enhet !== 'pek') return
    const v = this.#v, d = this.#d, el = d.spak
    if (pekspak.nere !== v.spak || pekspak.x !== v.spakx || pekspak.y !== v.spaky) {
      // Ringen flyttar dit tummen satte ner. I vila står den kvar nere till vänster
      el.style.transform = ''
      if (pekspak.nere) {
        const r = el.getBoundingClientRect()
        el.style.transform = `translate(${pekspak.x - r.left - r.width / 2}px, ${pekspak.y - r.top - r.height / 2}px)`
      }
      el.toggleAttribute('data-nere', pekspak.nere)
      v.spak = pekspak.nere
      v.spakx = pekspak.x
      v.spaky = pekspak.y
    }
    if (pekspak.dx !== v.sx || pekspak.dy !== v.sy) {
      d.knopp.style.transform = `translate(${((v.sx = pekspak.dx) * 100).toFixed(0)}%, ${((v.sy = pekspak.dy) * 100).toFixed(0)}%)`
    }
    const spann = Math.round(jag.spann * 25) * 4
    if (spann !== v.spann) d.kasta.style.setProperty('--spann', `${(v.spann = spann)}%`)
    const kan = m.kanGora(jag.id) ?? ''
    if (kan !== v.kan) {
      d.gorord.textContent = kan === 'mur' ? 'Laga' : m.val.arstid === 'jul' ? 'Krama' : 'Fyll'
      d.gor.toggleAttribute('data-av', !kan)
      v.kan = kan
    }
  }
}
