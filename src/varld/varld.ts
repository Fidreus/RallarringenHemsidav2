/**
 * Sätter ihop hela världen: renderare, scen, ljus, delar och bildkedja. Känner inte till gränssnittet.
 * Det som händer i världen (titta runt, senare bilspel) är en `Upplevelse` som styr kameran.
 */
import { Mesh, PerspectiveCamera, Quaternion, Scene, Vector3, WebGPURenderer, type Light, type Material, type Object3D } from 'three/webgpu'
import { DynamicLighting } from 'three/addons/lighting/DynamicLighting.js'
import { andrum, byggIBakgrunden } from './andrum'
import { skapaBilar } from './bilar'
import { GATUDELAR } from './gata'
import { skapaSkymd, type Skymd } from './gata/skymd'
import { skapaGrannar } from './grannar'
import { skapaHus66 } from './hus'
import { skapaJul } from './jul'
import { skapaBild, skapaLjus } from './ljus'
import { skapaLiv } from './liv'
import type { Liv } from './liv/typer'
import { skapaMark } from './mark'
import { sattMiljo, SKUGGLAGER, uMidnatt, uNatt, uSno, uTid } from './miljo'
import { tabla } from './nyar/tabla'
import { skapaOppningar } from './oppningar'
import { alltLaddat, foljFiler, halvaTexturer, julenVantar, talamod } from './texturer'
import type { Del, Kvalitet, Lage, Sammanhang } from './typer'
import { skapaVaxter } from './vaxter'

/**
 * Ett sätt att vara i världen. Bara en är igång åt gången. Ett bilspel blir en ny klass med samma tre metoder:
 * den lägger sina egna föremål i `v.scen`, läser tangenter från `v.duk` och flyttar `v.kamera`.
 */
export interface Upplevelse {
  starta(v: Varld): void
  /** Körs före varje bild. dt = sekunder sedan förra bilden. */
  uppdatera(dt: number, tid: number): void
  stoppa(): void
}

export interface VarldVal {
  /** Elementet som duken läggs i. Duken fyller det alltid. */
  behallare: HTMLElement
  lage: Lage
  nyar?: boolean
  /** Vinter: jul utan tomten och hans nissar. */
  vinter?: boolean
  kvalitet: Kvalitet
  /** Låter världen sänka bildens täthet och kvalitet om den går trögt. */
  automatik?: boolean
  /** Fast pixeltäthet, för fotoverktyget. */
  tathet?: number
  webgpu?: boolean
  /** Första bildens kamera. Behövs för att bygga skuggor och shaders innan något visas. */
  stallKamera?(k: PerspectiveCamera): void
  forlopp?(andel: number, vad: string): void
  /** Grafikkretsen släppte taget. Världen står stilla tills den byggs om. */
  forlorad?(orsak: string): void
  /** En ombyggnad gick fel. Världen står stilla tills den byggs om från början. */
  misslyckad?(fel: unknown): void
  /** Nyår gick inte att hämta, så världen visar jul eller dag i stället (`lage`). Det som bett om nyår får ställa om sig. */
  uteblev?(lage: Lage, vinter: boolean): void
  /** Anropas när ombyggnaden till en ny nivå börjar (klar = false) och när den är färdig. */
  kvalitetAndrad?(k: Kvalitet, klar: boolean): void
  /** Får gatorna runt om hämtas av sig själva, en stund efter att allt annat är klart? Annars kommer de när någon ber om dem (`hamtaDel`). */
  runtom?(): boolean
}

const DELAR: { id: string; vad: string; skapa(ctx: Sammanhang): Del | Promise<Del> }[] = [
  { id: 'mark', vad: 'Lägger gatan', skapa: skapaMark },
  { id: 'hus', vad: 'Bygger huset', skapa: skapaHus66 },
  { id: 'oppningar', vad: 'Sätter in fönster och dörrar', skapa: skapaOppningar },
  { id: 'grannar', vad: 'Bygger grannhusen', skapa: skapaGrannar },
  { id: 'vaxter', vad: 'Planterar', skapa: skapaVaxter },
  { id: 'bilar', vad: 'Ställer fram bilarna', skapa: skapaBilar },
  { id: 'jul', vad: 'Tar fram julsakerna', skapa: skapaJul },
  // Resten av gatan sist: provbiten är det man ser först
  ...GATUDELAR,
  // Sist av allt: de som rör sig ställs på marken, och den ska finnas
  { id: 'liv', vad: 'Släpper ut katterna', skapa: skapaLiv }
]
/** Bara på nyår, och hämtas först då. */
const NYAR = { id: 'nyar', vad: 'Ställer fram raketerna', skapa: async (ctx: Sammanhang) => (await import('./nyar')).skapaNyar(ctx) }
/** Gatorna, husen och träden runt om. Behövs inte för första bilden, så den hämtas när någon frågar efter den. */
const TRAKTEN = { id: 'trakten', vad: 'Bygger gatorna runt om', skapa: async (ctx: Sammanhang) => (await import('./trakten')).skapaTrakten(ctx) }

/** Högsta täthet per nivå, och så många bildpunkter som mest: annars blir en stor skärm mycket tyngre än en liten. */
const TATHET: Record<Kvalitet, number> = { lag: 1, mellan: 1.5, hog: 2 }
const PUNKTER: Record<Kvalitet, number> = { lag: 1.4e6, mellan: 3e6, hog: 5e6 }
/** Kantutjämning när scenen ritas direkt. Bildkedjan på de högre nivåerna sköter sin egen. */
const KANTPROV: Record<Kvalitet, number> = { lag: 4, mellan: 0, hog: 0 }
const SEG = 26 //        ms per bild: över detta sänks något
const VALDIGT_SEG = 90
const LUGN = 16 //       så många mätningar i rad (en och en halv sekund styck) ska flyta innan tätheten provas uppåt igen
const VILA = 13 //       sekunder efter start innan resten av materialen byggs: då har den första åkningen landat
/**
 * Så lugn ska kameran vara, i meter och radianer i sekunden: när något byggs i bakgrunden, när trakten tonas in sedd högt uppifrån, och nere på gatan.
 * Över hela gatan glider den i 5 m/s och svänger 0,08 rad/s som mest, på väg till ett hus i 30 och 0,5.
 */
const KAMERARO = { bygga: [7, 0.12], glid: [7, 0.03], still: [0.7, 0.015] } as const
const HOGT = 20, NARA_NOG = 110 // meter över marken, och så nära att inget byts när trakten kommer

const vanta = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000))
const mjuk = (t: number) => t * t * (3 - 2 * t)

export function harWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch { return false }
}

export class Varld {
  readonly scen = new Scene()
  readonly kamera = new PerspectiveCamera(45, 1, 0.1, 600)
  /** Delar som inte gick att bygga eller som slutat fungera. */
  readonly fel: { del: string; fel: unknown }[] = []
  /** Hur lång tid bygget tog, ms per steg. */
  readonly tider: Record<string, number> = {}
  lage: Lage
  nyar: boolean
  vinter: boolean
  kvalitet: Kvalitet
  /** Sant medan något pågår som inte får avbrytas, till exempel ett lopp. Då sänker automatiken bara tätheten. */
  lasNiva = false

  #r: WebGPURenderer
  #val: VarldVal
  #delar: { id: string; del: Del }[] = []
  #ljus: ReturnType<typeof skapaLjus> | null = null
  #skymd: Skymd | null = null
  #kedja: ReturnType<typeof skapaBild> | null = null
  #upplevelse: Upplevelse | null = null
  #slojan = document.createElement('canvas') // ögonblicksbild som tonas bort vid lägesbyte
  #ko: Promise<void> = Promise.resolve()
  #storlek = new ResizeObserver(() => this.#anpassa())
  #miljo: { t: number; fran: [number, number, number]; till: [number, number, number] } | null = null
  #byten = 0 // kvalitetsbyten som pågår eller står på tur
  #redo = false // renderaren är igång
  #gar = false
  #borta = false
  #kastad = false
  #forra = 0
  #snitt = 0 // ms per bild, utjämnat
  #tid = 0
  #andel = 1 // av högsta tätheten
  #matning: { bort: number; tider: number[] } | null = null
  #forsta: { mitt: number; andel: number } | null = null // läget innan något sänktes
  #godkand = false
  #skjuten = false // bilden är för tung, men världen byggs om först när loppet eller nedräkningen är slut
  #sega = 0
  #lugna = 0
  #prov: { andel: number; kvar: number } | null = null // en höjning som inte är godkänd än, och vart den går tillbaka
  #hojningar = 2
  #bygge = 0
  #resten: Promise<void> | null = null // det gömda lägets material
  #nyarets: Promise<void> | null = null // raketerna, stjärnorna och de som bara är ute på nyår är på väg
  #medTrakten = false // någon har bett om den: byggs världen om ska den med
  #trakten: Promise<void> | null = null // på väg
  #bradska = false // någon väntar på den. Annars byggs den i små bitar medan kameran är lugn
  #oga = { p: new Vector3(), q: new Quaternion(), bygga: 0, glid: 0, still: 0 } // var kameran var, och hur många sekunder den varit så lugn
  #kolangd = 0
  #kalla: Object3D[] = [] // det av nyårets som ingen byggt shaders för än
  #sista: Promise<void> | null = null // det senaste lägesbytet som någon bett om
  #angra = () => {} // väcker bytet som väntar på nyårets filer
  #sen = 0

  private constructor(val: VarldVal) {
    this.#val = val
    this.lage = val.lage
    this.nyar = val.lage === 'jul' && !!val.nyar
    this.vinter = val.lage === 'jul' && !this.nyar && !!val.vinter
    sattMiljo({ nissar: this.vinter ? 0 : 1 })
    this.kvalitet = val.kvalitet
    this.#r = new WebGPURenderer({ samples: KANTPROV[val.kvalitet], forceWebGL: !val.webgpu, powerPreference: 'high-performance' })
  }

  static async skapa(val: VarldVal): Promise<Varld> {
    const v = new Varld(val)
    try { await v.#starta() } catch (e) { v.kasta(); throw e }
    return v
  }

  get duk() { return this.#r.domElement }
  /** Djuren, nissarna, bilarna och tomten. null tills delen är byggd. */
  get liv() { return (this.#delar.find((d) => d.id === 'liv')?.del as Liv | undefined) ?? null }
  get upplevelse() { return this.#upplevelse }

  async #starta() {
    const { behallare } = this.#val, r = this.#r
    this.#val.forlopp?.(0.01, 'Startar grafiken')
    await r.init()
    this.#redo = true
    if (this.#kastad) return
    // Lamporna blir data i stället för kod: kortare shaders, och en lampa till bygger inte om alla material.
    r.lighting = new DynamicLighting({ maxPointLights: 8, maxSpotLights: 8 })
    const standard = r.onDeviceLost
    r.onDeviceLost = (info) => {
      standard.call(r, info)
      if (this.#kastad) return
      this.#borta = true
      this.stopp()
      this.#val.forlorad?.(info.message ?? '')
    }
    this.#slojan.setAttribute('aria-hidden', 'true')
    for (const c of [this.duk, this.#slojan]) c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
    Object.assign(this.#slojan.style, { pointerEvents: 'none', visibility: 'hidden' })
    behallare.append(this.duk, this.#slojan)
    this.#anpassa()
    this.#val.stallKamera?.(this.kamera)
    await this.#bygg()
    if (this.#kastad) return
    if (this.#borta) throw new Error('Grafiken försvann medan världen byggdes.')
    this.#storlek.observe(behallare)
    document.addEventListener('visibilitychange', this.#synlighet)
  }

  // Bygga och riva --------------------------------------------------------------------------------

  async #bygg() {
    const { forlopp } = this.#val, ctx: Sammanhang = { lage: this.lage, kvalitet: this.kvalitet, nyar: this.nyar, vinter: this.vinter }, nr = ++this.#bygge, DELARNA = [...DELAR, ...(this.#medTrakten ? [TRAKTEN] : []), ...(this.nyar ? [NYAR] : [])]
    const galler = () => !this.#kastad && nr === this.#bygge
    // Andelar av väntan: delarna 35 %, filerna 35 %, shaders 30 %.
    const del = { bygg: 0, filer: 0, shaders: 0 }
    let vad = 'Hämtar ljuset', hogst = 0
    const visa = () => { hogst = Math.max(hogst, 0.03 + 0.32 * del.bygg + 0.35 * del.filer * (0.3 + 0.7 * del.bygg) + 0.3 * del.shaders); forlopp?.(Math.min(1, hogst), vad) }
    halvaTexturer(this.kvalitet === 'lag')
    julenVantar(this.lage === 'dag')
    foljFiler((andel) => { del.filer = andel; visa() })
    visa()
    const ljus = (this.#ljus = skapaLjus(ctx, this.scen, this.#r))
    this.scen.add(ljus.grupp)
    this.#delar = [{ id: 'ljus', del: ljus }]
    const pagar: Promise<void>[] = []
    let klara = 0, gatan = Promise.resolve()
    for (const d of DELARNA) {
      vad = d.vad
      visa()
      await andrum()
      if (!galler()) return
      const t = performance.now()
      const forst = d === TRAKTEN ? gatan : null // fortsätter gatans mark, så den måste vara klar
      pagar.push((async () => { await forst; return d.skapa(ctx) })().then((nytt) => {
        if (!galler() || this.#delar.some((e) => e.id === d.id)) return nytt.kasta()
        this.tider[d.id] = Math.round(performance.now() - t)
        nytt.grupp.name ||= d.id
        if (ctx.lage !== this.lage) nytt.sattLage?.(this.lage)
        if (!!ctx.nyar !== this.nyar) nytt.sattNyar?.(this.nyar)
        if (!!ctx.vinter !== this.vinter) nytt.sattVinter?.(this.vinter)
        this.scen.add(nytt.grupp)
        this.#delar.push({ id: d.id, del: nytt })
        nytt.fram?.()
        if (d.id === 'hus') ljus.skuggaLampor(nytt.grupp)
        ljus.ritaOmSkuggor()
      }).catch((e) => this.#notera(d.id, e)).then(() => { del.bygg = ++klara / DELARNA.length; visa() }))
      if (d.id === 'gatumark') gatan = pagar[pagar.length - 1]
    }
    // En del vars filer aldrig kommer fram får inte stoppa de andra. Den ställs på plats om den dyker upp senare.
    await talamod(Promise.all(pagar))
    if (!galler()) return
    vad = 'Hämtar material'
    visa()
    this.#kedja = skapaBild(this.#r, this.scen, this.kamera, ctx)
    let t = performance.now()
    await alltLaddat()
    foljFiler(null)
    if (!galler()) return
    this.tider.filer = Math.round(performance.now() - t)
    del.filer = 1
    if (this.nyar) {
      // Letar upp fönstren i husen, så de måste stå här. Kom raketerna inte fram i första försöket provas de en gång till
      try { await this.#hamtaNyar() } catch { if (galler()) this.#blirJul() }
      if (!galler()) return
    }
    this.#kalla = [] // allt som finns nu byggs härnäst eller av #varmResten
    t = performance.now()
    await this.#varmUpp((a) => { del.shaders = a; vad = a < 0.35 ? 'Tänder ljuset' : a < 0.7 ? 'Målar fasaden' : 'Putsar bilarna'; visa() })
    if (!galler()) return
    this.tider.shaders = Math.round(performance.now() - t)
    this.#skymd = skapaSkymd(this.#delar)
    vad = 'Klart'
    del.shaders = 1
    visa()
  }

  #riv() {
    this.#bygge++
    clearTimeout(this.#sen)
    this.#resten = this.#nyarets = null
    this.#kalla = []
    this.#kedja?.kasta()
    this.#kedja = null
    for (const { id, del } of this.#delar) {
      del.grupp.removeFromParent()
      try { del.kasta() } catch (e) { this.#notera(id, e) }
    }
    this.#delar = []
    this.#ljus = null
    this.#skymd = null
  }

  #notera(del: string, fel: unknown) {
    this.fel.push({ del, fel })
    console.error(`Delen "${del}" fungerar inte:`, fel)
  }

  /** Allt med material, sorterat efter material: det som syns nu, eller det som är gömt (det andra lägets saker). */
  #foremal(gomda: boolean) {
    const ut = new Map<Material, Object3D[]>()
    const ga = (o: Object3D, syns: boolean) => {
      const m = (o as Mesh).material as Material | Material[] | undefined, mat = Array.isArray(m) ? m[0] : m
      syns &&= o.visible
      if (mat && syns !== gomda) ut.set(mat, [...(ut.get(mat) ?? []), o])
      for (const b of o.children) ga(b, syns)
    }
    ga(this.scen, true)
    return [...ut.values()]
  }

  /**
   * Ritar allt som syns en gång i en pytteliten bild, några material i taget, så att alla shaders är byggda innan någon tittar.
   * Går genom den riktiga bildkedjan eftersom shaders annars byggs för fel rityta. Lampor rörs inte.
   */
  async #varmUpp(forlopp: (andel: number) => void) {
    const grupper = this.#foremal(false), alla = grupper.flat(), spar = alla.map((o) => ({ mask: o.layers.mask, gallra: o.frustumCulled }))
    const antalMaterial = grupper.length, r = this.#r, kedja = this.#kedja, skuggor = this.lage === 'dag'
    if (!antalMaterial || !kedja) return
    alla.forEach((o) => { o.frustumCulled = false })
    r.setPixelRatio(1)
    r.setSize(96, 54, false)
    try {
      // Först sida vid sida i grafikdrivrutinen, där det går. Sedan ett varv på riktigt, som tar resten: skuggor, texturer, geometri.
      const fore = r.info.memory.programs, vantade = antalMaterial * 1.6, forst = 0.75
      const klocka = setInterval(() => forlopp(forst * Math.min(0.97, (r.info.memory.programs - fore) / vantade)), 150)
      try { await kedja.kompilera() } finally { clearInterval(klocka) }
      alla.forEach((o) => { o.layers.mask = 0 })
      let n = 0, antal = 1
      while (n < antalMaterial && !this.#kastad) {
        const t = performance.now(), nu = new Set(grupper.slice(n, n + antal).flat())
        const satt = (pa: boolean) => alla.forEach((o, i) => { if (nu.has(o)) o.layers.mask = pa ? spar[i].mask : 0 })
        satt(true)
        this.#ljus?.ritaOmSkuggor(skuggor) // skuggorna har egna shaders
        this.#ljus?.uppdatera?.(0, 0, this.kamera)
        kedja.rendera()
        satt(false)
        n += antal
        antal = performance.now() - t < 60 ? Math.min(8, antal + 1) : Math.max(1, antal - 1)
        forlopp(forst + (1 - forst) * Math.min(1, n / antalMaterial))
        await andrum()
      }
    } catch (e) { this.#notera('shaders', e) } finally {
      alla.forEach((o, i) => { o.layers.mask = spar[i].mask; o.frustumCulled = spar[i].gallra })
      this.#ljus?.ritaOmSkuggor(skuggor)
      this.#anpassa()
    }
  }

  /** Bygger det gömda lägets material medan bilden går, så att sidan visas så fort det valda läget är klart. Görs en gång per bygge. */
  #varmResten() {
    clearTimeout(this.#sen)
    julenVantar(false)
    return (this.#resten ??= this.#iBakgrunden().catch((e) => this.#notera('shaders', e)))
  }

  /** Bygger shaders för några föremål i scenen utan att visa dem. */
  #kompilera(bara: Set<Object3D>): Promise<void> {
    if (!this.#kedja) return Promise.resolve()
    // Listan över vad som ska byggas görs direkt i anropet. Allt kan därför återställas innan nästa bild ritas.
    const spar: [Object3D, boolean, number, boolean][] = []
    this.scen.traverse((o) => { spar.push([o, o.visible, o.layers.mask, o.frustumCulled]) })
    for (const [o] of spar) {
      if (!(o as unknown as Light).isLight) o.visible = true
      if ((o as Mesh).material) { o.frustumCulled = false; if (!bara.has(o)) o.layers.mask = 0 }
    }
    try { return this.#kedja.kompilera() } finally { for (const [o, syns, mask, gallra] of spar) { o.visible = syns; o.layers.mask = mask; o.frustumCulled = gallra } }
  }

  /** Bygger shaders i förväg för nya, dolda föremål som redan ligger i scenen, så att bilden inte hackar när de visas. */
  varm(nya: Object3D[]) {
    const bara = new Set<Object3D>()
    for (const g of nya) g.traverse((o) => { if ((o as Mesh).material) bara.add(o) })
    return this.#kompilera(bara)
  }

  /**
   * Hämtar en del som inte behövs för första bilden och ställer den i scenen. Klar när den syns. Går det inte kastas felet, och nästa försök
   * börjar om. Får anropas inne i `overtona`: den väntar inte på sin tur bland lägesbytena.
   */
  hamtaDel(id: 'trakten'): Promise<void> {
    this.#medTrakten = this.#bradska = true
    byggIBakgrunden(null)
    if (this.#delar.some((d) => d.id === id && d.del.grupp.visible)) return Promise.resolve()
    return this.#byggTrakten()
  }

  #byggTrakten() {
    return (this.#trakten ??= this.#byggRuntom().finally(() => { this.#trakten = null; byggIBakgrunden(null) }))
  }

  /**
   * Hämtar trakten utan att någon bett om den. Varje bild får en liten bit av arbetet, och bara medan kameran är lugn: ingen ska märka något förrän
   * gatorna runt om tonas in. Byggs världen om under tiden börjar det om en stund efter det (`start`).
   */
  async #hamtaRuntom() {
    const nr = this.#bygge, galler = () => nr === this.#bygge && !this.#kastad && !this.#borta && !this.#bradska
    const mellan = async () => { await andrum(); while (galler() && !this.#lugnt()) await vanta(0.25) }
    // Den som redan har det tungt ska inte få mer att rita
    while (galler() && !(this.#lugnt() && this.#andel === 1 && this.#snitt < SEG)) await vanta(1)
    if (!galler() || this.#trakten) return
    const matning = this.#matning
    this.#matning = null
    byggIBakgrunden(mellan)
    await this.#byggTrakten().catch((e) => this.#notera(TRAKTEN.id, e))
    if (matning && nr === this.#bygge) this.#mat(12)
  }

  /** Inget lopp, ingen nedräkning och ingen åkning på gång. */
  #lugnt(nog: keyof typeof KAMERARO = 'bygga') { return this.#gar && !document.hidden && !this.lasNiva && !(this.nyar && tabla.raknar) && !this.#kolangd && this.#oga[nog] > 1 }

  #foljKameran(dt: number) {
    const o = this.#oga, k = this.kamera, fart = o.p.distanceTo(k.position) / dt, vrid = (2 * Math.acos(Math.min(1, Math.abs(o.q.dot(k.quaternion))))) / dt
    for (const n of ['bygga', 'glid', 'still'] as const) o[n] = fart < KAMERARO[n][0] && vrid < KAMERARO[n][1] ? o[n] + dt : 0
    o.p.copy(k.position); o.q.copy(k.quaternion)
  }

  /** En mask som bara släpper fram marken mer än `d` meter bort, och det ovanför. Sedd högt uppifrån. */
  #bortom(d: number) {
    const k = this.kamera, h = k.position.y
    if (h < HOGT) return ''
    const ner = Math.atan(h / d) - Math.asin(Math.max(-1, Math.min(1, -k.getWorldDirection(new Vector3()).y))), y = 50 + (50 * Math.tan(ner)) / Math.tan((k.fov * Math.PI) / 360)
    return `linear-gradient(#000 ${(y - 8).toFixed(1)}%, transparent ${y.toFixed(1)}%)`
  }

  /** Bygger shaders och skickar näten till grafikkortet, ett i taget. Under tiden ligger allt långt under marken. */
  async #smygIn(del: Del, galler: () => boolean) {
    const { grupp } = del, nat: Mesh[] = [], perMaterial = new Map<Material, Object3D[]>()
    grupp.traverse((o) => { const m = (o as Mesh).material as Material | undefined; if (m) { nat.push(o as Mesh); perMaterial.set(m, [...(perMaterial.get(m) ?? []), o]) } })
    for (const lika of perMaterial.values()) { await this.#kompilera(new Set(lika)); await this.#andas(); if (!galler()) return }
    const syns = nat.map((o) => o.visible), y = grupp.position.y, lagg = (h: number) => { grupp.position.y = h; grupp.updateMatrixWorld(true) }
    for (const o of nat) o.visible = false
    lagg(-5000)
    grupp.visible = true
    try {
      for (const [i, o] of nat.entries()) { if (!syns[i] || o.layers.mask === 1 << SKUGGLAGER) continue; o.visible = true; await this.#andas(); o.visible = false; if (!galler()) return }
    } finally {
      grupp.visible = false
      lagg(y)
      nat.forEach((o, i) => { o.visible = syns[i] })
    }
  }
  /** En bild emellan, och längre om kameran far i väg. */
  async #andas() { await andrum(); while (!this.#bradska && !this.#kastad && this.#gar && !this.#lugnt()) await vanta(0.25) }

  async #byggRuntom() {
    const finns = () => this.#delar.some((d) => d.id === TRAKTEN.id)
    while (!this.#kastad && !this.#borta && !finns()) {
      // Byggs världen om just nu tar bygget med den, och annars måste gatans mark bli klar först
      if (!this.#kedja) { await vanta(0.25); continue }
      const nr = this.#bygge, fran = { lage: this.lage, kvalitet: this.kvalitet, nyar: this.nyar, vinter: this.vinter }, t = performance.now()
      const del = await TRAKTEN.skapa(fran)
      await alltLaddat()
      if (this.#kastad || nr !== this.#bygge || finns()) { del.kasta(); if (!this.#bradska) return; continue }
      if (fran.lage !== this.lage) del.sattLage?.(this.lage)
      if (fran.nyar !== this.nyar) del.sattNyar?.(this.nyar)
      if (fran.vinter !== this.vinter) del.sattVinter?.(this.vinter)
      del.grupp.name ||= TRAKTEN.id
      del.grupp.visible = false
      this.scen.add(del.grupp)
      this.#delar.push({ id: TRAKTEN.id, del })
      const galler = () => !this.#kastad && !this.#borta && nr === this.#bygge, visa = () => { del.grupp.visible = true; del.fram?.(); this.#ljus?.ritaOmSkuggor() }
      if (!this.#bradska) await this.#smygIn(del, () => galler() && !this.#bradska).catch((e) => this.#notera('shaders', e))
      if (this.#bradska) await this.varm([del.grupp]).catch((e) => this.#notera('shaders', e))
      this.tider[TRAKTEN.id] = Math.round(performance.now() - t)
      // Högt över gatan glider kameran alltid lite, och då tonas bara det avlägsna. Nere på gatan får det vänta tills den står still
      while (galler() && !this.#bradska && !this.#lugnt(this.kamera.position.y < HOGT ? 'still' : 'glid')) await vanta(0.25)
      if (!galler()) { if (this.#bradska) continue; return }
      if (this.#bradska) visa(); else await this.#iTur(() => this.#tona(() => { if (galler()) visa() }, 0.8, this.#bortom(NARA_NOG)))
    }
  }

  async #iBakgrunden() {
    const nr = this.#bygge, kedja = this.#kedja, matning = this.#matning
    if (!kedja) return
    this.#matning = null // det här hackar lite, och ska inte räknas
    for (const { id, del } of [...this.#delar]) if (del.forbered) { try { await andrum(); await del.forbered() } catch (e) { this.#notera(id, e) } }
    await andrum()
    if (nr !== this.#bygge) return
    const grupper = this.#foremal(true)
    this.#skymd?.visa()
    await this.#kompilera(new Set(grupper.flat()))
    // I skymningen ritas inga skuggkartor, så deras shaders är inte byggda än.
    const kastare = this.lage === 'jul' ? this.#foremal(false).map((g) => g.filter((o) => o.castShadow)).filter((g) => g.length) : []
    // Det som är gömt i snön men har en egen skugga på dagen får en dubbelgångare så länge, på lagret som bara solens skuggkartor ser
    const dubbla = !kastare.length ? [] : grupper.flat().filter((o) => o.userData.egenSkugga).map((o) => {
      const d = new Mesh((o as Mesh).geometry, (o as Mesh).material)
      d.castShadow = d.receiveShadow = true; d.frustumCulled = false; d.layers.set(SKUGGLAGER)
      this.scen.add(d)
      return d
    })
    for (let i = 0; i < kastare.length && nr === this.#bygge && !this.#borta; i += 4) {
      const nu = new Set(kastare.slice(i, i + 4).flat()), vila = kastare.flat().filter((o) => !nu.has(o))
      vila.forEach((o) => { o.castShadow = false })
      try {
        this.#ljus?.ritaOmSkuggor(true)
        this.#ljus?.uppdatera?.(0, 0, this.kamera)
        kedja.rendera()
      } finally { vila.forEach((o) => { o.castShadow = true }) }
      await andrum()
    }
    dubbla.forEach((d) => { d.removeFromParent() })
    if (matning && nr === this.#bygge) this.#mat(6)
  }

  // Bildslingan -----------------------------------------------------------------------------------

  start() {
    if (this.#gar || this.#kastad) return
    this.#gar = true
    this.#forra = performance.now()
    this.#snitt = 0
    this.#mat(12)
    if (!document.hidden) this.#r.setAnimationLoop(this.#bild)
    this.#sen = window.setTimeout(this.#sedan, VILA * 1000)
  }

  /** Det som kan vänta. Aldrig medan någon kör: det hackar, och i ett lopp märks det. */
  #sedan = async () => {
    clearTimeout(this.#sen)
    if (this.lasNiva) { this.#sen = window.setTimeout(this.#sedan, 2000); return }
    const nr = this.#bygge
    await this.#varmResten()
    if (nr === this.#bygge && this.#gar && this.kvalitet !== 'lag' && !this.#delar.some((d) => d.id === TRAKTEN.id) && this.#val.runtom?.()) await this.#hamtaRuntom()
  }

  stopp() {
    this.#gar = false
    clearTimeout(this.#sen)
    if (this.#redo) void this.#r.setAnimationLoop(null)
  }

  #synlighet = () => {
    if (!this.#gar) return
    this.#forra = performance.now()
    this.#mat(12)
    this.#r.setAnimationLoop(document.hidden ? null : this.#bild)
  }

  /** `nu` = bildens egen tid från webbläsaren. Den går jämnt, till skillnad från när koden råkar köras, och då rör sig allt jämnt. */
  #bild = (nu = performance.now()) => {
    const ms = Math.max(0.1, nu - this.#forra)
    this.#forra = nu
    this.#snitt += (Math.min(ms, 1000) - this.#snitt) * (this.#snitt ? 0.05 : 1)
    this.steg(Math.min(0.25, ms / 1000))
    this.#bedom(ms)
  }

  #ror(d: { id: string; del: Del }, dt: number) {
    try { d.del.uppdatera?.(dt, this.#tid, this.kamera) } catch (e) {
      this.#notera(d.id, e)
      d.del.uppdatera = undefined
    }
  }

  /** Räknar fram och ritar en bild. Fotoverktyget anropar den själv för att få samma bild varje gång. */
  steg(dt: number) {
    this.#tid += dt
    uTid.value = this.#tid
    if (this.nyar) tabla.stega(dt) // först, så att djuren hör smällen i samma bild som den syns
    // De som bor på gatan först: kameran som följer någon måste veta var den är i den här bilden, annars skakar den
    for (const d of this.#delar) if (d.id === 'liv') this.#ror(d, dt)
    this.#upplevelse?.uppdatera(dt, this.#tid)
    for (const d of this.#delar) if (d.id !== 'liv') this.#ror(d, dt)
    const m = this.#miljo
    if (m) {
      // Mörkret först, snön lite långsammare efter.
      m.t += dt
      const a = mjuk(Math.min(1, m.t / 1.8)), b = mjuk(Math.min(1, m.t / 3.2))
      sattMiljo({ natt: m.fran[0] + (m.till[0] - m.fran[0]) * a, midnatt: m.fran[2] + (m.till[2] - m.fran[2]) * a, sno: m.fran[1] + (m.till[1] - m.fran[1]) * b })
      if (b === 1) this.#miljo = null
    }
    if (dt > 0) this.#foljKameran(dt)
    this.#skymd?.uppdatera(this.kamera)
    this.#kedja?.rendera()
  }

  set tid(s: number) { this.#tid = s }
  /** Bilder per sekund just nu. */
  get takt() { return this.#snitt ? 1000 / this.#snitt : 0 }

  get info() {
    const i = this.#r.info
    return { trianglar: i.render.triangles, anrop: i.render.drawCalls, geometrier: i.memory.geometries, texturer: i.memory.textures, program: i.memory.programs, bildminne: Math.round(i.memory.texturesSize / 1e6), kvalitet: this.kvalitet, tathet: this.#tathet, fel: this.fel.map((f) => f.del), tider: this.tider }
  }

  /** Följer varje ritanrop: vilken del det hör till, hur många trianglar, om det är till en skuggkarta, och vad som ritas. För fotoverktyget. */
  foljRitning(cb: (del: string, trianglar: number, skugga: boolean, o: Object3D) => void) {
    const i = this.#r.info as unknown as { update(o: Object3D, antal: number, exemplar: number): void }, vanlig = i.update.bind(i)
    i.update = (o, antal, exemplar) => {
      vanlig(o, antal, exemplar)
      let topp = o
      while (topp.parent && topp.parent !== this.scen) topp = topp.parent
      cb(this.#delar.find((d) => d.del.grupp === topp)?.id ?? 'pass', (antal / 3) * exemplar, /^Shadow/.test(this.#r.getRenderTarget()?.depthTexture?.name ?? ''), o)
    }
  }

  sattUpplevelse(u: Upplevelse | null) {
    this.#upplevelse?.stoppa()
    this.#upplevelse = u
    u?.starta(this)
  }

  // Lägen och kvalitet ----------------------------------------------------------------------------

  /**
   * Byter mellan sommar (dag), vinter, jul och nyår. Den gamla bilden tonar över i den nya, sedan tänds lamporna och snön lägger sig.
   * Den som hinner ändra sig får bara det sista valet. Går nyår inte att hämta står världen kvar som den var, och `uteblev` anropas.
   */
  sattLage(lage: Lage, nyar = false, vinter = false) {
    nyar &&= lage === 'jul'
    vinter &&= lage === 'jul' && !nyar
    this.#angra()
    const galler = () => p === this.#sista && !this.#kastad, angrat = new Promise<void>((r) => { this.#angra = r })
    const p: Promise<void> = this.#iTur(async () => {
      if (!galler() || (this.lage === lage && this.nyar === nyar && this.vinter === vinter)) return
      if (this.lage !== lage) await this.#varmResten() // bilden går under tiden
      if (nyar && galler()) {
        // En fil som aldrig kommer får inte hålla kvar den som hellre vill se dagen
        try { await Promise.race([this.#hamtaNyar(), angrat]) } catch { if (galler()) this.#val.uteblev?.(this.lage, this.vinter); return }
        if (galler() && this.#kalla.length) await this.varm(this.#kalla.splice(0)).catch((e) => this.#notera('shaders', e))
      }
      if (!galler()) return
      await this.#tona(async () => {
        const fran: [number, number, number] = [uNatt.value, uSno.value, uMidnatt.value], byt = this.lage !== lage, bytNyar = this.nyar !== nyar, bytVinter = this.vinter !== vinter
        this.lage = lage
        this.nyar = nyar
        this.vinter = vinter
        sattMiljo({ nissar: vinter ? 0 : 1 })
        for (const { id, del } of this.#delar) { try { if (byt) del.sattLage?.(lage); if (bytNyar) del.sattNyar?.(nyar); if (bytVinter) del.sattVinter?.(vinter) } catch (e) { this.#notera(id, e) } }
        if (byt) this.#kedja?.sattLage(lage)
        if (bytNyar) this.#kedja?.sattNyar(nyar)
        const till: [number, number, number] = [uNatt.value, uSno.value, uMidnatt.value]
        await alltLaddat()
        this.#miljo = { t: 0, fran, till }
      }, 1.6)
    })
    this.#sista = p
    return this.#stilla()
  }

  /** Klar när det sista bytet är det. Den som blev överhoppad ska inte tro att den är framme medan världen är på väg någon annanstans. */
  async #stilla() { for (let p: Promise<void> | null = null; p !== this.#sista;) await (p = this.#sista) }

  /** Hämtar raketerna och de som bara är ute på nyår och ställer dem i scenen. Går raketerna eller natthimlen inte att hämta blir det inget nyår, och nästa försök börjar om. */
  #hamtaNyar() {
    if (this.#nyarets) return this.#nyarets
    const p = (this.#nyarets = this.#byggNyar().finally(() => { if (this.#nyarets === p) this.#nyarets = null }))
    return p
  }

  async #byggNyar() {
    const nr = this.#bygge, galler = () => !this.#kastad && nr === this.#bygge, delar = [...this.#delar], finns = () => this.#delar.some((d) => d.id === NYAR.id)
    const raketer = async () => {
      if (finns()) return
      const del = await NYAR.skapa({ lage: 'jul', kvalitet: this.kvalitet, nyar: true })
      if (!galler() || finns()) return del.kasta()
      del.grupp.name ||= NYAR.id
      del.sattNyar?.(this.nyar) // dold tills bytet, men inte när sidan börjar i nyår
      this.scen.add(del.grupp)
      this.#delar.push({ id: NYAR.id, del })
      this.#kalla.push(del.grupp)
      this.fel.splice(0, this.fel.length, ...this.fel.filter((f) => f.del !== NYAR.id)) // ett tidigare försök under bygget
    }
    const ovriga = async ({ id, del }: { id: string; del: Del }) => {
      try { const nya = await del.forberedNyar?.(); if (nya && galler()) this.#kalla.push(...nya) } catch (e) { if (id === 'ljus') throw e; this.#notera(id, e) }
    }
    // Alla på en gång: en i taget blir lång väntan när nätet är segt. Ingen får vara på väg när ett nytt försök börjar
    const fel = (await Promise.allSettled([raketer(), ...delar.map(ovriga)])).find((s) => s.status === 'rejected')
    if (fel) { console.error('Nyår gick inte att hämta:', fel.reason); throw fel.reason }
  }

  /** Under bygget, när nyår inte gick att hämta: allt som redan står där ställs om till jul. */
  #blirJul() {
    this.nyar = false
    for (const { id, del } of this.#delar) { try { del.sattNyar?.(false) } catch (e) { this.#notera(id, e) } }
    this.#kedja?.sattNyar(false)
    sattMiljo({ midnatt: 0 })
    this.#val.uteblev?.(this.lage, false)
  }

  /** Världen ska byggas om, eller håller på. Det som läser av marken eller snön får vänta: under tiden finns de inte. Vänta aldrig på det här inne i `overtona`, då står bytet bakom i kön. */
  get byterNiva() { return this.#byten > 0 }

  /** Som #iTur, för det som kan byta kvalitet. */
  #iTurByte(gor: () => Promise<void>) { this.#byten++; return this.#iTur(gor).finally(() => { this.#byten-- }) }

  /** Bygger om alla delar på en annan nivå. */
  sattKvalitet(k: Kvalitet, automatik = false) {
    this.#val.automatik = automatik
    return this.#iTurByte(async () => {
      if (this.kvalitet !== k && !(await this.#bytKvalitet(k))) return
      this.#andel = 1
      this.#forsta = this.#prov = null
      this.#godkand = this.#skjuten = false
      this.#hojningar = 2
      this.#anpassa()
      this.#mat(12)
    })
  }

  /** Ger false om det inte gick. Då har `misslyckad` eller `forlorad` anropats. */
  async #bytKvalitet(k: Kvalitet) {
    const gick = this.#gar
    this.#val.kvalitetAndrad?.(k, false)
    try {
      await this.#tona(async () => {
        this.stopp()
        // Det som byggs i bakgrunden hinner bli klart först. Annars läggs det i bildminnet efter rivningen och blir kvar där
        this.#bygge++
        await this.#resten
        if (this.#kastad) return
        this.#riv()
        this.kvalitet = k
        ;(this.#r as unknown as { _samples: number })._samples = KANTPROV[k] // går annars bara att välja när renderaren skapas
        this.#miljo = null
        await this.#bygg()
        if (gick && !this.#borta) this.start()
      }, 0.5)
      return !this.#kastad && !this.#borta
    } catch (e) {
      console.error(e)
      this.stopp()
      if (!this.#kastad && !this.#borta) this.#val.misslyckad?.(e)
      return false
    } finally {
      this.#val.kvalitetAndrad?.(k, true)
    }
  }

  #iTur(gor: () => Promise<void>) {
    this.#kolangd++
    const p = this.#ko.then(() => (this.#kastad ? undefined : gor())).finally(() => { this.#kolangd-- })
    this.#ko = p.catch((e) => console.error(e))
    return p
  }

  /** Lägger den nuvarande bilden som ett lock, gör ändringen under det och tonar bort locket. */
  overtona(andring: () => void | Promise<void>, sekunder: number) { return this.#iTur(() => this.#tona(andring, sekunder)) }

  /** `mask` = vilken del av locket som syns (CSS). */
  async #tona(andring: () => void | Promise<void>, sekunder: number, mask = '') {
    const s = this.#slojan, d = this.duk
    s.width = d.width
    s.height = d.height
    try {
      this.#kedja?.rendera() // måste ske i samma svep som kopieringen, annars är duken redan tömd
      s.getContext('2d')!.drawImage(d, 0, 0)
      Object.assign(s.style, { transition: 'none', opacity: '1', visibility: 'visible', maskImage: mask, webkitMaskImage: mask })
      await andring()
      if (this.#kastad) return
      await andrum()
      this.#kedja?.rendera()
      await andrum()
      Object.assign(s.style, { transition: `opacity ${sekunder}s ease-in-out`, opacity: '0' })
      await vanta(sekunder)
    } finally {
      s.style.visibility = 'hidden'
      s.width = s.height = 1
      this.#mat(6)
    }
  }

  // Storlek och automatik -------------------------------------------------------------------------

  /** Bildpunkter per punkt på skärmen. */
  get #tathet() {
    if (this.#val.tathet) return this.#val.tathet
    const { hogst, lagst } = this.#granser()
    return Math.max(lagst, hogst * this.#andel)
  }

  #granser() {
    const { clientWidth: b, clientHeight: h } = this.#val.behallare
    const hogst = Math.min(devicePixelRatio || 1, TATHET[this.kvalitet], Math.sqrt(PUNKTER[this.kvalitet] / Math.max(1, b * h)))
    return { hogst, lagst: Math.min(0.8, hogst) }
  }

  #anpassa() {
    const { clientWidth: b, clientHeight: h } = this.#val.behallare
    if (!b || !h) return
    this.kamera.aspect = b / h
    this.kamera.updateProjectionMatrix()
    this.#r.setPixelRatio(this.#tathet)
    this.#r.setSize(b, h, false)
    if (this.#gar) {
      this.#upplevelse?.uppdatera(0, this.#tid)
      this.#kedja?.rendera() // duken töms när storleken ändras
    }
  }

  #mat(bort: number) { this.#matning = this.#val.automatik ? { bort, tider: [] } : null }

  #sattAndel(andel: number) {
    this.#andel = andel
    this.#anpassa()
    this.#mat(4)
  }

  /**
   * Mäter bildtiden ungefär en och en halv sekund i taget. Sänker bildens täthet först och kvaliteten sedan. Har det flutit länge provas
   * tätheten uppåt igen, som mest två gånger. Kvaliteten höjs aldrig av sig själv: då byggs hela världen om.
   */
  #bedom(ms: number) {
    const m = this.#matning
    if (!m || (m.bort > 0 && m.bort--)) return
    m.tider.push(ms)
    const summa = m.tider.reduce((a, b) => a + b, 0)
    if (m.tider.length < 90 && summa < 1500) return
    const mitt = [...m.tider].sort((a, b) => a - b)[m.tider.length >> 1]
    this.#mat(0)
    if (this.#prov) {
      // Blev det trögt av höjningen går den tillbaka direkt, och sedan provas inget mer.
      if (mitt >= SEG * 0.8) {
        const { andel } = this.#prov
        this.#prov = null
        this.#hojningar = 0
        return this.#sattAndel(andel)
      }
      if (!--this.#prov.kvar) this.#prov = null
      return
    }
    if (mitt < SEG) {
      this.#godkand = true
      this.#skjuten = false
      this.#sega = 0
      this.#lugna = mitt < SEG * 0.72 ? this.#lugna + 1 : 0
      if (this.#andel < 1 && this.#hojningar > 0 && this.#lugna >= LUGN) {
        this.#lugna = 0
        this.#hojningar--
        this.#prov = { andel: this.#andel, kvar: 3 }
        this.#sattAndel(Math.min(1, this.#andel * 1.3))
      }
      return
    }
    this.#lugna = 0
    // När bilden väl flutit på räcker inte en enstaka hackig stund.
    if (this.#godkand && ++this.#sega < 3) return
    this.#sega = 0
    // Hjälpte det inte att sänka är det skärmen som går i 30 bilder per sekund, till exempel i en telefon som sparar ström.
    if (!this.#skjuten && this.#forsta && this.#forsta.andel > this.#andel && mitt < 36 && mitt > this.#forsta.mitt * 0.92) {
      this.#andel = this.#forsta.andel
      this.#matning = null
      return this.#anpassa()
    }
    this.#forsta ??= { mitt, andel: this.#andel }
    const { hogst, lagst } = this.#granser()
    if (this.#tathet > lagst + 0.01) {
      this.#sattAndel(Math.max(lagst / hogst, this.#andel * Math.max(0.5, Math.min(0.85, Math.sqrt(16 / mitt)))))
    } else if (this.kvalitet !== 'lag') {
      if (this.lasNiva || (this.nyar && tabla.raknar)) { this.#skjuten = true; return }
      this.#matning = null
      const k: Kvalitet = this.kvalitet === 'hog' && mitt < VALDIGT_SEG ? 'mellan' : 'lag'
      void this.#iTurByte(async () => {
        if (this.lasNiva) { this.#skjuten = true; return } // någon hann börja medan bytet stod på tur
        if (!this.#val.automatik || !(await this.#bytKvalitet(k))) return
        this.#forsta = this.#prov = null
        this.#skjuten = false
        this.#andel = Math.min(1, 1 / this.#granser().hogst)
        this.#anpassa()
        this.#mat(12)
      })
    }
  }

  kasta() {
    this.#kastad = true
    this.sattUpplevelse(null)
    this.stopp()
    this.#storlek.disconnect()
    document.removeEventListener('visibilitychange', this.#synlighet)
    this.#riv()
    this.duk.remove()
    this.#slojan.remove()
    if (this.#redo) void this.#r.dispose()
  }
}
