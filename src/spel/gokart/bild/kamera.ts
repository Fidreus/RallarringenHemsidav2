/**
 * Spelets kamera: låg jakt bakom karten, inflygning över banan, titta bakåt och en rund åkning efter målgången.
 *
 *   const kam = skapaSpelkamera({ kamera: v.kamera, spelare: 0 })
 *   kam.bakat = styrning.bakat                      varje bild, före uppdatera
 *   kam.skift = 0.4; kam.skjut(dt)                  ett ark täcker vänstra delen: motivet glider åt höger, även i paus
 *   kam.uppdatera(lopp, handelser, dt, alfa)        sätter läge, riktning och bildvinkel
 *   kam.svep(lopp, dt, alfa)                        i menyn: visar loppet som på tv, från luften och framifrån
 *   kam.himmel = { x, z }                           nyår: rundan efter målgången tittar upp mot fyrverkeriet där
 *
 * Allt räknas i förhållande till karten, så kameran kan svänga mjukt men aldrig bli efter.
 *
 * I en tunnel går den närmare i stället för högre och håller sig under taket. Hur mycket styrs av kartens plats längs banan (`tunnel`), inte av var
 * kameran råkar vara: då märks inget ryck vid mynningarna, och den som kör på vägen ovanpå påverkas inte.
 */
import type { PerspectiveCamera } from 'three/webgpu'
import { STEG, TOPPFART, type Bana, type Bilddel, type Handelse, type Kart, type Lopp, type Stolpe, type Vagg } from '../typer'
import { langs } from './niva'

export interface SpelkameraVal {
  kamera: PerspectiveCamera
  /** Id på den kart som följs. */
  spelare?: number
  /** Ingen skakning, ingen inflygning, lugnare bildvinkel. Utelämnad = följer webbläsarens inställning. */
  lugn?: boolean
  /** Så länge inflygningen varar, sekunder. */
  inflygning?: number
}
export interface Spelkamera extends Bilddel {
  spelare: number
  bakat: boolean
  /** Flyttar motivet åt höger när ett ark täcker vänstra delen av bilden: 0 = mitten, 1 = högra kanten. */
  skift: number
  /** Låter motivet glida mot `skift`. Får den riktiga tiden, eftersom loppets står still i paus. */
  skjut(dt: number): void
  /** Var man hör ifrån, och åt vilket håll höger är. Uppdateras varje bild, ge det till ljudet. */
  readonly oron: { x: number; y: number; z: number; hx: number; hz: number }
  /** Nyår: där saluten smäller. Efter målgången ställer sig kameran lågt bakom karten och ser den mot himlen. null = den vanliga rundan. */
  himmel: Readonly<{ x: number; z: number }> | null
  /** Hoppar direkt på plats i nästa bild, utan att glida dit. */
  kapa(): void
  svep(lopp: Lopp, dt: number, alfa: number): void
}

const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const mjuk = (t: number) => { t = klamp(t); return t * t * (3 - 2 * t) }
const blanda = (a: number, b: number, t: number) => a + (b - a) * t
const vinkel = (a: number) => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a }
/** Andel av vägen till målet på dt sekunder, lika mjukt i alla bildhastigheter. */
const narma = (takt: number, dt: number) => 1 - Math.exp(-takt * dt)

/** Halva tjockleken på det som kameran inte får hamna i. Murar, halm och snitselband tittar man över. */
const TJOCK: Record<Vagg['slag'], number> = { hus: 0.05, hack: 0.45, staket: 0.05, mur: 0, halm: 0, racke: 0.05, grans: 0 }
const LUFT = 0.35 //     så nära en vägg får kameran komma
/** 2 = för hög att titta över, 1 = kameran lyfter över den, 0 = bryr sig inte. */
const HOJD: Record<Stolpe['slag'], number> = { trad: 2, bil: 1, buske: 1, annat: 1, lykta: 2, sten: 0, skylt: 1 }
const GIRMAX = 4.8 //    så fort får kameran vrida sig, radianer per sekund
const HYLLNING = 13 //   så länge ser den mot saluten på nyår, sekunder
const ENKLA_STEG = 0.32 // meter mellan proven när vägen bakåt synas
const TAKLUFT = 0.35 //   så nära ett tunneltak får kameran komma
const MYNNING = 4.5 //    så långt utanför röret gäller taket fullt ut: kameran går flera meter bakom karten, eller framför när man tittar bakåt
const TUNNELAVST = 2.8 // längst bakom karten i en tunnel

interface Tunnel { mitt: number; halv: number; tak: number }
/** Det kameran behöver veta om en bana med två våningar. null = allt ligger i ett plan. */
interface Nivaer { tunnlar: Tunnel[]; /** Ställen att visa i inflygningen. */ vyer: Vy[] }
interface Vy { fran: number; till: number; hogt: number; fram: number }

function nivaer(bana: Bana): Nivaer | null {
  if (!bana.dack.length && !bana.hopp.length) return null
  const P = bana.punkter, n = P.length, ds = bana.langd / n, tak = P.map((p) => bana.tak(p.x, p.z, bana.profil(p.s))), tunnlar: Tunnel[] = []
  for (let i = 0; i < n; i++) {
    if (tak[i] === Infinity || tak[(i + n - 1) % n] !== Infinity) continue
    let j = 0, lagst = Infinity
    for (; j < n && tak[(i + j) % n] !== Infinity; j++) lagst = Math.min(lagst, tak[(i + j) % n])
    tunnlar.push({ mitt: P[i].s + ((j - 1) * ds) / 2, halv: ((j + 1) * ds) / 2, tak: lagst })
  }
  // Ner mot tunnelns mynning, och över hoppet snett ovanifrån. Sedan hem till start
  const vyer = [...tunnlar.slice(0, 1).map((t): Vy => ({ fran: t.mitt - t.halv - 34, till: t.mitt - t.halv - 12, hogt: 3.4, fram: 15 })), ...bana.hopp.slice(0, 1).map(({ kant }): Vy => ({ fran: kant - 27, till: kant - 5, hogt: 5.4, fram: 15 }))]
  return { tunnlar, vyer }
}

export function skapaSpelkamera(val: SpelkameraVal): Spelkamera {
  const k = val.kamera, stilla = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
  const lugn = () => val.lugn ?? stilla?.matches ?? false
  const oron = { x: 0, y: 1.4, z: 0, hx: 1, hz: 0 }, T0 = val.inflygning ?? 5.5, fov0 = k.fov
  let spelare = val.spelare ?? 0, bakat = false, ny = true
  // Det som glider: blickens och kamerans riktning, avstånd, höjd, bildvinkel
  let gir = 0, glid = 0, blick = 0, lyft = 0, avst = 3.4, hojd = 1.5, fov = 60, ky = 0, kvick = 12, drag = 0, skak = 0, dopp = 0, doppfart = 0, lut = 0, klocka = 0, kraft = 0, stot = 0, skym = 0, rundskym = 0
  let forraX = 0, forraZ = 0, flygtid = 0, malvinkel = 0, rundavst = 3, rundfart = 0, imal = 0, vagS = 0, svepvikt = 0, klippt = 0, framifran = false, skift = 0, skiftat = 0, himmel: Spelkamera['himmel'] = null, uppat = 0
  // Färdig ställning: läge och punkt att titta på. Två stycken, så att den ena kan tona över i den andra.
  const jakt = { x: 0, y: 0, z: 0, mx: 0, my: 0, mz: 0, fov: 60, lut: 0 }, flyg = { ...jakt }
  const p1 = { x: 0, y: 0, z: 0, rikt: 0 }
  let banan: Bana | null = null, plan: Nivaer | null = null, taket = 0, hoppat = 0
  const kanner = (bana: Bana) => { if (bana !== banan) { banan = bana; plan = nivaer(bana) } }
  /** Hur mycket en tunnel gäller vid s, 0 till 1, med övergången på `ramp` meter. Takets höjd läggs i `taket`. */
  function tunnel(bana: Bana, s: number, ramp: number) {
    let u = 0
    if (plan) for (const t of plan.tunnlar) { const v = 1 - mjuk((Math.abs(langs(bana, t.mitt, s)) - t.halv - MYNNING) / ramp); if (v > u) { u = v; taket = t.tak - TAKLUFT } }
    return u
  }
  /** Trycker ner en höjd under taket, så mycket som tunneln gäller. */
  const under = (y: number, u: number) => (u > 0 && y > taket ? blanda(y, taket, u) : y)

  const satt = (a: typeof jakt, b: typeof jakt | null, t: number) => {
    const u = b ? t : 0, f = b ?? a
    k.position.set(blanda(a.x, f.x, u), blanda(a.y, f.y, u), blanda(a.z, f.z, u))
    k.lookAt(blanda(a.mx, f.mx, u), blanda(a.my, f.my, u), blanda(a.mz, f.mz, u))
    const l = blanda(a.lut, f.lut, u), v = blanda(a.fov, f.fov, u)
    if (skiftat > 1e-3) k.rotateY(Math.atan(skiftat * k.aspect * Math.tan((v * Math.PI) / 360)))
    if (l) k.rotateZ(l)
    if (Math.abs(k.fov - v) > 0.01) { k.fov = v; k.updateProjectionMatrix() }
    k.updateMatrixWorld()
    const e = k.matrixWorld.elements
    oron.x = k.position.x; oron.y = k.position.y; oron.z = k.position.z; oron.hx = e[0]; oron.hz = e[2]
  }

  /** Står det som har undersida eller överkant på en annan våning, eller är så lågt att kameran ser över det? `y` = kartens höjd. */
  const annanstans = (o: { y0?: number; y1?: number }, y: number) => (o.y1 !== undefined && o.y1 < y + 1.2) || (o.y0 !== undefined && o.y0 > y + 2)
  /** Avståndet till det närmaste som skymmer i en punkt, minus dess marginal. Under 0 = för nära. `slut` = kamerans egen plats, `over` = kameran är så högt att den ser över bilar och buskar. */
  function luft(v: readonly Vagg[], s: readonly Stolpe[], x: number, y: number, z: number, slut: boolean, over: boolean) {
    let d = 9
    for (let i = 0; i < v.length; i++) {
      const w = v[i]
      if (!TJOCK[w.slag] || annanstans(w, y)) continue
      const m = (w.tjock ?? TJOCK[w.slag]) + LUFT
      const ax = w.a[0], az = w.a[1], ex = w.b[0] - ax, ez = w.b[1] - az, t = klamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))
      d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t) - m)
    }
    for (let i = 0; i < s.length; i++) {
      const o = s[i], h = HOJD[o.slag], smal = o.r < 0.3
      if (!h || (over && h === 1) || annanstans(o, y)) continue
      if (smal && !slut) continue // en smal stam får svepa förbi, men kameran ska inte hamna i den
      d = Math.min(d, Math.hypot(x - o.x, z - o.z) - o.r - (smal ? 0.16 : 0.3))
    }
    return d
  }
  /** Hur långt bort kameran kan stå från karten i (x, y, z) i riktningen (dx, dz) utan att hamna i eller bakom ett hus eller en häck. */
  function fritt(bana: Bana, x: number, y: number, z: number, dx: number, dz: number, langst: number, over: boolean) {
    const { vaggar, stolpar } = bana.nara(x + dx * langst * 0.5, z + dz * langst * 0.5, langst * 0.5 + 1.2), n = Math.ceil(langst / ENKLA_STEG)
    let fri = 0
    for (let i = 1; i <= n; i++) {
      const d = (langst * i) / n
      if (luft(vaggar, stolpar, x + dx * d, y, z + dz * d, i === n, over) >= 0) { fri = d; continue }
      let a = fri, b = d
      for (let j = 0; j < 6; j++) { const m = (a + b) / 2; if (luft(vaggar, stolpar, x + dx * m, y, z + dz * m, i === n, over) >= 0) a = m; else b = m }
      return Math.max(0.7, a)
    }
    return langst
  }
  /** Så många meter högre måste kameran upp för att se över den som skymmer mellan karten i (x, z) och kameran `langt` bort i riktningen (dx, dz). `h` = kamerans vanliga höjd. */
  function skymd(lopp: Lopp, c: Kart, x: number, z: number, dx: number, dz: number, langt: number, bak: number, h: number) {
    let m = 0
    for (let i = 0; i < lopp.karts.length; i++) {
      const o = lopp.karts[i]
      if (o === c || (plan && Math.abs(o.y - c.y) > 1.5)) continue
      const rx = o.x - o.vx * bak - x, rz = o.z - o.vz * bak - z, langs = rx * dx + rz * dz, tvars = Math.abs(rx * dz - rz * dx)
      const over = klamp(0.95 + (0.6 * langt) / Math.max(0.5, langs - 0.4) - h, 0.3, 1.1) // siktlinjen från förarens bröst, strax över den andres hjälm
      m = Math.max(m, over * klamp((1.3 - tvars) / 0.6) * klamp((langs - 0.3) / 0.7) * klamp((langt + 1.3 - langs) / 0.7))
    }
    return m
  }
  /** Det kameran inte får gå under vid sträckan s: marken på banans våning, och rampen upp mot ett långt hopp. */
  function golv(bana: Bana, x: number, z: number, s: number) {
    const p = bana.profil(s), m = bana.hojd(x, z, p)
    for (const h of bana.hopp) if (langs(bana, h.fot, s) > 0 && langs(bana, s, h.kant) > 0) return Math.max(m, p)
    return m
  }
  /** Mjuk, liten skakning ur tre svängningar som aldrig går i takt. */
  const darr = (f: number) => (Math.sin(klocka * f) + Math.sin(klocka * f * 1.71 + 2) * 0.7 + Math.sin(klocka * f * 2.93 + 5) * 0.4) / 2.1

  /** 0 = liggande, 1 = stående telefon: längre bak, högre och med större bildvinkel, så att man ser vägen på bredden. */
  const staende = () => klamp((1.15 - k.aspect) / 0.6)

  function folj(lopp: Lopp, c: Kart, handelser: readonly Handelse[], dt: number, alfa: number) {
    const bak = (1 - alfa) * STEG, x = c.x - c.vx * bak, y = c.y - c.vy * bak, z = c.z - c.vz * bak, st = staende(), still = lugn(), { bana } = lopp, u = tunnel(bana, c.s, 8)
    klocka = (klocka + dt) % 1000
    if (Math.hypot(x - forraX, z - forraZ) > 3 + 40 * dt) ny = true // lyft tillbaka till banan
    forraX = x; forraZ = z
    let small = 0
    for (let i = 0; i < handelser.length; i++) {
      const h = handelser[i]
      if (h.typ === 'rakna' || h.kart !== c.id) continue
      if (h.typ === 'krock') {
        small = Math.max(small, h.mot === 'losdel' ? 0.12 + 0.2 * h.styrka : 0.2 + 0.6 * h.styrka)
        if (h.mot !== 'losdel') stot = Math.max(stot, Math.min(1, h.styrka * 2)) // nosen slår runt på några bilder, kameran följer lugnt efter
      }
      else if (h.typ === 'landning') { const s = h.styrka ?? 0.5; doppfart -= 0.7 + 1.9 * s; small = Math.max(small, 0.35 * s) }
      else if (h.typ === 'turbo') kraft = Math.max(kraft, klamp((h.styrka ?? 1) * 1.5 - 0.1, 0.4)) // vindsuget är bara en puff, annars pumpar bildvinkeln
      else if (h.typ === 'traff') small = Math.max(small, 0.6)
      else if (h.typ === 'tillbaka') ny = true
    }
    skak = Math.max(small, skak * Math.exp(-4.2 * dt))
    stot *= Math.exp(-3.2 * dt)
    const fart = Math.max(0, c.fart), full = klamp(fart / TOPPFART)
    if (c.turbo <= 0) kraft = 0; else if (!kraft) kraft = 1
    const turbo = kraft * klamp(c.turbo / 0.25)

    // Riktningen: nosen, dragen en bit mot dit farten bär. Under en snurr följer kameran farten, inte nosen.
    const fard = Math.hypot(c.vx, c.vz) > 2.5 && (c.fart > 1 || c.snurr > 0) ? Math.atan2(-c.vx, -c.vz) : c.rikt
    const malglid = klamp(vinkel(fard - c.rikt), -0.9, 0.9) * 0.45
    glid = ny ? malglid : glid + (malglid - glid) * narma(8, dt)
    const malgir = c.snurr > 0 ? (Math.hypot(c.vx, c.vz) > 2.5 ? fard : gir) : c.rikt + glid
    // Blicken går före in i kurvan: dit nosen pekar, plus lite extra med hjulutslag och sladd.
    const malblick = c.snurr > 0 ? gir : c.rikt - (c.hjul * 0.07 + c.sladd * 0.1) * (0.4 + 0.6 * full)
    if (ny) { gir = malgir; blick = malblick; ky = y; doppfart = dopp = skak = stot = drag = lut = lyft = 0 }
    // Ju längre efter, desto kvickare: lugn på raksträckan, men högst en femtedels varv efter i hårnålen.
    const efter = vinkel(malgir - gir), takt = Math.min(15, 5.5 + 42 * Math.max(0, Math.abs(efter) - 0.12))
    const mest = GIRMAX * (1 - 0.6 * stot) * dt
    gir += klamp(efter * narma(takt, dt), -mest, mest)
    blick += klamp(vinkel(malblick - blick) * narma(9, dt), -mest * 1.2, mest * 1.2)
    // I luften stannar kameran kvar längre ner, så att hoppet syns. Vid landningen sviktar den.
    // Efter ett långt hopp kommer den ikapp mjukt: karten står redan på marken medan kameran är ett par meter upp
    kvick = c.luft ? 5 : bana.hopp.length && !ny ? kvick + (12 - kvick) * narma(4, dt) : 12
    ky += (y - ky) * narma(kvick, dt)
    const n = Math.max(1, Math.ceil(dt / 0.01))
    for (let i = 0; i < n; i++) { const h = dt / n; doppfart += (-170 * dopp - 17 * doppfart) * h; dopp += doppfart * h }
    if (still) dopp *= 0.3
    drag += (turbo - drag) * narma(turbo > drag ? 7 : 2.2, dt)
    // I ett långt hopp går kameran längre bak och tittar mer på karten, tills den har kommit ikapp efter landningen. Annars åker hjulen ur bilden
    const langhopp = bana.hopp.length && (c.luft || hoppat > 0.05) ? klamp((Math.abs(y - ky) - 0.3) / 0.6) : 0
    hoppat = ny ? 0 : hoppat + (langhopp - hoppat) * narma(langhopp > hoppat ? 6 : 2.5, dt)

    const vanlig = 3.35 + 0.3 * full + (still ? 0.1 : 0.4) * drag + 1.15 * st + 0.9 * hoppat, langst = u ? blanda(vanlig, TUNNELAVST, u) : vanlig
    const g1 = bakat ? c.rikt + Math.PI : gir, dx = Math.sin(g1), dz = Math.cos(g1) // bakåt från karten sett
    // En bil eller buske i vägen: lyft över den. Ett hus, en häck eller ett träd: gå närmare.
    const lagt = fritt(bana, x, y, z, dx, dz, langst, false), hogt = lagt < langst ? fritt(bana, x, y, z, dx, dz, langst, true) : langst
    const mallyft = klamp((Math.min(hogt, langst * 0.9) - lagt) / 0.5)
    lyft = ny || bakat ? mallyft : lyft + (mallyft - lyft) * narma(mallyft > lyft ? 14 : 2.5, dt)
    const plats = blanda(lagt, hogt, mjuk(lyft * 2 - 0.6))
    avst = ny || bakat ? plats : Math.min(plats, avst + (plats - avst) * narma(plats > avst ? 3.5 : 30, dt))
    const trangt = 1 - klamp(avst / langst), nara = mjuk(trangt * 1.35)
    // Någon ligger tätt bakom: titta över hen, annars ser man bara en hjälm
    const lagst = 1.42 + 0.1 * full + 0.62 * st, malskym = skymd(lopp, c, x, z, dx, dz, avst, bak, lagst)
    skym = ny || bakat ? malskym : skym + (malskym - skym) * narma(malskym > skym ? 6 : 1.8, dt)
    const upp = Math.max(lyft, skym) * (1 - u)
    hojd = lagst + Math.max(1.16 * trangt, 1.05 * lyft, skym) * (1 - u)

    const skada = still ? 0 : skak * skak, surr = still ? 0 : 0.0035 * drag + 0.0012 * full
    const a = jakt, mark = plan ? golv(bana, x + dx * avst, z + dz * avst, c.s + (bakat ? avst : -avst)) : bana.hojd(x + dx * avst, z + dz * avst)
    a.x = x + dx * avst + darr(37) * 0.1 * skada
    a.z = z + dz * avst + darr(41) * 0.1 * skada
    a.y = under(Math.max(mark + 0.5, ky + hojd + dopp * 0.55 + darr(33) * (0.09 * skada + surr)), u)
    // Punkten man ser på ligger framför karten och hålls på samma avstånd, så att blicken inte hoppar när kameran trycks in.
    const b1 = bakat ? c.rikt + Math.PI : gir + vinkel(blick - gir) * (0.75 - 0.35 * st), fram = blanda(5.2 + 1.6 * full, 0.7, nara) + 3 * u
    a.mx = x - Math.sin(b1) * fram
    a.mz = z - Math.cos(b1) * fram
    // På väg ner från ett långt hopp lutar blicken mot landningen
    a.my = ky + 0.8 + 0.1 * st - 0.55 * nara - 0.3 * upp + dopp * 0.25 + (y - ky) * (0.35 + (y < ky ? 0.6 : 0.3) * hoppat)
    const malfov = 58 + 15 * st + (still ? 3 : 9) * full * full + (still ? 1 : 9) * drag
    fov = ny ? malfov : fov + (malfov - fov) * narma(malfov > fov ? 8 : 3.2, dt)
    a.fov = fov
    // Lite lutning in i kurvan
    const mallut = still || bakat ? 0 : klamp(-c.hjul * 0.018 - c.sladd * 0.022, -0.045, 0.045) * full
    lut += (mallut - lut) * narma(5, dt)
    a.lut = lut + darr(29) * 0.03 * skada
    ny = false
  }

  /** En punkt en bit över banan, med hörnen avrundade så att färden blir lugn. Följer banans egen profil, genom tunneln och över hoppet. */
  function overBanan(bana: Bana, s: number, bredd: number) {
    let sx = 0, sy = 0, sz = 0, v = 0
    for (let i = -3; i <= 3; i++) { const q = 1 - Math.abs(i) / 4; const s1 = s + (i / 3) * bredd; bana.punkt(s1, 0, p1); sx += p1.x * q; sy += (plan ? bana.profil(s1) : bana.hojd(p1.x, p1.z)) * q; sz += p1.z * q; v += q }
    p1.x = sx / v; p1.y = sy / v; p1.z = sz / v
  }
  function flygvy(bana: Bana, s: number, hogt: number, fram: number) {
    // I röret följer den mitten, utan att gena genom väggen. Den går ner i god tid före mynningen
    const u = tunnel(bana, s, 26)
    overBanan(bana, s, blanda(13, 3, u))
    flyg.x = p1.x; flyg.z = p1.z; flyg.y = under(p1.y + hogt, u)
    overBanan(bana, s + fram, blanda(10, 3, u))
    flyg.mx = p1.x; flyg.mz = p1.z; flyg.my = p1.y + 0.6
    flyg.fov = 56 + 16 * staende(); flyg.lut = 0
  }

  /**
   * Rundan efter målgången. Börjar där jakten slutade, svänger ut mot sidan och går sedan sakta runt. Mellan häckarna får den inte plats
   * vid sidan: då håller den sig snett bakom eller framför tills gatan öppnar sig, i stället för att hamna rakt ovanpå karten.
   * `upp` = på nyår, när saluten är slut: samma runda men med himlen i bild, för det smäller på runt om.
   */
  function runda(lopp: Lopp, c: Kart, dt: number, alfa: number, upp = 0) {
    const bak = (1 - alfa) * STEG, x = c.x - c.vx * bak, y = c.y - c.vy * bak, z = c.z - c.vz * bak, st = staende()
    if (!imal) { malvinkel = gir; rundavst = avst; rundskym = skym; rundfart = 0 }
    imal += dt
    malvinkel += dt * rundfart
    const v = malvinkel + (lugn() ? 2.4 : 0), dx = Math.sin(v), dz = Math.cos(v), langst = 4 + 1.5 * st, plats = fritt(lopp.bana, x, y, z, dx, dz, langst, false)
    // Känner efter dit karten och rundan är på väg den närmaste sekunden, så att den hinner gå in mjukt innan häcken kommer
    let mal = plats
    for (let i = 1; i < 10; i++) { const t = i * 0.1, w = v + rundfart * t; mal = Math.min(mal, fritt(lopp.bana, x + c.vx * t, y, z + c.vz * t, Math.sin(w), Math.cos(w), langst, false)) }
    const bakom = vinkel(v - gir), undan = klamp(vinkel((Math.abs(bakom) < Math.PI / 2 ? 0 : Math.PI) - bakom) * 1.6, -1.2, 1.2)
    rundfart = lugn() ? 0 : rundfart + (blanda(undan, 0.36 * mjuk(imal / 2.5), klamp((mal - 0.5 * langst) / 0.8)) - rundfart) * narma(4, dt)
    rundavst = Math.min(plats, rundavst + (mal - rundavst) * narma(mal < rundavst ? 5 : 1.4, dt))
    rundskym += (skymd(lopp, c, x, z, dx, dz, rundavst, bak, 1.35 + 0.5 * st) - rundskym) * narma(2.6, dt)
    const f = flyg, trangt = 1 - klamp(rundavst / langst)
    f.x = x + dx * rundavst; f.z = z + dz * rundavst; f.y = Math.max(lopp.bana.hojd(f.x, f.z, ky) + 0.5, ky + blanda(1.35 + 0.5 * st, 1.1 + 0.4 * st, upp) + Math.max(trangt * (1 - 0.4 * upp), rundskym))
    f.mx = x; f.mz = z; f.my = blanda(ky + 0.82, f.y + rundavst * Math.tan(0.23 + 0.06 * st), upp); f.fov = blanda(47 + 14 * st, 66 + 9 * st, upp); f.lut = 0
  }

  /**
   * På nyår: karten lågt i bild och saluten över den. Kameran går inte runt, utan vaggar sakta bakom ryggen på den som jublar. Den som
   * har en smal bild (stående telefon, eller ett ark till vänster) får se lite högre upp, där smällarna är.
   */
  function hyllning(lopp: Lopp, c: Kart, h: { x: number; z: number }, dt: number, alfa: number) {
    const bak = (1 - alfa) * STEG, x = c.x - c.vx * bak, y = c.y - c.vy * bak, z = c.z - c.vz * bak, st = staende(), still = lugn(), f = flyg
    if (!imal) { malvinkel = gir; rundavst = avst; rundskym = skym; uppat = rundfart = 0 }
    imal += dt
    const vill = Math.atan2(x - h.x, z - h.z) + (still ? 0 : 0.34 * Math.sin(imal * 0.42)), langst = 4.5 + 1.3 * st
    malvinkel = still ? vill : malvinkel + klamp(vinkel(vill - malvinkel), -0.55 * dt, 0.55 * dt)
    const dx = Math.sin(malvinkel), dz = Math.cos(malvinkel), plats = fritt(lopp.bana, x, y, z, dx, dz, langst, false)
    rundavst = Math.min(plats, rundavst + (plats - rundavst) * narma(1.6, dt))
    rundskym += (skymd(lopp, c, x, z, dx, dz, rundavst, bak, 1.1 + 0.4 * st) - rundskym) * narma(2.6, dt)
    uppat = still ? 1 : mjuk(imal / 2.2)
    f.x = x + dx * rundavst; f.z = z + dz * rundavst
    f.y = Math.max(lopp.bana.hojd(f.x, f.z, ky) + 0.5, ky + 1.1 + 0.4 * st + Math.max(0.6 * (1 - klamp(rundavst / langst)), rundskym))
    f.mx = x; f.mz = z; f.fov = blanda(52, 66, uppat) + 9 * st; f.lut = 0
    f.my = f.y + rundavst * Math.tan(blanda(-0.06, 0.23 + 0.06 * st, uppat))
  }

  return {
    oron,
    get himmel() { return himmel }, set himmel(v) { himmel = v },
    get spelare() { return spelare }, set spelare(v) { if (v !== spelare) ny = true; spelare = v },
    get bakat() { return bakat }, set bakat(v) { bakat = v },
    get skift() { return skift }, set skift(v) { skift = v },
    skjut(dt) { skiftat += (skift - skiftat) * (lugn() ? 1 : narma(5, dt)) },
    kapa() { ny = true; imal = 0; flygtid = 0; skiftat = skift },
    uppdatera(lopp, handelser, dt, alfa) {
      let c: Kart | undefined
      for (let i = 0; i < lopp.karts.length; i++) if (lopp.karts[i].id === spelare) c = lopp.karts[i]
      if (!c) return
      svepvikt = 0
      kanner(lopp.bana)
      const flyger = lopp.fas === 'inflygning'
      if (flyger || c.mal !== null) bakat = false
      if (flyger && !flygtid) ny = true
      folj(lopp, c, handelser, dt, alfa)
      if (c.mal !== null) {
        if (himmel && (imal < HYLLNING || lugn())) hyllning(lopp, c, himmel, dt, alfa)
        else runda(lopp, c, dt, alfa, himmel ? 1 : 0)
        return satt(jakt, flyg, lugn() ? 1 : mjuk(imal / 1.8))
      }
      imal = 0
      if (flyger || (flygtid > 0 && flygtid < T0)) {
        // Slutar inflygningen lite för tidigt går sista biten fort. Hoppar man över den klipps det direkt.
        if (!flyger && T0 - flygtid > 1.6) { flygtid = 0; return satt(jakt, null, 0) }
        flygtid += flyger ? dt : dt * 2
        const u = klamp(flygtid / T0), start = c.s, vyer = plan?.vyer ?? []
        if (lugn()) return satt(jakt, null, 0)
        // En lång bana hinner man inte flyga över: först ett klipp från vart och ett av de finaste ställena, sedan den vanliga vägen hem till start
        if (vyer.length) {
          const klipp = 0.54 / vyer.length, nr = Math.floor(u / klipp), vy = vyer[nr]
          if (vy) { flygvy(lopp.bana, blanda(vy.fran, vy.till, u / klipp - nr), vy.hogt, vy.fram); return satt(flyg, null, 0) }
          const v = (u - 0.54) / 0.46
          flygvy(lopp.bana, start - 7 - 46 * (1 - v) ** 1.8, blanda(7.5, 3.2, mjuk(v * 1.15)), 17)
          return satt(flyg, jakt, mjuk((v - 0.3) / 0.7))
        }
        flygvy(lopp.bana, start - 7 - 100 * (1 - u) ** 1.8, blanda(9.5, 3.2, mjuk(u * 1.15)), 17)
        return satt(flyg, jakt, mjuk((u - 0.55) / 0.45))
      }
      flygtid = 0
      satt(jakt, null, 0)
    },
    svep(lopp, dt, alfa) {
      const c = lopp.karts[0], { bana } = lopp, bak = (1 - alfa) * STEG
      kanner(bana)
      if (!svepvikt) { vagS = c.s; klippt = 0; framifran = false; skiftat = skift }
      svepvikt = 1
      if ((klippt += dt) > 9) { klippt = 0; framifran = !framifran }
      // Följer karten längs banan, mjukare än den kör
      vagS += c.fart * dt
      const efter = ((((c.s - vagS) % bana.langd) + bana.langd * 1.5) % bana.langd) - bana.langd / 2
      vagS = (vagS + efter * (Math.abs(efter) > 20 ? 1 : narma(1.6, dt)) + bana.langd) % bana.langd
      if (lugn()) flygvy(bana, bana.langd - 21.9, 6.2, 15)
      else if (!framifran) flygvy(bana, vagS - 13 + klippt * 0.4, 5.6 - klippt * 0.12, 16)
      else {
        flygvy(bana, vagS + 6.4 - klippt * 0.12, 2.35, 0)
        flyg.mx = c.x - c.vx * bak; flyg.mz = c.z - c.vz * bak; flyg.my = c.y - c.vy * bak + 0.85; flyg.fov -= 6
      }
      satt(flyg, null, 0)
      ny = true
    },
    kasta() { ny = true; k.fov = fov0; k.updateProjectionMatrix() }
  }
}
