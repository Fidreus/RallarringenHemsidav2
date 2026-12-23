/**
 * Rallarrallyt som en upplevelse i världen: knyter ihop reglerna, bilden, ljudet, styrningen och rutorna. Se docs/SPEL.md.
 *
 *   spel.oppna(lage)                                                  sidans knapp: rutorna och menyn visas
 *   v.sattUpplevelse(new Gokart({ lamna: () => v.sattUpplevelse(titta) }))
 *
 * `lamna` anropas när spelaren väljer att gå tillbaka till gatan. När upplevelsen byts städar spelet efter sig, så att allt är som förut.
 * Reglerna går i fasta steg (STEG) och bilden ritas mellan två steg, så spelet går lika fort och lika mjukt i alla bildtakter.
 * Skedet (meny, kor, paus, resultat) ägs av lager.ts och läses här varje bild.
 */
import type { Group, Mesh, Object3D } from 'three/webgpu'
import { rorelse } from '../../varld/miljo'
import type { Kvalitet, Lage } from '../../varld/typer'
import type { Upplevelse, Varld } from '../../varld/varld'
import { skapaBana } from './bana'
import { skapaBansaker, type Bansaker } from './bild/bansaker'
import { skapaEffekter, type Effekter } from './bild/effekter'
import { skapaSpelkamera, type Spelkamera } from './bild/kamera'
import { FORARID, skapaKarts, type Karts } from './bild/kart'
import { skapaLossaker } from './bild/lossaker'
import { kopplaMotor, lasSpel, loppval, sattArstid, spel, visaMatare, visaResultat, type Forlopp } from './lager'
import { skapaLjud, type Speljud } from './ljud'
import { skapaLopp } from './lopp'
import { skapaStyrning, type Styrdon } from './styrning'
import { STEG, type Bana, type Bilddel, type Handelse, type Lopp, type Loppval, type Styrning } from './typer'

export interface GokartVal {
  /** Spelaren vill tillbaka till gatan: byt upplevelse. */
  lamna(): void
  /** Datorn kör spelarens kart. För provbilder. */
  dator?: boolean
}

/** Det som finns i scenen. Banans saker hör till en bana, resten till en nivå och en årstid. */
interface Scen { lage: Lage; kvalitet: Kvalitet; bana: Bana | null; saker: Bansaker | null; losa: (Bilddel & { grupp: Group }) | null; karts: Karts | null; eff: Effekter | null }

const MEST = 0.25 //      sekunder per bild som mest. Går bilden trögare än så saktar spelet in i stället för att hoppa
const INGA: readonly Handelse[] = [], TOMMA: Record<number, Styrning> = {}

/** Släpper fram en bild. Klockan behövs när fliken är gömd, då kommer inga bildrutor. */
const bildruta = () => new Promise<void>((r) => { const t = setTimeout(r, 400); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r) }) })

export class Gokart implements Upplevelse {
  #v!: Varld
  #kam!: Spelkamera
  #styrdon!: Styrdon
  #ljud!: Speljud
  #loss = () => {}
  #av = new AbortController()
  #scen: Scen | null = null
  /** Det som rullar: spelarens lopp, eller loppet som datorn kör bakom menyn. */
  #lopp: Lopp | null = null
  #bakom = false
  #rest = 0
  #ko: Promise<unknown> = Promise.resolve()
  #omgang = 0
  #slut = false
  #sista: Styrning | null = null
  #arstid: Lage = 'dag'
  #styrningar: Record<number, Styrning> = {}

  constructor(private val: GokartVal) {}

  // För verktyg/spelfoto.mjs
  /** Spelarens lopp, när det är uppställt. */
  get lopp() { return this.#bakom ? null : this.#lopp }
  /** Loppet bakom menyn rullar. */
  get bakom() { return this.#bakom && !!this.#lopp }
  /** Tvingar kameran bakåt. null = knappen bestämmer. */
  bakat: boolean | null = null

  starta(v: Varld) {
    this.#v = v
    this.#kam = skapaSpelkamera({ kamera: v.kamera, spelare: 0 })
    this.#styrdon = skapaStyrning(v.duk)
    const ljud = (this.#ljud = skapaLjud({ arstid: v.lage, spelare: 0, pa: lasSpel().val.ljud }))
    ljud.oron = this.#kam.oron
    ljud.meny(true)
    // Ljudet får bara börja i ett tryck. Sidans knapp räcker oftast, annars nästa tryck var som helst.
    const o = { signal: this.#av.signal, capture: true }, vack = () => { if (!ljud.igang) ljud.starta() }
    if ((navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) vack()
    for (const n of ['pointerup', 'keydown', 'click']) window.addEventListener(n, vack, o)
    window.addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('.rr button:not(.rr-stor), .rr label')) ljud.klick() }, o)
    v.duk.style.cursor = 'default'
    v.duk.style.touchAction = 'none'
    sattArstid((this.#arstid = v.lage))
    this.#loss = kopplaMotor({
      starta: (val, forlopp) => {
        ljud.starta()
        ljud.klick('kor')
        return this.#stall(val, this.val.dator === true, forlopp)
      },
      paus: () => { ljud.paus(true); rorelse.skuggor = false },
      fortsatt: () => ljud.paus(false),
      tillMenyn: () => this.#visaMeny(),
      avsluta: () => this.val.lamna(),
      ljud: (pa) => { ljud.pa = pa },
      hoppaOver: () => { if (this.#lopp?.fas === 'inflygning') this.#lopp.hoppaOver() }
    })
    this.#visaMeny()
  }

  stoppa() {
    this.#slut = true
    this.#omgang++
    this.#av.abort()
    this.#loss()
    this.#lopp = null
    this.#styrdon.kasta()
    this.#ljud.kasta()
    this.#kam.kasta()
    this.#riv()
    rorelse.skuggor = false
    this.#v.duk.style.cursor = this.#v.duk.style.touchAction = ''
  }

  // Ställa upp ------------------------------------------------------------------------------------------

  /** Bakom menyn kör sex datorförare runt på banan, och kameran glider över gatan. Den gamla bilden ligger kvar som ett lock tills allt är på plats. */
  #visaMeny() {
    const ljud = this.#ljud
    ljud.tyst()
    ljud.paus(false)
    ljud.arstid = this.#v.lage
    ljud.meny(true)
    const gor = () => {
      if (this.#slut || lasSpel().skede !== 'meny') return
      return this.#stall({ ...loppval(), lage: 'lopp', svarighet: 'lagom', varv: 999, spoke: null }, true, () => {}, true)
    }
    this.#v.overtona(gor, 0.7).catch((e) => console.error('Loppet bakom menyn gick inte att visa:', e))
  }

  /** Bygger det som saknas och ställer kartarna på startplatserna. Ett nytt anrop avbryter det förra. */
  #stall(val: Loppval, dator: boolean, forlopp: Forlopp, bakom = false) {
    const nr = ++this.#omgang, galler = () => nr === this.#omgang && !this.#slut
    this.#lopp = null
    const p = this.#ko.then(() => (galler() ? this.#bygg(val, dator, forlopp, bakom, galler) : undefined))
    this.#ko = p.catch(() => {})
    return p
  }

  async #bygg(val: Loppval, dator: boolean, forlopp: Forlopp, bakom: boolean, galler: () => boolean) {
    const v = this.#v, ctx = { lage: v.lage, kvalitet: v.kvalitet }
    forlopp(0.04, 'Mäter upp gatan')
    await bildruta()
    if (!galler()) return
    if (this.#scen && (this.#scen.lage !== ctx.lage || this.#scen.kvalitet !== ctx.kvalitet)) this.#riv()
    const s = (this.#scen ??= { ...ctx, bana: null, saker: null, losa: null, karts: null, eff: null })
    // Reglerna följer världen man ser, även om sidan hinner före med att byta årstid i menyn
    const bana = skapaBana(ctx.lage, val.lage), lopp = skapaLopp({ ...val, arstid: ctx.lage }, bana, { dator })
    if (bakom) for (let t = 0; t < 26; t += STEG) lopp.steg(TOMMA) // förbi starten, så att de hunnit sprida ut sig
    // Alla sex kartar finns alltid, i loppets ordning. De som inte är med i loppet göms.
    const falt = lopp.karts.map((k) => k.forare), lista = [...falt, ...FORARID.filter((f) => !falt.includes(f))]

    forlopp(0.2, 'Ställer fram konerna')
    await bildruta()
    if (!galler()) return
    if (s.bana !== bana) {
      s.saker?.kasta()
      s.losa?.kasta()
      s.saker = skapaBansaker(bana, ctx)
      s.losa = skapaLossaker(bana, ctx)
      s.bana = bana
    }

    forlopp(0.4, 'Rullar fram kartarna')
    await bildruta()
    if (!galler()) return
    if (!s.karts?.ordna(lista)) {
      const karts = await skapaKarts(lista, ctx, { spelare: 0 })
      if (!galler() || this.#scen !== s) return karts.kasta()
      s.karts?.kasta()
      s.karts = karts
    }
    s.karts.sattSpoke(val.lage === 'tid' ? val.spoke?.forare ?? val.forare : null)
    s.eff ??= skapaEffekter({ kvalitet: ctx.kvalitet, arstid: ctx.lage, kamera: v.kamera, spelare: 0 })
    s.eff.rensa()

    forlopp(0.6, 'Pumpar däcken')
    this.#kam.kapa()
    this.#rita(s, lopp, INGA, 0, 1)
    // Även sådant som ett avbrutet försök hann bygga
    await this.#varm([s.saker!, s.losa!, s.karts, s.eff].map((d) => d.grupp).filter((g) => !g.parent), (a) => forlopp(0.6 + 0.4 * a, a < 0.5 ? 'Pumpar däcken' : 'Knyter hjälmarna'))
    if (!galler()) return
    if (!bakom) {
      this.#ljud.meny(false)
      this.#ljud.paus(false)
    }
    this.#ljud.arstid = ctx.lage
    s.eff.spelare = bakom ? -1 : 0
    this.#styrdon.nollstall()
    lopp.handelser()
    this.#sista = null
    this.#rest = 0
    this.#bakom = bakom
    this.#lopp = lopp
    this.uppdatera(0)
  }

  /**
   * Lägger nya saker i scenen så att deras shaders är färdiga innan någon kör. Kan världen bygga dem i bakgrunden (`varm`) görs det,
   * annars visas några material i taget bakom rutan.
   */
  async #varm(nya: Object3D[], forlopp: (andel: number) => void) {
    const v = this.#v as Varld & { varm?(o: Object3D[]): Promise<void> }, alla: Mesh[] = []
    for (const g of nya) g.traverse((o) => { if ((o as Mesh).material) alla.push(o as Mesh) })
    if (!alla.length) return forlopp(1)
    nya.forEach((g) => { g.visible = false })
    v.scen.add(...nya)
    if (v.varm) await v.varm(nya).catch((e) => console.error(e))
    const spar = alla.map((o) => [o.layers.mask, o.frustumCulled] as const), material = [...new Set(alla.map((o) => o.material))], taget = v.varm ? 8 : 3
    alla.forEach((o) => { o.layers.mask = 0; o.frustumCulled = false })
    nya.forEach((g) => { g.visible = true })
    try {
      for (let i = 0; i < material.length && !this.#slut; i += taget) {
        const nu = new Set(material.slice(i, i + taget))
        alla.forEach((o, k) => { if (nu.has(o.material)) o.layers.mask = spar[k][0] })
        forlopp(i / material.length)
        await bildruta()
      }
    } finally { alla.forEach((o, k) => { o.layers.mask = spar[k][0]; o.frustumCulled = spar[k][1] }) }
  }

  #riv() {
    const s = this.#scen
    this.#scen = null
    for (const d of [s?.saker, s?.losa, s?.karts, s?.eff]) {
      d?.grupp.removeFromParent()
      d?.kasta()
    }
  }

  // Varje bild ------------------------------------------------------------------------------------------

  uppdatera(dt: number) {
    const v = this.#v
    if (this.#slut) return
    try {
      if (v.lage !== this.#arstid) this.#nyArstid()
      const l = this.#lopp, s = this.#scen
      if (!l || !s) return
      if (s.kvalitet !== v.kvalitet) return this.#nyNiva(l)
      this.#steg(l, s, Math.min(MEST, dt))
    } catch (e) {
      // Går något sönder ska gatan ändå gå att titta på
      console.error('Spelet stannade:', e)
      this.#lopp = null
      spel.avsluta()
    }
  }

  #steg(l: Lopp, s: Scen, dt: number) {
    const { skede } = lasSpel(), kor = skede === 'kor' && !this.#bakom, gar = this.#bakom ? skede === 'meny' : kor || skede === 'resultat'
    if (!gar) dt = 0
    this.#rest += dt
    while (this.#rest >= STEG) {
      this.#rest -= STEG
      if (kor) this.#styrningar[0] = this.#sista = this.#styrdon.las(l.tid)
      l.steg(this.#styrningar)
    }
    const h = l.handelser(), jag = l.karts[0]
    this.#kam.bakat = kor && (this.bakat ?? this.#sista?.bakat === true)
    this.#kam.skift = this.#skift(skede)
    this.#rita(s, l, h, dt, this.#rest / STEG)
    rorelse.skuggor = gar
    if (!kor) return
    const ljud = this.#ljud
    ljud.gas = this.#sista && !this.val.dator ? this.#sista.gas : null
    ljud.uppdatera(l, h, dt, this.#rest / STEG)
    for (const e of h) {
      if (!('kart' in e) || e.kart !== jag.id) continue
      if (e.typ === 'krock') this.#styrdon.skaka(e.mot === 'losdel' ? 0.2 : Math.min(1, 0.15 + e.styrka), 130)
      else if (e.typ === 'traff') this.#styrdon.skaka(0.9, 350)
      else if (e.typ === 'landning') this.#styrdon.skaka(0.5 * (e.styrka ?? 0.5), 120)
      else if (e.typ === 'gnista') this.#styrdon.skaka(0.12 * e.niva, 60)
    }
    visaMatare(l, h, dt)
    if (l.fas !== 'slut') return
    visaResultat(l)
    ljud.tyst()
    ljud.paus(true)
    ljud.meny(true)
  }

  #rita(s: Scen, l: Lopp, h: readonly Handelse[], dt: number, alfa: number) {
    if (this.#bakom && l === this.#lopp) this.#kam.svep(l, dt, alfa)
    else this.#kam.uppdatera(l, h, dt, alfa)
    s.karts!.tittaBakat(0, this.#kam.bakat)
    s.karts!.uppdatera(l, h, dt, alfa)
    s.saker!.uppdatera(l, h, dt, alfa)
    s.losa!.uppdatera(l, h, dt, alfa)
    s.eff!.uppdatera(l, h, dt, alfa)
  }

  /** På breda skärmar täcker menyn och resultatet vänstra delen (samma gränser som .rr-ark i spel.css). Motivet flyttas till det som syns. */
  #skift(skede: string) {
    const { clientWidth: b, clientHeight: h } = this.#v.duk
    return (skede === 'meny' || skede === 'resultat') && b >= 900 && h > 520 ? Math.min(752, Math.max(560, b / 2)) / b : 0
  }

  // Världen ändras under spelet ---------------------------------------------------------------------------

  /** Sidan bytte mellan dag och jul. Greppet och banan är andra, så loppet börjar om från menyn. */
  #nyArstid() {
    sattArstid((this.#arstid = this.#v.lage))
    if (lasSpel().skede === 'meny') this.#visaMeny()
    else spel.tillMenyn()
  }

  /** Världen byggdes om i en annan kvalitet. Loppet väntar medan spelets saker byggs om, och fortsätter där det var. */
  #nyNiva(l: Lopp) {
    const bakom = this.#bakom, nr = ++this.#omgang, galler = () => nr === this.#omgang && !this.#slut
    this.#lopp = null
    if (bakom) return this.#visaMeny()
    this.#ko = this.#ko.then(async () => {
      if (!galler()) return
      const v = this.#v, ctx = { lage: v.lage, kvalitet: v.kvalitet }
      this.#riv()
      const falt = l.karts.map((k) => k.forare), karts = await skapaKarts([...falt, ...FORARID.filter((f) => !falt.includes(f))], ctx, { spelare: 0, spoke: l.val.spoke?.forare })
      if (!galler()) return karts.kasta()
      const s: Scen = (this.#scen = { ...ctx, bana: l.bana, karts, saker: skapaBansaker(l.bana, ctx), losa: skapaLossaker(l.bana, ctx), eff: skapaEffekter({ kvalitet: ctx.kvalitet, arstid: ctx.lage, kamera: v.kamera, spelare: 0 }) })
      this.#rita(s, l, INGA, 0, 1)
      await this.#varm([karts.grupp, s.saker!.grupp, s.losa!.grupp, s.eff!.grupp], () => {})
      if (galler()) this.#lopp = l
    }).catch((e) => { console.error(e); if (galler()) spel.avsluta() })
  }
}
