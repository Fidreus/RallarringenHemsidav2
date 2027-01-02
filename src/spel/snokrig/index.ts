/**
 * Snöbollskriget som en upplevelse i världen: knyter ihop reglerna, bilden, ljudet, styrningen och rutorna. Syskon till gokartens index.ts. Se docs/SNOKRIG.md.
 *
 *   krig.oppna(lage, nyar)                                             sidans knapp: rutorna och menyn visas
 *   v.sattUpplevelse(new Snokrig({ lamna: () => v.sattUpplevelse(titta) }))
 *
 * `lamna` anropas när spelaren väljer att gå tillbaka till gatan. När upplevelsen byts städar spelet efter sig, så att allt är som förut.
 * Reglerna går i fasta steg (STEG) och bilden ritas mellan två steg, så spelet går lika fort och lika mjukt i alla bildtakter.
 * Skedet (meny, laddar, kor, paus, resultat) ägs av lager.ts och läses här varje bild.
 * Bakom menyn krigar datorn mot sig själv. Slagfältet, figurerna och gästerna byggs en gång per årstid och nivå och används i alla matcher.
 */
import type { Group, InstancedBufferGeometry, Mesh, Object3D } from 'three/webgpu'
import { rorelse } from '../../varld/miljo'
import { tabla } from '../../varld/nyar/tabla'
import type { Kvalitet, Lage, Sammanhang } from '../../varld/typer'
import type { Upplevelse, Varld } from '../../varld/varld'
import { lasSnodjup } from '../gokart/bild/snodjup'
import { skapaFolk, type Folk } from './bild/folk'
import { skapaGaster } from './bild/gaster'
import { skapaSpelkamera, type Spelkamera } from './bild/kamera'
import { skapaKast, type Kast } from './bild/kast'
import { skapaSkylt } from './bild/skylt'
import { skapaSlagfalt } from './bild/slagfalt'
import { efterMarken } from './bild/spar'
import { skapaFalt } from './falt'
import { vinkel } from './fysik'
import { kopplaMotor, krig, lasKrig, matchval, sattArstid, visaMatare, visaResultat, type Forlopp } from './lager'
import { skapaLjud, type Speljud } from './ljud'
import { skapaMatch } from './match'
import { lanaTriangeln } from './runtom'
import { skapaStyrning, type Styrdon } from './styrning'
import { NEDRAKNING, STEG, type Bilddel, type Falt, type Handelse, type Match, type Matchval, type Styrning } from './typer'

export interface SnokrigVal {
  /** Spelaren vill tillbaka till gatan: byt upplevelse. */
  lamna(): void
  /** Datorn spelar åt spelaren. För provbilder. */
  dator?: boolean
}

type Del = Bilddel & { grupp: Group }
/** Det som finns i scenen. Gäller för en årstid och en nivå, och räcker till hur många matcher som helst. */
interface Scen { lage: Lage; nyar: boolean; kvalitet: Kvalitet; falt: Falt; slag: Del | null; folk: Folk | null; kast: Kast | null; skylt: ReturnType<typeof skapaSkylt> | null; gaster: Del | null }

const MEST = 0.25 //      sekunder per bild som mest. Går bilden trögare än så saktar spelet in i stället för att hoppa
/** Kommer ingen ny bild på så många sekunder tystnar matchen, och sedan blir det paus. Gäller mot datorns egen takt, så att en långsam dator ändå får spela. */
const TYST = 0.7, STOPP = 2.5
/** Så länge får man se vinnarna jubla innan resultatet kommer, sekunder. */
const JUBEL = 4.6
/** Bakom menyn har de redan spelat så här länge när den visas, så att de hunnit sprida ut sig. Och så länge jublar de innan nästa match. */
const INNE = 14, NASTA = 8
const STANNADE = 'Något gick fel, så matchen avbröts. Försök igen.'
const ANPASSAR = 'Bilden anpassas till din dator. Det tar en liten stund.', KLART = 'Nu är bilden klar. Fortsätt när du vill.'
/** Det som står medan matchen ställs upp. */
const STEGEN = {
  jul: ['Trampar upp slagfältet', 'Bygger snöfort', 'Delar ut vantar', 'Kramar snöbollar', 'Kokar choklad'],
  dag: ['Mäter upp slagfältet', 'Staplar halmbalar', 'Kavlar upp ärmarna', 'Fyller ballonger', 'Blandar saft']
} as const
const INGA: readonly Handelse[] = [], TOMMA: Partial<Record<number, Styrning>> = {}

/** Släpper fram en bild. Klockan behövs när fliken är gömd, då kommer inga bildrutor. */
const bildruta = () => new Promise<void>((r) => { const t = setTimeout(r, 400); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r) }) })

export class Snokrig implements Upplevelse {
  #v!: Varld
  #kam!: Spelkamera
  #styrdon!: Styrdon
  #ljud!: Speljud
  #loss = () => {}
  #av = new AbortController()
  #scen: Scen | null = null
  /** Det som spelas: spelarens match, eller den som datorn spelar bakom menyn. */
  #match: Match | null = null
  #bakom = false
  #rest = 0
  #ko: Promise<unknown> = Promise.resolve()
  #omgang = 0
  #slut = false
  /** Sekunder sedan slutsignalen. */
  #jubel = 0
  #arstid: Lage = 'dag'
  #nyar = false
  #styrningar: Partial<Record<number, Styrning>> = {}
  /** Dit spelaren siktade i steget före det senaste. Siktet har ingen fart i reglerna, så bilden drar sig fram mellan de två. */
  #rikt = 0
  #lut = 0
  #vakt = 0
  /** När den senaste bilden kom (ms), och hur långt det brukar vara mellan dem (s). */
  #senast = 0
  #takt = 0.02
  #tystad = false
  /** Bilden står still därför att menyn täcker den. */
  #vilar = false
  /** Livet på gatan som fått veta att triangeln är vår. Byggs världen om är det ett nytt. */
  #liv: Varld['liv'] = null

  constructor(private val: SnokrigVal) {}

  // För verktyg/snokrigfoto.mjs
  /** Spelarens match, när den är uppställd. */
  get match() { return this.#bakom ? null : this.#match }
  /** Matchen bakom menyn går. */
  get bakom() { return this.#bakom && !!this.#match }
  /** Styr spelaren i stället för knapparna, eller i stället för datorn. null = som vanligt. */
  fjarr: ((m: Match) => Styrning | null) | null = null

  starta(v: Varld) {
    this.#v = v
    this.#sagLiv()
    this.#kam = skapaSpelkamera({ kamera: v.kamera, spelare: 0 })
    this.#styrdon = skapaStyrning(v.duk)
    const ljud = (this.#ljud = skapaLjud({ arstid: v.lage, spelare: 0, pa: lasKrig().val.ljud }))
    ljud.oron = this.#kam.oron
    ljud.meny(true)
    // Ljudet får bara börja i ett tryck. Sidans knapp räcker oftast, annars nästa tryck var som helst.
    const o = { signal: this.#av.signal, capture: true }, vack = () => { if (!ljud.igang) ljud.starta() }
    if ((navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) vack()
    for (const n of ['pointerup', 'keydown', 'click']) window.addEventListener(n, vack, o)
    window.addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('.sk button:not(.sk-stor, .sk-tum), .sk label')) ljud.klick() }, o)
    v.duk.style.cursor = 'default'
    v.duk.style.touchAction = 'none'
    this.#sattArstid()
    this.#loss = kopplaMotor({
      starta: (val, forlopp) => {
        ljud.starta()
        ljud.klick('kor')
        // Går det inte kommer menyn tillbaka med besked, och då ska det krigas bakom den igen. Först när den är framme: `#visaBakom` gör inget annars
        return this.#stall(val, this.val.dator === true, forlopp).catch((e) => { setTimeout(() => { if (!this.#slut && !this.#match) this.#visaBakom() }); throw e })
      },
      paus: () => {
        ljud.paus(true)
        rorelse.skuggor = false
        if (this.#nyar) ljud.smallar(tabla, 0) // på en telefon kommer inga fler bilder som kan sänka det
      },
      fortsatt: () => { this.#vakna(); ljud.paus(false) },
      tillMenyn: () => this.#visaMeny(),
      avsluta: () => {
        this.#omgang++ // det som håller på att byggas behövs inte längre
        this.val.lamna()
      },
      ljud: (pa) => { ljud.pa = pa }
    })
    // Byggs världen om mitt i en match kommer inga bilder alls: då får inte ljudet gå vidare och tangenterna hänga kvar
    this.#vakt = window.setInterval(() => this.#vaka(), 250)
    v.duk.addEventListener('webglcontextlost', () => { krig.paus(); ljud.tyst(); krig.borta(true) }, { signal: this.#av.signal })
    // Esc ur helskärm når aldrig fram som tangent, men den som trycker på Esc vill ha paus
    let helt = !!document.fullscreenElement
    document.addEventListener('fullscreenchange', () => { const nu = !!document.fullscreenElement; if (helt && !nu) krig.paus(); helt = nu }, { signal: this.#av.signal })
    this.#visaMeny()
  }

  stoppa() {
    this.#slut = true
    this.#omgang++
    clearInterval(this.#vakt)
    lanaTriangeln(this.#v.liv, false)
    this.#vakna()
    this.#lasNiva(false)
    this.#av.abort()
    this.#loss()
    this.#match = null
    this.#styrdon.kasta()
    this.#ljud.kasta()
    this.#kam.kasta()
    this.#riv()
    rorelse.skuggor = false
    this.#v.duk.style.cursor = this.#v.duk.style.touchAction = ''
  }

  #sattArstid() { sattArstid((this.#arstid = this.#v.lage), (this.#nyar = this.#v.nyar)) }

  /** Triangeln är vår så länge spelet är öppet: ingen annan får stå där, och Sigge och hjullastaren kan inte vara på två ställen. */
  #sagLiv() {
    const { liv } = this.#v
    if (liv === this.#liv) return
    this.#liv = liv
    lanaTriangeln(liv, true)
  }

  // Ställa upp ------------------------------------------------------------------------------------------

  /** Bakom menyn krigar åtta datorspelare, och kameran glider runt fältet. Den gamla bilden ligger kvar som ett lock tills allt är på plats. */
  #visaMeny() {
    const ljud = this.#ljud
    ljud.tyst()
    ljud.paus(false)
    ljud.arstid = this.#v.lage
    ljud.meny(true)
    this.#visaBakom()
  }

  #visaBakom() {
    this.#v.overtona(() => {
      if (this.#slut || lasKrig().skede !== 'meny') return
      return this.#stall({ ...matchval(), svarighet: 'lagom' }, true, () => {}, true)
    }, 0.7).catch((e) => {
      console.error('Kriget bakom menyn gick inte att visa:', e)
      if (!this.#slut) krig.sagFel('Slagfältet gick inte att visa. Försök igen.')
    })
  }

  /** Bygger det som saknas och ställer alla på sina platser. Ett nytt anrop avbryter det förra. */
  #stall(val: Matchval, dator: boolean, forlopp: Forlopp, bakom = false) {
    const nr = ++this.#omgang, galler = () => nr === this.#omgang && !this.#slut
    this.#match = null
    this.#vakna()
    const p = this.#ko.then(() => (galler() ? this.#bygg(val, dator, forlopp, bakom, galler) : undefined))
    this.#ko = p.catch(() => {})
    return p
  }

  /** Byggs världen om i en annan kvalitet finns ingen snö att mäta: det som ställs upp då sjunker ner i den när den kommer. */
  async #varldenKlar(galler: () => boolean) { while (this.#v.byterNiva && galler()) await bildruta() }

  async #bygg(val: Matchval, dator: boolean, forlopp: Forlopp, bakom: boolean, galler: () => boolean) {
    const v = this.#v
    this.#lasNiva(!bakom)
    if (!bakom && v.byterNiva) { // bakom menyn ställs allt upp inne i `overtona`, och då pågår inget byte
      forlopp(0.02, 'Anpassar bilden')
      await this.#varldenKlar(galler)
      if (!galler()) return
    }
    const ctx: Sammanhang = { lage: v.lage, nyar: v.nyar, kvalitet: v.kvalitet }, ord = STEGEN[ctx.lage]
    forlopp(0.04, ord[0])
    await bildruta()
    if (!galler()) return
    if (this.#scen && (this.#scen.lage !== ctx.lage || this.#scen.nyar !== ctx.nyar || this.#scen.kvalitet !== ctx.kvalitet)) this.#riv()
    const s = this.#scen ?? this.#nyScen(ctx)
    // Reglerna följer världen man ser, även om sidan hinner före med att byta årstid i menyn
    const match = skapaMatch({ ...val, arstid: ctx.lage, nyar: !!ctx.nyar }, s.falt, { dator })
    if (bakom) for (let t = 0; t < NEDRAKNING + INNE; t += STEG) match.steg(TOMMA)
    if (!(await this.#byggScen(s, ctx, match, forlopp, galler))) return

    this.#kam.kapa()
    this.#rita(s, match, INGA, 0, 1)
    // Även sådant som ett avbrutet försök hann bygga
    await this.#varm([s.slag!, s.folk!, s.kast!, s.skylt, s.gaster].flatMap((d) => (d && !d.grupp.parent ? [d.grupp] : [])), galler, (a) => forlopp(0.6 + 0.4 * a, ord[a < 0.5 ? 3 : 4]))
    if (!galler()) return
    if (!bakom) {
      this.#ljud.meny(false)
      this.#ljud.paus(false)
    }
    this.#ljud.arstid = ctx.lage
    s.kast!.sikte = s.skylt!.pa = !bakom
    this.#styrdon.nollstall()
    match.handelser()
    this.#rest = this.#jubel = 0
    this.#rikt = match.spelare[0].rikt; this.#lut = match.spelare[0].lut
    this.#bakom = bakom
    this.#match = match
    this.#kam.kapa()
    this.#senast = performance.now()
    this.uppdatera(0)
  }

  #nyScen(ctx: Sammanhang): Scen {
    // Snöns djup läses innan något av vårt står i världen
    lasSnodjup(ctx.lage === 'jul' ? this.#v.scen : null)
    return (this.#scen = { lage: ctx.lage, nyar: !!ctx.nyar, kvalitet: ctx.kvalitet, falt: skapaFalt(ctx.lage, !!ctx.nyar), slag: null, folk: null, kast: null, skylt: null, gaster: null })
  }

  /** Slagfältet, de åtta, kasten och gästerna: det som inte redan finns. false = någon annan har tagit över under tiden. */
  async #byggScen(s: Scen, ctx: Sammanhang, m: Match, forlopp: Forlopp, galler: () => boolean) {
    const { kamera } = this.#v, ord = STEGEN[ctx.lage], kvar = () => galler() && this.#scen === s
    forlopp(0.12, ord[1])
    await bildruta()
    if (!kvar()) return false
    s.slag ??= skapaSlagfalt(s.falt, ctx, kamera)

    forlopp(0.28, ord[2])
    await bildruta()
    if (!kvar()) return false
    if (!s.folk?.byt(m.spelare)) {
      const folk = await skapaFolk(ctx, kamera, m.spelare)
      if (!kvar()) { folk.kasta(); return false }
      s.folk?.kasta()
      s.folk = folk
    }
    if (!s.kast) s.kast = skapaKast(ctx, kamera)
    s.kast.hand = s.folk.handen
    s.skylt ??= skapaSkylt(ctx, kamera)

    forlopp(0.5, ord[3])
    await bildruta()
    if (!kvar()) return false
    if (!s.gaster) {
      const gaster = await skapaGaster(ctx, kamera)
      if (!kvar()) { gaster.kasta(); return false }
      s.gaster = gaster
    }
    return true
  }

  /**
   * Lägger nya saker i scenen så att deras shaders är färdiga innan någon spelar. Först byggs de
   * i bakgrunden, sedan visas några material i taget bakom rutan. Också det som annars är gömt, som Sigge och hjullastaren: de ska inte ge ett hack när de kommer.
   */
  async #varm(nya: Object3D[], galler: () => boolean, forlopp: (andel: number) => void) {
    const v = this.#v, alla: Object3D[] = [], nat: Mesh[] = []
    for (const g of nya) g.traverse((o) => { alla.push(o); if ((o as Mesh).material) nat.push(o as Mesh) })
    if (!nat.length) return forlopp(1)
    nya.forEach((g) => { g.visible = false; efterMarken(g) })
    v.scen.add(...nya)
    await v.varm(nya).catch((e) => console.error(e))
    const syntes = alla.map((o) => o.visible), spar = nat.map((o) => [o.layers.mask, o.frustumCulled] as const), material = [...new Set(nat.map((o) => o.material))], taget = 8
    const tomma = [...new Set(nat.map((o) => o.geometry as InstancedBufferGeometry))].filter((g) => g.isInstancedBufferGeometry && g.instanceCount === 0)
    nat.forEach((o) => { o.layers.mask = 0; o.frustumCulled = false })
    alla.forEach((o) => { o.visible = true })
    tomma.forEach((g) => { g.instanceCount = 1 })
    try {
      rorelse.skuggor = true // de har egna shaders i skuggkartan också
      for (let i = 0; i < material.length && galler(); i += taget) {
        const nu = new Set(material.slice(i, i + taget))
        nat.forEach((o, k) => { if (nu.has(o.material)) o.layers.mask = spar[k][0] })
        forlopp(i / material.length)
        await bildruta()
      }
    } finally {
      rorelse.skuggor = false
      tomma.forEach((g) => { g.instanceCount = 0 })
      alla.forEach((o, k) => { o.visible = syntes[k] })
      nya.forEach((g) => { g.visible = true })
      nat.forEach((o, k) => { o.layers.mask = spar[k][0]; o.frustumCulled = spar[k][1] })
      if (!galler()) for (const g of nya) g.removeFromParent() // värms på nytt nästa gång
    }
  }

  #riv() {
    const s = this.#scen
    this.#scen = null
    for (const d of [s?.slag, s?.folk, s?.kast, s?.skylt, s?.gaster]) {
      d?.grupp.removeFromParent()
      d?.kasta()
    }
  }

  // Varje bild ------------------------------------------------------------------------------------------

  uppdatera(dt: number) {
    const v = this.#v, nu = performance.now()
    if (this.#slut) return
    const gick = (nu - this.#senast) / 1000
    this.#senast = nu
    if (gick < STOPP * 2) this.#takt += (gick - this.#takt) * 0.2
    if (this.#tystad) {
      this.#tystad = false
      if (lasKrig().skede === 'kor') this.#ljud.paus(false)
    }
    try {
      if (v.lage !== this.#arstid || v.nyar !== this.#nyar) this.#nyArstid()
      const m = this.#match, s = this.#scen
      if (!m || !s) return
      if (s.kvalitet !== v.kvalitet) return this.#nyNiva(m)
      this.#steg(m, s, Math.min(MEST, dt))
      this.#kanskeVila()
    } catch (e) {
      this.#stannade(e)
    }
  }

  /**
   * Går något sönder mitt i en match kommer menyn fram med besked, och det som ritades byggs nytt. Händer det bakom menyn står gatan stilla där:
   * annars skulle samma fel komma om och om igen.
   */
  #stannade(e: unknown) {
    console.error('Spelet stannade:', e)
    const bakom = this.#bakom
    this.#match = null
    this.#omgang++
    this.#riv()
    this.#lasNiva(false)
    if (!bakom) krig.tillMenyn()
    krig.sagFel(STANNADE)
  }

  /** Säger till världens automatik att inte byta kvalitet av sig själv under en match. Byts den ändå blir det paus, se `#vaka`. */
  #lasNiva(pa: boolean) { this.#v.lasNiva = pa }

  /** På en telefon täcker menyn, pausen och resultatet hela bilden. Då ritas den inte, så att telefonen får vila. */
  #kanskeVila() {
    if (this.#tackt(lasKrig().skede) !== 1) return
    this.#vilar = true
    this.#v.stopp()
  }

  #vakna() {
    if (!this.#vilar) return
    this.#vilar = false
    this.#senast = performance.now()
    this.#v.start()
  }

  /** Går fyra gånger i sekunden, även när inga bilder ritas. */
  #vaka() {
    const { skede } = lasKrig()
    this.#sagLiv()
    if (this.#vilar && (this.#tackt(skede) < 1 || this.#v.lage !== this.#arstid || this.#v.nyar !== this.#nyar)) this.#vakna() // telefonen vreds, eller sidan bytte årstid
    if (skede !== 'kor' || !this.#match || this.val.dator) return
    if (this.#scen && this.#scen.kvalitet !== this.#v.kvalitet) return krig.paus(ANPASSAR)
    const tyst = (performance.now() - this.#senast) / 1000
    if (tyst > Math.max(STOPP, this.#takt * 4)) krig.paus()
    else if (tyst > Math.max(TYST, this.#takt * 3) && !this.#tystad) { this.#tystad = true; this.#ljud.paus(true) }
  }

  #steg(m: Match, s: Scen, riktig: number) {
    const { skede } = lasKrig(), kor = skede === 'kor' && !this.#bakom, gar = this.#bakom ? skede === 'meny' : kor || skede === 'resultat', dt = gar ? riktig : 0
    this.#rest += dt
    while (this.#rest >= STEG) {
      this.#rest -= STEG
      this.#styrningar[0] = !kor ? undefined : this.fjarr?.(m) ?? (this.val.dator ? undefined : this.#styrdon.las(m))
      this.#rikt = m.spelare[0].rikt; this.#lut = m.spelare[0].lut
      m.steg(this.#styrningar)
    }
    const h = m.handelser()
    this.#kam.skift = this.#skift(skede)
    this.#kam.skjut(riktig)
    this.#rita(s, m, h, dt, this.#rest / STEG)
    rorelse.skuggor = gar
    const ljud = this.#ljud
    if (this.#nyar) ljud.smallar(tabla, skede === 'paus' ? 0 : this.#bakom ? 0.6 : 0.8)
    if (m.fas === 'slut') this.#jubel += dt
    if (this.#bakom && this.#jubel > NASTA) { this.#jubel = -1e9; this.#visaBakom() } // en ny match bakom menyn
    if (!kor) return
    ljud.uppdatera(m, h, dt, this.#rest / STEG)
    for (let i = 0; i < h.length; i++) this.#kann(m, h[i])
    visaMatare(m, h, dt)
    if (m.fas !== 'slut' || this.#jubel < JUBEL) return
    visaResultat(m)
    ljud.tyst()
    ljud.paus(true)
    ljud.meny(true)
  }

  /** Det som ska kännas i händerna: handkontrollen och telefonen skakar till. */
  #kann(m: Match, h: Handelse) {
    const jag = m.spelare[0], d = this.#styrdon
    switch (h.typ) {
      case 'traff': if (h.pa === jag.id) d.skaka(h.nersnoad ? 1 : 0.7, h.nersnoad ? 420 : 200); else if (h.av === jag.id) d.skaka(0.3, 80); break
      case 'kast': if (h.av === jag.id) d.skaka(0.1 + 0.1 * h.kraft, 45); break
      case 'murtraff': if (Math.hypot(h.x - jag.x, h.z - jag.z) < 1.6) d.skaka(h.rasade.length ? 0.45 : 0.2, 90); break
      case 'flaggtagen': if (h.av === jag.id) d.skaka(0.6, 200); else if (h.lag === jag.lag) d.skaka(0.4, 260); break
      case 'flaggpoang': if (h.av === jag.id) d.skaka(0.9, 450); break
      case 'varm': if (h.av === jag.id) d.skaka(0.3, 150); break
      case 'slut': d.skaka(0.5, 400)
    }
  }

  /** Kameran först, så att de som är nära den ritas noga. Sedan figurerna, så att bågen och bollarna börjar i handen. */
  #rita(s: Scen, m: Match, h: readonly Handelse[], dt: number, alfa: number) {
    const jag = m.spelare[0], { rikt, lut } = jag, spela = !(this.#bakom && m === this.#match), bak = 1 - alfa
    // Utan det här vrider sig bilden i ryck på en skärm som inte visar precis sextio bilder i sekunden
    if (spela && bak > 0) { jag.rikt = rikt - vinkel(rikt - this.#rikt) * bak; jag.lut = lut - (lut - this.#lut) * bak }
    try {
      if (spela) this.#kam.uppdatera(m, h, dt, alfa)
      else this.#kam.svep(m, dt, alfa)
      s.slag!.uppdatera(m, h, dt, alfa)
      s.folk!.uppdatera(m, h, dt, alfa)
      s.kast!.uppdatera(m, h, dt, alfa)
      s.skylt!.uppdatera(m, h, dt, alfa)
      s.gaster!.uppdatera(m, h, dt, alfa)
    } finally { jag.rikt = rikt; jag.lut = lut }
  }

  /** Hur stor del av bilden arket till vänster täcker: 0 = inget ark, 1 = allt. Samma gränser och mått som .sk-ark och .sk-sida i krig.css. */
  #tackt(skede: string) {
    const { clientWidth: b, clientHeight: h } = this.#v.duk, meny = skede === 'meny'
    if (!meny && skede !== 'paus' && skede !== 'resultat') return 0
    if (b < 900 || h <= 520) return 1
    return (meny ? Math.min(600, Math.max(440, b * 0.38)) : Math.min(540, Math.max(420, b * 0.34))) / b
  }

  /** Var i bilden kameran lägger motivet: 0 = mitten, 1 = högra kanten. Mitt på det arket lämnar fritt, och i menyn mellan arket och topplistan (.sk > .sk-tavla i krig.css, samma mått). */
  #skift(skede: string) {
    const tackt = this.#tackt(skede)
    if (tackt === 1) return 0
    if (skede !== 'meny') return tackt
    const { clientWidth: b } = this.#v.duk, tavla = Math.min(48, Math.max(16, b * 0.026)) + Math.min(390, Math.max(280, b * 0.25))
    return tackt - Math.min(tavla, b * (1 - tackt) * 0.5) / b // är remsan smal får motivet hellre gå in under listan än bakom arket
  }

  // Världen ändras under spelet ---------------------------------------------------------------------------

  /** Sidan bytte mellan dag, vinter, jul och nyår. Fältet och ljuset är andra, så matchen börjar om från menyn. */
  #nyArstid() {
    this.#sattArstid()
    if (lasKrig().skede === 'meny') this.#visaMeny()
    else krig.tillMenyn()
  }

  /** Världen byggdes om i en annan kvalitet. Matchen väntar i paus medan spelets saker byggs om, och spelaren startar den igen när den är beredd. */
  #nyNiva(m: Match) {
    const bakom = this.#bakom, nr = ++this.#omgang, galler = () => nr === this.#omgang && !this.#slut
    this.#match = null
    if (bakom) return this.#visaMeny()
    if (!this.val.dator) krig.paus(ANPASSAR)
    this.#ko = this.#ko.then(async () => {
      await this.#varldenKlar(galler)
      if (!galler()) return
      const v = this.#v, ctx: Sammanhang = { lage: v.lage, nyar: v.nyar, kvalitet: v.kvalitet }
      this.#riv()
      const s = this.#nyScen(ctx)
      s.falt = m.falt
      if (!(await this.#byggScen(s, ctx, m, () => {}, galler))) return
      this.#kam.kapa()
      this.#rita(s, m, INGA, 0, 1)
      await this.#varm([s.slag!.grupp, s.folk!.grupp, s.kast!.grupp, s.skylt!.grupp, s.gaster!.grupp], galler, () => {})
      if (!galler()) return
      this.#match = m
      this.#senast = performance.now()
      if (this.val.dator) return
      krig.paus() // den som tryckt på Fortsätt innan allt var på plats
      krig.pausorsak(KLART)
    }).catch((e) => { if (galler()) this.#stannade(e); else console.error(e) })
  }
}
