/**
 * Sätter ihop hela världen: renderare, scen, ljus, delar och bildkedja. Känner inte till gränssnittet.
 * Det som händer i världen (titta runt, senare bilspel) är en `Upplevelse` som styr kameran.
 */
import { DefaultLoadingManager, PerspectiveCamera, Scene, WebGPURenderer, type Material, type Object3D } from 'three/webgpu'
import { skapaBilar } from './bilar'
import { skapaGrannar } from './grannar'
import { skapaHus66 } from './hus'
import { skapaJul } from './jul'
import { skapaBild, skapaLjus } from './ljus'
import { skapaMark } from './mark'
import { sattMiljo, uNatt, uSno, uTid } from './miljo'
import { skapaOppningar } from './oppningar'
import { alltLaddat } from './texturer'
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
  kvalitet: Kvalitet
  /** Låter världen sänka pixeltäthet och kvalitet om bilden går trögt. */
  automatik?: boolean
  /** Fast pixeltäthet, för fotoverktyget. */
  tathet?: number
  webgpu?: boolean
  /** Första bildens kamera. Behövs för att bygga skuggor och shaders innan något visas. */
  stallKamera?(k: PerspectiveCamera): void
  forlopp?(andel: number, vad: string): void
  /** Grafikkretsen släppte taget. Världen står stilla tills den byggs om. */
  forlorad?(orsak: string): void
  /** Anropas när ombyggnaden till en ny nivå börjar (klar = false) och när den är färdig. */
  kvalitetAndrad?(k: Kvalitet, klar: boolean): void
}

const DELAR: { id: string; vad: string; skapa(ctx: Sammanhang): Del | Promise<Del> }[] = [
  { id: 'mark', vad: 'Lägger gatan', skapa: skapaMark },
  { id: 'hus', vad: 'Bygger huset', skapa: skapaHus66 },
  { id: 'oppningar', vad: 'Sätter in fönster och dörrar', skapa: skapaOppningar },
  { id: 'grannar', vad: 'Bygger grannhusen', skapa: skapaGrannar },
  { id: 'vaxter', vad: 'Planterar', skapa: skapaVaxter },
  { id: 'bilar', vad: 'Ställer fram bilarna', skapa: skapaBilar },
  { id: 'jul', vad: 'Tar fram julsakerna', skapa: skapaJul }
]

/** Högsta pixeltäthet per nivå. */
const TATHET: Record<Kvalitet, number> = { lag: 1, mellan: 1.5, hog: 2 }
/** Kantutjämning när scenen ritas direkt. Bildkedjan på de högre nivåerna sköter sin egen. */
const KANTPROV: Record<Kvalitet, number> = { lag: 4, mellan: 0, hog: 0 }
const SEG = 26 //        ms per bild: över detta sänks något
const VALDIGT_SEG = 90

/** Släpper fram webbläsaren. Klockan behövs när fliken ligger i bakgrunden, då kommer inga bildrutor. */
const andrum = () => new Promise<void>((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r) }) })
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
  kvalitet: Kvalitet

  #r: WebGPURenderer
  #val: VarldVal
  #delar: { id: string; del: Del }[] = []
  #ljus: ReturnType<typeof skapaLjus> | null = null
  #kedja: ReturnType<typeof skapaBild> | null = null
  #upplevelse: Upplevelse | null = null
  #slojan = document.createElement('canvas') // ögonblicksbild som tonas bort vid lägesbyte
  #ko: Promise<void> = Promise.resolve()
  #storlek = new ResizeObserver(() => this.#anpassa())
  #miljo: { t: number; fran: [number, number]; till: [number, number] } | null = null
  #redo = false // renderaren är igång
  #gar = false
  #borta = false
  #kastad = false
  #forra = 0
  #snitt = 0 // ms per bild, utjämnat
  #tid = 0
  #tathet = 1
  #matning: { bort: number; tider: number[] } | null = null
  #forsta: { mitt: number; tathet: number } | null = null // läget innan något sänktes
  #godkand = false
  #sega = 0

  private constructor(val: VarldVal) {
    this.#val = val
    this.lage = val.lage
    this.kvalitet = val.kvalitet
    this.#r = new WebGPURenderer({ samples: KANTPROV[val.kvalitet], forceWebGL: !val.webgpu, powerPreference: 'high-performance' })
  }

  static async skapa(val: VarldVal): Promise<Varld> {
    const v = new Varld(val)
    try { await v.#starta() } catch (e) { v.kasta(); throw e }
    return v
  }

  get duk() { return this.#r.domElement }
  get upplevelse() { return this.#upplevelse }

  async #starta() {
    const { behallare } = this.#val, r = this.#r
    this.#val.forlopp?.(0.01, 'Startar grafiken')
    await r.init()
    this.#redo = true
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
    this.#tathet = this.#hogstaTathet()
    this.#anpassa()
    this.#val.stallKamera?.(this.kamera)
    await this.#bygg()
    if (this.#borta) throw new Error('Grafiken försvann medan världen byggdes.')
    this.#storlek.observe(behallare)
    document.addEventListener('visibilitychange', this.#synlighet)
  }

  // Bygga och riva --------------------------------------------------------------------------------

  async #bygg() {
    const { forlopp } = this.#val, ctx: Sammanhang = { lage: this.lage, kvalitet: this.kvalitet }
    // Andelar av väntan: delarna 35 %, filerna 35 %, shaders 30 %.
    const del = { bygg: 0, filer: 0, shaders: 0 }
    let vad = 'Hämtar ljuset', hogst = 0
    const visa = () => { hogst = Math.max(hogst, 0.03 + 0.32 * del.bygg + 0.35 * del.filer * (0.3 + 0.7 * del.bygg) + 0.3 * del.shaders); forlopp?.(Math.min(1, hogst), vad) }
    DefaultLoadingManager.onProgress = (_, klara, alla) => { del.filer = klara / alla; visa() }
    visa()
    const ljus = (this.#ljus = skapaLjus(ctx, this.scen, this.#r))
    this.scen.add(ljus.grupp)
    this.#delar = [{ id: 'ljus', del: ljus }]
    const pagar: Promise<void>[] = []
    let klara = 0
    for (const d of DELAR) {
      vad = d.vad
      visa()
      await andrum()
      if (this.#kastad) return
      const t = performance.now()
      pagar.push((async () => d.skapa(ctx))().then((nytt) => {
        if (this.#kastad) return nytt.kasta()
        this.tider[d.id] = Math.round(performance.now() - t)
        this.scen.add(nytt.grupp)
        this.#delar.push({ id: d.id, del: nytt })
      }).catch((e) => this.#notera(d.id, e)).then(() => { del.bygg = ++klara / DELAR.length; visa() }))
    }
    await Promise.all(pagar)
    vad = 'Hämtar material'
    visa()
    this.#kedja = skapaBild(this.#r, this.scen, this.kamera, ctx)
    let t = performance.now()
    await alltLaddat()
    this.tider.filer = Math.round(performance.now() - t)
    DefaultLoadingManager.onProgress = () => {}
    del.filer = 1
    vad = 'Tänder ljuset'
    visa()
    t = performance.now()
    await this.#varmUpp((a) => { del.shaders = a; visa() })
    this.tider.shaders = Math.round(performance.now() - t)
    vad = 'Klart'
    del.shaders = 1
    visa()
  }

  #riv() {
    this.#kedja?.kasta()
    this.#kedja = null
    for (const { id, del } of this.#delar) {
      del.grupp.removeFromParent()
      try { del.kasta() } catch (e) { this.#notera(id, e) }
    }
    this.#delar = []
    this.#ljus = null
  }

  #notera(del: string, fel: unknown) {
    this.fel.push({ del, fel })
    console.error(`Delen "${del}" fungerar inte:`, fel)
  }

  /**
   * Ritar allt en gång i en pytteliten bild, några material i taget, så att alla shaders är byggda innan någon tittar.
   * Går genom den riktiga bildkedjan eftersom shaders annars byggs för fel rityta. Lampor rörs inte: antalet ljus ingår i varje shader.
   */
  async #varmUpp(forlopp: (andel: number) => void) {
    const foremal = new Map<Material, Object3D[]>(), dolda: Object3D[] = [], spar = new Map<Object3D, { mask: number; gallra: boolean }>()
    this.scen.traverse((o) => {
      const m = (o as Object3D & { material?: Material | Material[] }).material
      if (!o.visible && !(o as { isLight?: boolean }).isLight) dolda.push(o)
      if (!m) return
      const mat = Array.isArray(m) ? m[0] : m
      foremal.set(mat, [...(foremal.get(mat) ?? []), o])
      spar.set(o, { mask: o.layers.mask, gallra: o.frustumCulled })
    })
    const antalMaterial = foremal.size, r = this.#r
    if (!antalMaterial || !this.#kedja) return
    dolda.forEach((o) => { o.visible = true })
    spar.forEach((_, o) => { o.frustumCulled = false })
    r.setPixelRatio(1)
    r.setSize(96, 54, false)
    try {
      // Först sida vid sida i grafikdrivrutinen, där det går. Sedan ett varv på riktigt, som tar resten: skuggor, texturer, geometri.
      const kedja = this.#kedja, fore = r.info.memory.programs, vantade = antalMaterial * (this.kvalitet === 'hog' ? 4 : 2), forst = 0.75
      const klocka = setInterval(() => forlopp(forst * Math.min(0.97, (r.info.memory.programs - fore) / vantade)), 150)
      try { await (kedja.kompilera ? kedja.kompilera() : r.compileAsync(this.scen, this.kamera)) } finally { clearInterval(klocka) }
      spar.forEach((_, o) => { o.layers.mask = 0 })
      const grupper = [...foremal.values()]
      let n = 0, antal = 1
      while (n < antalMaterial && !this.#kastad) {
        const nu = grupper.slice(n, n + antal).flat(), t = performance.now()
        const satt = (pa: boolean) => nu.forEach((o) => { o.layers.mask = pa ? spar.get(o)!.mask : 0 })
        satt(true)
        this.#ljus?.ritaOmSkuggor() // skuggorna har egna shaders
        this.#ljus?.uppdatera?.(0, 0, this.kamera)
        kedja.rendera()
        satt(false)
        n += antal
        antal = performance.now() - t < 60 ? Math.min(8, antal + 1) : Math.max(1, antal - 1)
        forlopp(forst + (1 - forst) * Math.min(1, n / antalMaterial))
        await andrum()
      }
    } catch (e) { this.#notera('shaders', e) } finally {
      spar.forEach(({ mask, gallra }, o) => { o.layers.mask = mask; o.frustumCulled = gallra })
      dolda.forEach((o) => { o.visible = false })
      this.#ljus?.ritaOmSkuggor()
      this.#anpassa()
    }
  }

  // Bildslingan -----------------------------------------------------------------------------------

  start() {
    if (this.#gar || this.#kastad) return
    this.#gar = true
    this.#forra = performance.now()
    this.#snitt = 0
    this.#mat(12)
    if (!document.hidden) this.#r.setAnimationLoop(this.#bild)
  }

  stopp() {
    this.#gar = false
    if (this.#redo) void this.#r.setAnimationLoop(null)
  }

  #synlighet = () => {
    if (!this.#gar) return
    this.#forra = performance.now()
    this.#mat(12)
    this.#r.setAnimationLoop(document.hidden ? null : this.#bild)
  }

  #bild = () => {
    const nu = performance.now(), ms = nu - this.#forra
    this.#forra = nu
    this.#snitt += (Math.min(ms, 1000) - this.#snitt) * (this.#snitt ? 0.05 : 1)
    this.steg(Math.min(0.25, ms / 1000))
    this.#bedom(ms)
  }

  /** Räknar fram och ritar en bild. Fotoverktyget anropar den själv för att få samma bild varje gång. */
  steg(dt: number) {
    this.#tid += dt
    uTid.value = this.#tid
    this.#upplevelse?.uppdatera(dt, this.#tid)
    for (const d of this.#delar) {
      try { d.del.uppdatera?.(dt, this.#tid, this.kamera) } catch (e) {
        this.#notera(d.id, e)
        d.del.uppdatera = undefined
      }
    }
    const m = this.#miljo
    if (m) {
      // Mörkret först, snön lite långsammare efter.
      m.t += dt
      const a = mjuk(Math.min(1, m.t / 1.8)), b = mjuk(Math.min(1, m.t / 3.2))
      sattMiljo({ natt: m.fran[0] + (m.till[0] - m.fran[0]) * a, sno: m.fran[1] + (m.till[1] - m.fran[1]) * b })
      if (b === 1) this.#miljo = null
    }
    this.#kedja?.rendera()
  }

  set tid(s: number) { this.#tid = s }
  /** Bilder per sekund just nu. */
  get takt() { return this.#snitt ? 1000 / this.#snitt : 0 }

  get info() {
    const i = this.#r.info
    return { trianglar: i.render.triangles, anrop: i.render.drawCalls, geometrier: i.memory.geometries, texturer: i.memory.textures, kvalitet: this.kvalitet, tathet: this.#tathet, fel: this.fel.map((f) => f.del), tider: this.tider }
  }

  sattUpplevelse(u: Upplevelse | null) {
    this.#upplevelse?.stoppa()
    this.#upplevelse = u
    u?.starta(this)
  }

  // Lägen och kvalitet ----------------------------------------------------------------------------

  /** Byter mellan dag och jul. Den gamla bilden tonar över i den nya, sedan tänds lamporna och snön lägger sig. */
  sattLage(lage: Lage) {
    return this.#iTur(async () => {
      if (this.lage === lage) return
      await this.#tona(async () => {
        const fran: [number, number] = [uNatt.value, uSno.value]
        this.lage = lage
        for (const { id, del } of this.#delar) { try { del.sattLage?.(lage) } catch (e) { this.#notera(id, e) } }
        this.#kedja?.sattLage(lage)
        const till: [number, number] = [uNatt.value, uSno.value]
        await alltLaddat()
        this.#miljo = { t: 0, fran, till }
      }, 1.6)
    })
  }

  /** Bygger om alla delar på en annan nivå. */
  sattKvalitet(k: Kvalitet, automatik = false) {
    this.#val.automatik = automatik
    return this.#iTur(async () => {
      if (this.kvalitet !== k) await this.#bytKvalitet(k)
      this.#tathet = this.#hogstaTathet()
      this.#forsta = null
      this.#godkand = false
      this.#anpassa()
      this.#mat(12)
    })
  }

  async #bytKvalitet(k: Kvalitet) {
    const gick = this.#gar, forlopp = this.#val.forlopp
    this.#val.kvalitetAndrad?.(k, false)
    await this.#tona(async () => {
      this.stopp()
      this.#riv()
      this.kvalitet = k
      ;(this.#r as unknown as { _samples: number })._samples = KANTPROV[k] // går annars bara att välja när renderaren skapas
      this.#miljo = null
      this.#val.forlopp = undefined
      await this.#bygg()
      this.#val.forlopp = forlopp
      if (gick) this.start()
    }, 0.5)
    this.#val.kvalitetAndrad?.(k, true)
  }

  #iTur(gor: () => Promise<void>) {
    const p = this.#ko.then(() => (this.#kastad ? undefined : gor()))
    this.#ko = p.catch((e) => console.error(e))
    return p
  }

  /** Lägger den nuvarande bilden som ett lock, gör ändringen under det och tonar bort locket. */
  overtona(andring: () => void | Promise<void>, sekunder: number) { return this.#iTur(() => this.#tona(andring, sekunder)) }

  async #tona(andring: () => void | Promise<void>, sekunder: number) {
    const s = this.#slojan, d = this.duk
    s.width = d.width
    s.height = d.height
    this.#kedja?.rendera() // måste ske i samma svep som kopieringen, annars är duken redan tömd
    s.getContext('2d')!.drawImage(d, 0, 0)
    Object.assign(s.style, { transition: 'none', opacity: '1', visibility: 'visible' })
    await andring()
    await andrum()
    this.#kedja?.rendera()
    await andrum()
    Object.assign(s.style, { transition: `opacity ${sekunder}s ease-in-out`, opacity: '0' })
    await vanta(sekunder)
    s.style.visibility = 'hidden'
    s.width = s.height = 1
    this.#mat(6)
  }

  // Storlek och automatik -------------------------------------------------------------------------

  #hogstaTathet = () => this.#val.tathet ?? Math.min(devicePixelRatio || 1, TATHET[this.kvalitet])
  #lagstaTathet = () => Math.min(0.8, this.#hogstaTathet())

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

  /** Mäter bildtiden ungefär en och en halv sekund i taget. Sänker pixeltätheten först och kvaliteten sedan. Höjer aldrig. */
  #bedom(ms: number) {
    const m = this.#matning
    if (!m || (m.bort > 0 && m.bort--)) return
    m.tider.push(ms)
    const summa = m.tider.reduce((a, b) => a + b, 0)
    if (m.tider.length < 90 && summa < 1500) return
    const mitt = [...m.tider].sort((a, b) => a - b)[m.tider.length >> 1]
    this.#mat(0)
    if (mitt < SEG) { this.#godkand = true; this.#sega = 0; return }
    // När bilden väl flutit på räcker inte en enstaka hackig stund.
    if (this.#godkand && ++this.#sega < 3) return
    this.#sega = 0
    // Hjälpte det inte att sänka är det skärmen som går i 30 bilder per sekund, till exempel i en telefon som sparar ström.
    if (this.#forsta && mitt < 36 && mitt > this.#forsta.mitt * 0.92) {
      this.#tathet = this.#forsta.tathet
      this.#matning = null
      return this.#anpassa()
    }
    this.#forsta ??= { mitt, tathet: this.#tathet }
    const lagst = this.#lagstaTathet()
    if (this.#tathet > lagst + 0.01) {
      this.#tathet = Math.max(lagst, this.#tathet * Math.max(0.5, Math.min(0.85, Math.sqrt(16 / mitt))))
      this.#anpassa()
      this.#mat(4)
    } else if (this.kvalitet !== 'lag') {
      this.#matning = null
      const k: Kvalitet = this.kvalitet === 'hog' && mitt < VALDIGT_SEG ? 'mellan' : 'lag'
      void this.#iTur(async () => {
        if (!this.#val.automatik) return
        await this.#bytKvalitet(k)
        this.#forsta = null
        this.#tathet = Math.max(this.#lagstaTathet(), Math.min(1, this.#hogstaTathet()))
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
