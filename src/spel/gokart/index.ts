/**
 * Rallarrallyt som en upplevelse i världen: knyter ihop reglerna, bilden, ljudet, styrningen och rutorna. Se docs/SPEL.md.
 *
 *   spel.oppna(lage)                                                  sidans knapp: rutorna och menyn visas
 *   v.sattUpplevelse(new Gokart({ lamna: () => v.sattUpplevelse(titta) }))
 *
 * `lamna` anropas när spelaren väljer att gå tillbaka till gatan. När upplevelsen byts städar spelet efter sig, så att allt är som förut.
 * Reglerna går i fasta steg (STEG) och bilden ritas mellan två steg, så spelet går lika fort och lika mjukt i alla bildtakter.
 * Skedet (meny, kor, paus, resultat) ägs av lager.ts och läses här varje bild.
 * Banan väljs i menyn (val.bana) och syns också bakom den. De som går utanför gatan behöver världen runt om, som hämtas först då (v.hamtaDel).
 * På nyår (v.nyar) körs samma lopp som i jul, men i djup natt: ljuset i bild/natt.ts och fyrverkerierna i nyar.ts finns bara då.
 */
import type { Group, Mesh, Object3D } from 'three/webgpu'
import { rorelse } from '../../varld/miljo'
import { tabla } from '../../varld/nyar/tabla'
import type { Kvalitet, Lage } from '../../varld/typer'
import type { Upplevelse, Varld } from '../../varld/varld'
import { skapaBana } from './bana'
import { skapaBansaker, type Bansaker } from './bild/bansaker'
import { skapaEffekter, type Effekter } from './bild/effekter'
import { skapaSpelkamera, type Spelkamera } from './bild/kamera'
import { FORARID, skapaKarts, type Karts } from './bild/kart'
import { skapaLossaker } from './bild/lossaker'
import { skapaSiggebild } from './bild/sigge'
import { lasSnodjup } from './bild/snodjup'
import { kopplaMotor, lasSpel, loppval, sattArstid, spel, visaMatare, visaResultat, type Forlopp } from './lager'
import { skapaLjud, type Speljud } from './ljud'
import { skapaLopp } from './lopp'
import { korridor } from './bild/niva'
import { raketplats, skapaNattlopp, type Nattlopp } from './nyar'
import { skapaStyrning, type Styrdon } from './styrning'
import { STEG, type Bana, type BanId, type Bilddel, type Handelse, type Lopp, type Loppval, type Styrning } from './typer'

export interface GokartVal {
  /** Spelaren vill tillbaka till gatan: byt upplevelse. */
  lamna(): void
  /** Datorn kör spelarens kart. För provbilder. */
  dator?: boolean
}

/** Det som finns i scenen. Banans saker hör till en bana, resten till en nivå och en årstid. */
interface Scen { lage: Lage; nyar: boolean; kvalitet: Kvalitet; bana: Bana | null; saker: Bansaker | null; losa: (Bilddel & { grupp: Group }) | null; karts: Karts | null; eff: Effekter | null; sigge: (Bilddel & { grupp: Group }) | null; /** Bara på nyår. */ natt: (Bilddel & { grupp: Group }) | null }

const MEST = 0.25 //      sekunder per bild som mest. Går bilden trögare än så saktar spelet in i stället för att hoppa
/** Kommer ingen ny bild på så många sekunder tystnar motorn, och sedan blir det paus. Gäller mot datorns egen takt, så att en långsam dator ändå får köra. */
const TYST = 0.7, STOPP = 2.5
/** På nyår väntar resultatet tills saluten har brunnit ut, sekunder efter den egna målgången. Annars täcker arket den, och på en telefon stannar hela världen. */
const SALUT = 6
/** Så länge ska en ny bana ha varit vald i menyn innan den ställs upp bakom den, ms. Den som bläddrar förbi ska inte behöva vänta på den. */
const STILLA = 500
/** Banorna som går utanför gatan. */
const behoverTrakten = (id: BanId) => id !== 'gatan'
const STANNADE = 'Något gick fel, så loppet avbröts. Försök igen.', INGENBANA = 'Banan gick inte att visa. Kontrollera nätet och försök igen.'
const ANPASSAR = 'Bilden anpassas till din dator. Det tar en liten stund.', KLART = 'Nu är bilden klar. Fortsätt när du vill.'
const INGA: readonly Handelse[] = [], TOMMA: Record<number, Styrning> = {}

/** Släpper fram en bild. Klockan behövs när fliken är gömd, då kommer inga bildrutor. */
const bildruta = () => new Promise<void>((r) => { const t = setTimeout(r, 400); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r) }) })

/** Nattloppets ljus hämtas först när det är nyår. */
const nattljus = async (...a: Parameters<typeof import('./bild/natt').skapaNattljus>) => (await import('./bild/natt')).skapaNattljus(...a)

/** Vem som sitter i spökets kart. null = inget spöke. */
const spokforare = (val: Loppval) => (val.lage === 'tid' ? val.spoke?.forare ?? val.forare : null)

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
  #nyar = false
  /** Loppets egna fyrverkerier. Bara på nyår. */
  #natt: Nattlopp | null = null
  #styrningar: Record<number, Styrning> = {}
  #vakt = 0
  /** När den senaste bilden kom (ms), och hur långt det brukar vara mellan dem (s). */
  #senast = 0
  #takt = 0.02
  #tystad = false
  /** Bilden står still därför att menyn täcker den. */
  #vilar = false
  /** Livet på gatan som fått veta att spelet pågår. Byggs världen om är det ett nytt. */
  #liv: Varld['liv'] = null
  /** Går banan utanför gatan håller sig djur och åskådare borta från den där också. */
  #korridor: { bana: BanId; till: ReturnType<typeof korridor> } | null = null
  /** Banan som står uppställd, eller är på väg. Och den som är vald i menyn, sedan när (ms). */
  #bana: BanId = 'gatan'
  #vald: { id: BanId; sedan: number } = { id: 'gatan', sedan: 0 }

  constructor(private val: GokartVal) {}

  // För verktyg/spelfoto.mjs
  /** Spelarens lopp, när det är uppställt. */
  get lopp() { return this.#bakom ? null : this.#lopp }
  /** Loppet bakom menyn rullar. */
  get bakom() { return this.#bakom && !!this.#lopp }
  /** Banan som körs just nu, också bakom menyn. */
  get bana() { return this.#lopp?.bana ?? null }
  /** Tvingar kameran bakåt. null = knappen bestämmer. */
  bakat: boolean | null = null

  starta(v: Varld) {
    this.#v = v
    this.#sagLiv()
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
    this.#sattArstid()
    this.#loss = kopplaMotor({
      starta: (val, forlopp) => {
        ljud.starta()
        ljud.klick('kor')
        // Går det inte står menyn kvar med besked, och då ska det köras bakom den igen
        return this.#stall(val, this.val.dator === true, forlopp).catch((e) => { if (!this.#slut && !this.#lopp) this.#visaBakom(); throw e })
      },
      paus: () => {
        ljud.paus(true)
        rorelse.skuggor = false
        if (!this.#natt) return
        this.#natt.vila()
        ljud.smallar(tabla, 0) // på en telefon kommer inga fler bilder som kan sänka det
      },
      fortsatt: () => { this.#vakna(); ljud.paus(false) },
      tillMenyn: () => this.#visaMeny(),
      avsluta: () => {
        this.#omgang++ // det som håller på att byggas behövs inte längre
        this.val.lamna()
      },
      ljud: (pa) => { ljud.pa = pa },
      hoppaOver: () => { if (this.#lopp?.fas === 'inflygning') this.#lopp.hoppaOver() }
    })
    // Byggs världen om mitt i ett lopp kommer inga bilder alls: då får inte motorn brumma vidare och tangenterna hänga kvar
    this.#vakt = window.setInterval(() => this.#vaka(), 250)
    v.duk.addEventListener('webglcontextlost', () => { spel.paus(); ljud.tyst(); spel.borta(true) }, { signal: this.#av.signal })
    // Esc ur helskärm når aldrig fram som tangent, men den som trycker på Esc vill ha paus
    let helt = !!document.fullscreenElement
    document.addEventListener('fullscreenchange', () => { const nu = !!document.fullscreenElement; if (helt && !nu) spel.paus(); helt = nu }, { signal: this.#av.signal })
    this.#visaMeny()
  }

  stoppa() {
    this.#slut = true
    this.#omgang++
    clearInterval(this.#vakt)
    tabla.flytta = null
    this.#v.liv?.lopp(false)
    this.#vakna()
    this.#lasNiva(false)
    this.#av.abort()
    this.#loss()
    this.#lopp = null
    this.#natt?.avbryt()
    this.#styrdon.kasta()
    this.#ljud.kasta()
    this.#kam.kasta()
    this.#riv()
    rorelse.skuggor = rorelse.langbana = false
    this.#v.duk.style.cursor = this.#v.duk.style.touchAction = ''
  }

  #sattArstid() {
    const v = this.#v
    sattArstid((this.#arstid = v.lage), (this.#nyar = v.nyar))
    this.#natt?.avbryt()
    this.#natt = v.nyar ? skapaNattlopp(tabla, ({ val }) => lasSpel().rekord[val.bana ?? 'gatan'][val.arstid].lopp[val.svarighet]?.tid ?? null) : null
  }

  /** Sigge kan inte vara på två ställen, och bilarna och hjullastaren får vänta: gatan är vår så länge spelet är öppet. */
  #sagLiv(bana?: Bana) {
    const { liv } = this.#v, forut = this.#korridor
    if (bana) this.#korridor = bana.korsar ? (this.#korridor?.bana === bana.id ? this.#korridor : { bana: bana.id, till: korridor(bana) }) : null
    if (liv === this.#liv && forut === this.#korridor) return
    this.#liv = liv
    liv?.lopp(true, this.#korridor?.till)
  }

  // Ställa upp ------------------------------------------------------------------------------------------

  /** Bakom menyn kör sex datorförare runt på banan, och kameran glider över gatan. Den gamla bilden ligger kvar som ett lock tills allt är på plats. */
  #visaMeny() {
    const ljud = this.#ljud
    ljud.tyst()
    ljud.paus(false)
    ljud.arstid = this.#v.lage
    ljud.meny(true)
    this.#visaBakom()
  }

  #visaBakom() {
    const id = (this.#bana = lasSpel().val.bana), v = this.#v
    const visa = () => {
      if (this.#slut || lasSpel().skede !== 'meny' || lasSpel().val.bana !== id) return
      return v.overtona(() => {
        if (this.#slut || lasSpel().skede !== 'meny') return
        return this.#stall({ ...loppval(), lage: 'lopp', svarighet: 'lagom', varv: 999, spoke: null }, true, () => {}, true)
      }, 0.7)
    }
    // Medan världen runt om hämtas kör de vidare på banan som redan syns. Går det inte får de fortsätta där
    ;(behoverTrakten(id) ? v.hamtaDel('trakten').then(visa) : Promise.resolve(visa())).catch((e) => {
      console.error('Loppet bakom menyn gick inte att visa:', e)
      if (!this.#slut) spel.sagFel(INGENBANA)
    })
  }

  /** Byts banan i menyn ställs den nya upp när valet har legat still en stund. Täcker menyn hela bilden får det vänta tills loppet startar. */
  #foljValet() {
    const { skede, val } = lasSpel(), nu = performance.now()
    if (val.bana !== this.#vald.id) this.#vald = { id: val.bana, sedan: nu }
    if (skede === 'meny' && val.bana !== this.#bana && nu - this.#vald.sedan >= STILLA && this.#tackt(skede) < 1) this.#visaBakom()
  }

  /** Bygger det som saknas och ställer kartarna på startplatserna. Ett nytt anrop avbryter det förra. */
  #stall(val: Loppval, dator: boolean, forlopp: Forlopp, bakom = false) {
    const nr = ++this.#omgang, galler = () => nr === this.#omgang && !this.#slut
    this.#bana = val.bana ?? 'gatan'
    this.#lopp = null
    this.#natt?.avbryt() // saluten hör till loppet som lämnas
    this.#vakna()
    const p = this.#ko.then(() => (galler() ? this.#bygg(val, dator, forlopp, bakom, galler) : undefined))
    this.#ko = p.catch(() => {})
    return p
  }

  async #bygg(val: Loppval, dator: boolean, forlopp: Forlopp, bakom: boolean, galler: () => boolean) {
    const v = this.#v, ctx = { lage: v.lage, nyar: v.nyar, kvalitet: v.kvalitet }
    forlopp(0.04, 'Mäter upp gatan')
    await bildruta()
    if (!galler()) return
    if (this.#scen && (this.#scen.lage !== ctx.lage || this.#scen.nyar !== ctx.nyar || this.#scen.kvalitet !== ctx.kvalitet)) this.#riv()
    const id = val.bana ?? 'gatan'
    if (behoverTrakten(id)) {
      forlopp(0.06, 'Hämtar gatorna runt om')
      await v.hamtaDel('trakten')
      if (!galler()) return
    }
    // Reglerna följer världen man ser, även om sidan hinner före med att byta årstid i menyn
    const bana = skapaBana(ctx.lage, val.lage, ctx.nyar, id)
    if (this.#scen?.bana?.id !== id) lasSnodjup(ctx.lage === 'jul' ? v.scen : null, bana)
    tabla.flytta = ctx.nyar && bana.korsar ? raketplats(bana) : null
    rorelse.langbana = behoverTrakten(id)
    this.#sagLiv(bana)
    const s = (this.#scen ??= { ...ctx, bana: null, saker: null, losa: null, karts: null, eff: null, sigge: null, natt: null }), lopp = skapaLopp({ ...val, arstid: ctx.lage }, bana, { dator })
    if (bakom) for (let t = 0; t < 26; t += STEG) lopp.steg(TOMMA) // förbi starten, så att de hunnit sprida ut sig
    // Alla sex kartar finns alltid, i loppets ordning. De som inte är med i loppet göms.
    const falt = lopp.karts.map((k) => k.forare), lista = [...falt, ...FORARID.filter((f) => !falt.includes(f))]

    forlopp(0.2, 'Ställer fram konerna')
    await bildruta()
    if (!galler()) return
    if (s.bana !== bana) {
      s.saker?.kasta()
      s.losa?.kasta()
      s.natt?.kasta()
      s.natt = null
      s.saker = skapaBansaker(bana, ctx, v.kamera)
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
    s.karts.sattSpoke(spokforare(val))
    s.eff ??= skapaEffekter({ kvalitet: ctx.kvalitet, arstid: ctx.lage, kamera: v.kamera, spelare: 0 })
    s.eff.rensa()
    if (!s.sigge) {
      const sigge = await this.#siggebild(ctx)
      if (!galler() || this.#scen !== s) return sigge?.kasta()
      s.sigge = sigge
    }

    if (ctx.nyar && !s.natt) {
      forlopp(0.55, 'Tänder marschallerna')
      const natt = await nattljus(bana, ctx, s.karts, v.kamera)
      if (!galler() || this.#scen !== s) return natt.kasta()
      s.natt = natt
    }

    forlopp(0.6, 'Pumpar däcken')
    this.#kam.kapa()
    this.#rita(s, lopp, INGA, 0, 1)
    // Även sådant som ett avbrutet försök hann bygga
    await this.#varm([s.saker!, s.losa!, s.karts, s.eff, s.sigge, s.natt].flatMap((d) => (d && !d.grupp.parent ? [d.grupp] : [])), galler, (a) => forlopp(0.6 + 0.4 * a, a < 0.5 ? 'Pumpar däcken' : 'Knyter hjälmarna'))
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
    this.#lasNiva(!bakom)
    this.#senast = performance.now()
    this.uppdatera(0)
  }

  /**
   * Lägger nya saker i scenen så att deras shaders är färdiga innan någon kör. Först byggs de
   * i bakgrunden, sedan visas några material i taget bakom rutan.
   */
  async #varm(nya: Object3D[], galler: () => boolean, forlopp: (andel: number) => void) {
    const v = this.#v, alla: Mesh[] = []
    for (const g of nya) g.traverse((o) => { if ((o as Mesh).material) alla.push(o as Mesh) })
    if (!alla.length) return forlopp(1)
    nya.forEach((g) => { g.visible = false })
    v.scen.add(...nya)
    await v.varm(nya).catch((e) => console.error(e))
    const spar = alla.map((o) => [o.layers.mask, o.frustumCulled] as const), material = [...new Set(alla.map((o) => o.material))], taget = 8
    alla.forEach((o) => { o.layers.mask = 0; o.frustumCulled = false })
    nya.forEach((g) => { g.visible = true })
    try {
      for (let i = 0; i < material.length && galler(); i += taget) {
        const nu = new Set(material.slice(i, i + taget))
        alla.forEach((o, k) => { if (nu.has(o.material)) o.layers.mask = spar[k][0] })
        forlopp(i / material.length)
        await bildruta()
      }
    } finally {
      alla.forEach((o, k) => { o.layers.mask = spar[k][0]; o.frustumCulled = spar[k][1] })
      if (!galler()) for (const g of nya) g.removeFromParent() // värms på nytt nästa gång
    }
  }

  /** Utan bilden av honom går det ändå att köra, men då syns bara ringen. */
  #siggebild(ctx: { lage: Lage; kvalitet: Kvalitet }) { return skapaSiggebild(ctx, this.#v.kamera).catch((e) => { console.error('Sigge gick inte att visa:', e); return null }) }

  #riv() {
    const s = this.#scen
    this.#scen = null
    for (const d of [s?.natt, s?.saker, s?.losa, s?.karts, s?.eff, s?.sigge]) {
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
      if (lasSpel().skede === 'kor') this.#ljud.paus(false)
    }
    try {
      if (v.lage !== this.#arstid || v.nyar !== this.#nyar) this.#nyArstid()
      const l = this.#lopp, s = this.#scen
      if (!l || !s) return
      if (s.kvalitet !== v.kvalitet) return this.#nyNiva(l)
      this.#steg(l, s, Math.min(MEST, dt))
      this.#kanskeVila()
    } catch (e) {
      this.#stannade(e)
    }
  }

  /**
   * Går något sönder mitt i ett lopp kommer menyn fram med besked, och det som ritades byggs nytt. Händer det bakom menyn står gatan stilla där:
   * annars skulle samma fel komma om och om igen.
   */
  #stannade(e: unknown) {
    console.error('Spelet stannade:', e)
    const bakom = this.#bakom
    this.#lopp = null
    this.#omgang++
    this.#riv()
    this.#lasNiva(false)
    if (!bakom) spel.tillMenyn()
    spel.sagFel(STANNADE)
  }

  /** Säger till världens automatik att inte byta kvalitet av sig själv under ett lopp. Byts den ändå blir det paus, se `#vaka`. */
  #lasNiva(pa: boolean) { this.#v.lasNiva = pa }

  /** På en telefon täcker menyn, pausen och resultatet hela bilden. Då ritas den inte, så att telefonen får vila. */
  #kanskeVila() {
    if (this.#tackt(lasSpel().skede) !== 1) return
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
    const { skede } = lasSpel()
    this.#sagLiv()
    this.#foljValet()
    if (this.#vilar && (this.#tackt(skede) < 1 || this.#v.lage !== this.#arstid || this.#v.nyar !== this.#nyar)) this.#vakna() // telefonen vreds, eller sidan bytte årstid
    if (skede !== 'kor' || !this.#lopp || this.val.dator) return
    if (this.#scen && this.#scen.kvalitet !== this.#v.kvalitet) return spel.paus(ANPASSAR)
    const tyst = (performance.now() - this.#senast) / 1000
    if (tyst > Math.max(STOPP, this.#takt * 4)) spel.paus()
    else if (tyst > Math.max(TYST, this.#takt * 3) && !this.#tystad) { this.#tystad = true; this.#ljud.paus(true) }
  }

  #steg(l: Lopp, s: Scen, riktig: number) {
    let dt = riktig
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
    this.#kam.skjut(riktig)
    if (kor) this.#natt?.handelser(l, h)
    this.#kam.himmel = this.#natt?.mot ?? null
    this.#rita(s, l, h, dt, this.#rest / STEG)
    rorelse.skuggor = gar
    const ljud = this.#ljud
    // Den egna saluten får höras lika starkt som motorn. Annars ligger smällarna under den
    if (this.#natt) ljud.smallar(tabla, skede === 'paus' ? 0 : this.#bakom ? 0.6 : kor && this.#natt.mot ? 1.7 : 1)
    if (!kor) return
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
    if (l.fas !== 'slut' || (this.#natt && jag.mal !== null && l.tid - jag.mal < SALUT)) return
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
    s.sigge?.uppdatera(l, h, dt, alfa)
    s.natt?.uppdatera(l, h, dt, alfa)
  }

  /** Hur stor del av bilden arket till vänster täcker: 0 = inget ark, 1 = allt. Samma gränser och mått som .rr-ark i spel.css. */
  #tackt(skede: string) {
    const { clientWidth: b, clientHeight: h } = this.#v.duk, paus = skede === 'paus'
    if (!paus && skede !== 'meny' && skede !== 'resultat') return 0
    if (b < 900 || h <= 520) return 1
    return (paus ? Math.min(540, Math.max(430, b * 0.34)) : Math.min(752, Math.max(560, b / 2))) / b
  }

  /** Var i bilden kameran lägger motivet: 0 = mitten, 1 = högra kanten. Mitt på det arket lämnar fritt, och i menyn mellan arket och topplistan (.rr > .rr-tavla i spel.css, samma mått). */
  #skift(skede: string) {
    const tackt = this.#tackt(skede)
    if (tackt === 1) return 0
    if (skede !== 'meny') return tackt
    const { clientWidth: b, clientHeight: h } = this.#v.duk, fritt = b * (1 - tackt), kant = Math.min(44, Math.max(14, b * 0.024))
    const text = Math.min(21, Math.max(15.5, Math.min(h * 0.021, (fritt - 2 * kant) / 18))), tavla = kant + Math.min(fritt - 2 * kant, Math.max(18 * text, fritt * 0.4), 22 * text)
    return tackt - Math.min(tavla, fritt * 0.5) / b // är remsan smal får motivet hellre gå in under listan än bakom arket
  }

  // Världen ändras under spelet ---------------------------------------------------------------------------

  /** Sidan bytte mellan dag, jul och nyår. Greppet, banan eller ljuset är andra, så loppet börjar om från menyn. */
  #nyArstid() {
    this.#sattArstid()
    if (lasSpel().skede === 'meny') this.#visaMeny()
    else spel.tillMenyn()
  }

  /** Världen byggdes om i en annan kvalitet. Loppet väntar i paus medan spelets saker byggs om, och spelaren startar det igen när den är beredd. */
  #nyNiva(l: Lopp) {
    const bakom = this.#bakom, nr = ++this.#omgang, galler = () => nr === this.#omgang && !this.#slut
    this.#lopp = null
    if (bakom) return this.#visaMeny()
    if (!this.val.dator) spel.paus(ANPASSAR)
    this.#ko = this.#ko.then(async () => {
      if (!galler()) return
      const v = this.#v, ctx = { lage: v.lage, nyar: v.nyar, kvalitet: v.kvalitet }
      this.#riv()
      lasSnodjup(ctx.lage === 'jul' ? v.scen : null, l.bana)
      const falt = l.karts.map((k) => k.forare), karts = await skapaKarts([...falt, ...FORARID.filter((f) => !falt.includes(f))], ctx, { spelare: 0, spoke: spokforare(l.val) ?? undefined })
      const sigge = await this.#siggebild(ctx)
      const natt = ctx.nyar ? await nattljus(l.bana, ctx, karts, v.kamera) : null
      if (!galler()) { sigge?.kasta(); natt?.kasta(); return karts.kasta() }
      const s: Scen = (this.#scen = { ...ctx, bana: l.bana, karts, saker: skapaBansaker(l.bana, ctx, v.kamera), losa: skapaLossaker(l.bana, ctx), eff: skapaEffekter({ kvalitet: ctx.kvalitet, arstid: ctx.lage, kamera: v.kamera, spelare: 0 }), sigge, natt })
      this.#rita(s, l, INGA, 0, 1)
      await this.#varm([karts.grupp, s.saker!.grupp, s.losa!.grupp, s.eff!.grupp, ...(sigge ? [sigge.grupp] : []), ...(natt ? [natt.grupp] : [])], galler, () => {})
      if (!galler()) return
      this.#lopp = l
      this.#senast = performance.now()
      if (this.val.dator) return
      spel.paus() // den som tryckt på Fortsätt innan allt var på plats
      spel.pausorsak(KLART)
    }).catch((e) => { if (galler()) this.#stannade(e); else console.error(e) })
  }
}
