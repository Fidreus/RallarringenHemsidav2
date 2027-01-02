/**
 * Snöbollskrigets kamera: över höger axel på den man styr, en lugn tur runt slagfältet bakom menyn, och ut till vinnarna när det är slut.
 *
 *   const kam = skapaSpelkamera({ kamera: v.kamera, spelare: 0 })
 *   kam.skift = 0.4; kam.skjut(dt)             ett ark täcker vänstra delen: motivet glider åt höger, även i paus
 *   kam.uppdatera(m, handelser, dt, alfa)      sätter läge, riktning och bildvinkel
 *   kam.svep(m, dt, alfa)                      i menyn
 *
 * Siktet gäller direkt: kameran vrider sig lika fort som `rikt` och `lut`, annars går det inte att träffa. Bara förflyttningen är mjuk.
 * Står något i vägen går den närmare eller lyfter över det, så att den aldrig hamnar i granen och ingen mur täcker den man styr.
 */
import type { PerspectiveCamera } from 'three/webgpu'
import { NEDRAKNING, STEG, type Bilddel, type Falt, type Handelse, type Hinder, type LagId, type Match, type Spelare } from '../typer'
import { yta } from './yta'

export interface SpelkameraVal {
  kamera: PerspectiveCamera
  /** Id på den som följs. */
  spelare?: number
  /** Ingen stöt, ingen åkning in och ut. Utelämnad = följer webbläsarens inställning. */
  lugn?: boolean
}
export interface Spelkamera extends Bilddel {
  spelare: number
  /** Flyttar motivet åt höger när ett ark täcker vänstra delen av bilden: 0 = mitten, 1 = högra kanten. */
  skift: number
  /** Låter motivet glida mot `skift`. Får den riktiga tiden, eftersom matchens står still i paus. */
  skjut(dt: number): void
  /** Var man hör ifrån, och åt vilket håll höger är. Uppdateras varje bild, ge det till ljudet. */
  readonly oron: { x: number; y: number; z: number; hx: number; hz: number }
  /** Hoppar direkt på plats i nästa bild, utan att glida dit. */
  kapa(): void
  svep(m: Match, dt: number, alfa: number): void
}

const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const mjuk = (t: number) => { t = klamp(t); return t * t * (3 - 2 * t) }
const blanda = (a: number, b: number, t: number) => a + (b - a) * t
/** Andel av vägen till målet på dt sekunder, lika mjukt i alla bildhastigheter. */
const narma = (takt: number, dt: number) => 1 - Math.exp(-takt * dt)

/** Stående: så långt bakom, åt höger och upp, meter. Och så långt fram siktlinjen korsar kameran, så att målet hamnar mitt i bilden. */
const BAK = 3, HOGER = 0.88, UPP = 2.3, KORSAR = 13
const LUTNING = -0.17 // blicken när man siktar rakt fram
/** Så mycket av siktets lutning som kameran följer. Mindre uppåt än neråt: laddningen bestämmer hur långt bollen går, så målet på marken måste synas även vid höga kast. */
const medSiktet = (lut: number) => 0.47 * lut - 0.13 * (Math.sqrt(lut * lut + 0.03) - Math.sqrt(0.03))
const LYFTER = 0.85 //   så mycket högre går den för att se över en mur. Räcker inte det går den närmare
const LUFT = 0.4 //      så nära en stam eller granens grenar får den komma
const FLYTT = 2.5 //     längre än så går ingen mellan två bilder: då är det en ny match
/** Turen bakom menyn: två långsamma åkningar, från husen mot gatan och från gatan mot granen. Längs fältet från mitten, åt höger om det, och höjden, från och till. */
const TURER = [{ a: [0.2, -13.2, 4.6], b: [5.2, -12.6, 5.6] }, { a: [6.4, 10.6, 5.4], b: [-5.6, 11.2, 4.2] }] as const, TURTID = 17
/** Närmare än så ritas inget under turen, och inte medan kameran kommer ner i nedräkningen: trädens grenar blir svarta balkar alldeles intill den. */
const GLES = 2.5

export function skapaSpelkamera(val: SpelkameraVal): Spelkamera {
  const k = val.kamera, stilla = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null, lugn = () => val.lugn ?? stilla?.matches ?? false
  const oron = { x: 0, y: 1.6, z: 0, hx: 1, hz: 0 }, fov0 = k.fov, near0 = k.near
  let spelare = val.spelare ?? 0, ny = true, skift = 0, skiftat = 0
  // Det som glider: platsen, markens höjd, avståndet, sidan, lyftet, hur mycket armen är dragen och hur mycket man hukar
  let fx = 0, fz = 0, fy = 0, avst = BAK, sida = HOGER, lyft = 0, spant = 0, huk = 0, stotx = 0, stoty = 0, stotfx = 0, stotfy = 0, turtid = 0, slutid = 0, slutvinkel = 0, over = 0, klipp = near0
  /** Färdig ställning: läge och punkt att titta på. Två stycken, så att den ena kan tona över i den andra. */
  const jakt = { x: 0, y: 0, z: 0, mx: 0, my: 0, mz: 0, fov: 50 }, flyg = { ...jakt }, mal = { x: 0, z: 0 }, med: Spelare[] = []

  const satt = (a: typeof jakt, b: typeof jakt | null, t: number, over = 0, near = near0) => {
    const f = b ?? a, u = b ? t : 0, v = blanda(a.fov, f.fov, u)
    k.position.set(blanda(a.x, f.x, u), blanda(a.y, f.y, u) + over, blanda(a.z, f.z, u))
    k.lookAt(blanda(a.mx, f.mx, u), blanda(a.my, f.my, u), blanda(a.mz, f.mz, u))
    if (skiftat > 1e-3) k.rotateY(Math.atan(skiftat * k.aspect * Math.tan((v * Math.PI) / 360)))
    if (Math.abs(k.fov - v) > 0.01 || k.near !== near) { k.fov = v; k.near = near; k.updateProjectionMatrix() }
    k.updateMatrixWorld()
    const e = k.matrixWorld.elements
    oron.x = k.position.x; oron.y = k.position.y; oron.z = k.position.z; oron.hx = e[0]; oron.hz = e[2]
  }
  /** 0 = liggande, 1 = stående telefon: längre bak och med större bildvinkel, så att både figuren och målet får plats på bredden. */
  const staende = () => klamp((1.15 - k.aspect) / 0.6)

  /** Är det så lågt att man ser över det från höjden `h`? Aldrig ett träd: `h` i fältet är bara så långt upp som bollar stannar mot stammen, och kronan sitter ovanför. */
  const lagt = (o: Hinder, h: number) => o.slag === 'annat' && o.h < h
  /** Hur stor del av vägen från (x, z) längs (dx, dz) som är fri från stammar, lyktor och granen. Det som är lägre än `h` tittar man över. */
  function fritt(f: Falt, x: number, z: number, dx: number, dz: number, h: number, marg = LUFT) {
    const l2 = dx * dx + dz * dz
    let t = 1
    if (l2 < 1e-6) return t
    for (let i = 0; i < f.hinder.length; i++) {
      const o = f.hinder[i]
      if (lagt(o, h)) continue
      // Den som redan står intill ett träd får gå längs det, men inte närmare
      const ax = x - o.x, az = z - o.z, d = Math.hypot(ax, az), R = Math.min(o.r + marg, Math.max(o.r * 0.5, d - 0.01)), b = ax * dx + az * dz, c = d * d - R * R, D = b * b - l2 * c
      if (b < 0 && D > 0) t = Math.min(t, Math.max(0, (-b - Math.sqrt(D)) / l2))
    }
    return t
  }
  /** Knuffar ut en punkt ur granen och stammarna. */
  function undan(f: Falt, p: { x: number; z: number }, h: number) {
    for (let i = 0; i < f.hinder.length; i++) {
      const o = f.hinder[i], dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1, R = o.r + 0.3
      if (!lagt(o, h) && d < R) { p.x = o.x + (dx / d) * R; p.z = o.z + (dz / d) * R }
    }
  }
  /** Muren mellan bröstet i (x, z) och kameran `langt` bort åt (dx, dz): `hogre` = så mycket kameran måste upp för att se över den, `bort` = avståndet till den. */
  const skymt = { hogre: 0, bort: 9 }
  function mur(m: Match, x: number, z: number, dx: number, dz: number, langt: number, brost: number, h: number, mest: number) {
    skymt.hogre = 0; skymt.bort = 9
    const B = m.falt.bitar
    for (let i = 0; i < B.length; i++) {
      if (m.liv[i] < 0.05) continue
      const b = B[i], rx = b.x - x, rz = b.z - z, langs = rx * dx + rz * dz, tvars = Math.abs(rx * dz - rz * dx)
      if (langs < 0.15 || langs > langt + 0.2 || tvars > b.b * 0.5 + 0.2) continue
      const over = brost + ((b.y + b.h / 2 + 0.1 - brost) * langt) / Math.max(0.2, langs - b.d * 0.5) - h
      if (over > mest) skymt.bort = Math.min(skymt.bort, langs - b.d * 0.5); else skymt.hogre = Math.max(skymt.hogre, over)
    }
  }

  function folj(m: Match, s: Spelare, handelser: readonly Handelse[], dt: number, alfa: number) {
    const bak = (1 - alfa) * STEG, x = s.x - s.vx * bak, z = s.z - s.vz * bak, st = staende(), still = lugn(), { falt } = m, mark = yta(x, z, falt.arstid)
    if (Math.hypot(x - fx, z - fz) > FLYTT + 12 * dt) ny = true
    if (ny) { fx = x; fz = z; fy = mark; spant = s.spann; huk = s.huk; lyft = stotx = stoty = stotfx = stotfy = 0 }
    fx += (x - fx) * narma(15, dt); fz += (z - fz) * narma(15, dt); fy += (mark - fy) * narma(7, dt)
    spant += (s.spann - spant) * narma(s.spann > spant ? 7 : 4, dt); huk += (s.huk - huk) * narma(9, dt)
    for (let i = 0; i < handelser.length; i++) {
      const h = handelser[i]
      if (h.typ !== 'traff' || h.pa !== s.id || still) continue
      // Bollen puttar till huvudet åt det håll den flög: i sidled sett från kameran, och lite uppåt
      const l = Math.hypot(h.vx, h.vz) || 1, kraft = h.nersnoad ? 1.3 : 0.9
      stotfx += ((-h.vx * Math.cos(s.rikt) + h.vz * Math.sin(s.rikt)) / l) * kraft; stotfy += 0.75 * kraft
    }
    for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.01)); i < n; i++) { const h = dt / n; stotfx += (-210 * stotx - 19 * stotfx) * h; stotfy += (-210 * stoty - 19 * stotfy) * h; stotx += stotfx * h; stoty += stotfy * h }

    const S = Math.sin(s.rikt), C = Math.cos(s.rikt), rx = -C, rz = S
    // I nedräkningen kommer kameran ner mot ryggen bakifrån, så att man hinner se hela fältet
    const in_ = m.fas === 'nedrakning' && !still ? 1 - mjuk((m.tid + NEDRAKNING) / (NEDRAKNING - 0.5)) : 0
    const langst = BAK - 0.3 * huk - 0.3 * spant + 1.05 * st + 3.4 * in_, bredd = HOGER - 0.1 * huk - 0.36 * st, h0 = UPP - 0.42 * huk + 0.3 * st + 2.2 * in_, brost = blanda(1.1, 0.75, huk)
    // Först åt sidan, sedan bakåt: intill granen står den kvar bredvid axeln i stället för att hamna i grenarna
    const b = bredd * fritt(falt, fx, fz, rx * bredd, rz * bredd, h0)
    sida = ny ? b : sida + (b - sida) * narma(b < sida ? 20 : 4, dt)
    const ax = fx + rx * sida, az = fz + rz * sida
    let d = langst * fritt(falt, ax, az, -S * langst, -C * langst, h0)
    // Ingen stam mellan kameran och ryggen heller
    d *= fritt(falt, fx, fz, rx * sida - S * d, rz * sida - C * d, h0, 0.1)
    const lx = rx * sida - S * d, lz = rz * sida - C * d, l = Math.hypot(lx, lz) || 1
    mur(m, fx, fz, lx / l, lz / l, l, brost, h0, LYFTER)
    if (skymt.bort < l) d = Math.max(0.55, Math.min(d, Math.sqrt(Math.max(0, (skymt.bort - 0.25) ** 2 - sida * sida)) || 0))
    avst = ny ? d : avst + (d - avst) * narma(d < avst ? 18 : 3.2, dt)
    lyft = ny ? skymt.hogre : lyft + (skymt.hogre - lyft) * narma(skymt.hogre > lyft ? 10 : 2.5, dt)
    const a = jakt, trangt = 1 - klamp(avst / langst)
    a.x = ax - S * avst; a.z = az - C * avst
    undan(falt, a, h0)
    a.y = Math.max(yta(a.x, a.z, falt.arstid) + 0.6, fy + h0 + lyft + 0.1 * trangt) + stoty * 0.5
    // Blicken går mot en punkt långt fram på siktlinjen. Avståndet dit är alltid detsamma, så att bilden inte vrider sig när kameran trycks in
    const fram = KORSAR + 3 * in_, v = LUTNING + 0.03 * st + medSiktet(s.lut) - 0.05 * lyft - 0.1 * in_, mx = fx + S * fram - a.x, mz = fz + C * fram - a.z, ut = Math.hypot(mx, mz)
    a.mx = a.x + mx + rx * stotx * ut * 0.35; a.mz = a.z + mz + rz * stotx * ut * 0.35
    a.my = a.y + Math.tan(v) * ut + stoty * ut * 0.3
    a.fov = 50 + 17 * st - (still ? 3 : 7) * spant * (1 - 0.4 * st) + 4 * in_
    klipp = blanda(near0, Math.min(GLES, avst - 1.5), mjuk(in_ * 5))
    ny = false
  }

  /** Vilka som ska vara med på slutbilden: den egna figuren om det är hens lag som vann, annars där flest av dem står. Och så varifrån de syns bäst. */
  function valjVinnare(m: Match, lag: LagId | null) {
    med.length = 0
    let bast: Spelare | null = null, poang = -1
    for (const s of m.spelare) {
      if (lag !== null && s.lag !== lag) continue
      let p = s.id === spelare ? 1.5 : 0
      for (const o of m.spelare) if (o.lag === s.lag && Math.hypot(o.x - s.x, o.z - s.z) < 4.2) p++
      if (p > poang) { poang = p; bast = s }
    }
    if (!bast) return
    for (const o of m.spelare) if (o.lag === bast.lag && Math.hypot(o.x - bast.x, o.z - bast.z) < 4.2) med.push(o)
    mitten(1)
    const fran = Math.atan2(k.position.x - mal.x, k.position.z - mal.z)
    let mest = -9
    for (let i = 0; i < 24; i++) {
      const v = (i / 24) * 2 * Math.PI, dx = Math.sin(v), dz = Math.cos(v)
      mur(m, mal.x, mal.z, dx, dz, 5, 0.9, 1.9, 0.3)
      const vagg = skymt.bort < 5 ? 1 : skymt.hogre
      // Den som står mellan kameran och vinnarna, eller alldeles framför den, fyller halva bilden
      let ivagen = 0
      for (const o of m.spelare) { const ox = o.x - mal.x, oz = o.z - mal.z, langs = ox * dx + oz * dz; if (!med.includes(o) && langs > 1 && langs < 9 && Math.abs(ox * dz - oz * dx) < 0.8 + langs * 0.14) ivagen++ }
      // Kameran glider en bit åt sidan medan de jublar, så det ska vara fritt där också, till var och en av dem
      let fri = 1, skymda = 0
      for (let j = 0; j < 3; j++) {
        const u = v + j * 0.15, sx = Math.sin(u) * 6.5, sz = Math.cos(u) * 6.5
        fri = Math.min(fri, fritt(m.falt, mal.x, mal.z, sx, sz, 1.5))
        for (const s of med) if (fritt(m.falt, s.x, s.z, mal.x + sx - s.x, mal.z + sz - s.z, 1.5, 0.15) < 1) skymda++
      }
      const p = -1.1 * ivagen + 2 * fri - (fri < 0.65 ? 2 : 0) - (1.5 * skymda) / (3 * med.length) - vagg + 0.7 * Math.cos(v - bast.rikt) + 0.3 * Math.cos(v - fran)
      if (p > mest) { mest = p; slutvinkel = v }
    }
  }
  const mitten = (t: number) => { let x = 0, z = 0; for (const s of med) { x += s.x; z += s.z } if (med.length) { mal.x += (x / med.length - mal.x) * t; mal.z += (z / med.length - mal.z) * t } }

  function vinnarna(m: Match, dt: number) {
    if (!slutid) valjVinnare(m, m.vinnare)
    slutid += dt
    if (!med.length) return satt(jakt, null, 0)
    mitten(narma(1.4, dt))
    let bredd = 0
    for (const s of med) bredd = Math.max(bredd, Math.hypot(s.x - mal.x, s.z - mal.z))
    const st = staende(), still = lugn(), v = slutvinkel + (still ? 0 : 0.38 * Math.sin(slutid * 0.2)), R = (4.3 + 0.75 * Math.min(4, bredd) + 1.4 * st) * (still ? 1 : 1 + 0.25 * mjuk((slutid - 3) / 12)), dx = Math.sin(v), dz = Math.cos(v), plats = R * Math.max(0.35, fritt(m.falt, mal.x, mal.z, dx * R, dz * R, 1.8)), y = yta(mal.x, mal.z, m.falt.arstid), f = flyg
    f.x = mal.x + dx * plats; f.z = mal.z + dz * plats
    undan(m.falt, f, 1.8)
    mur(m, mal.x, mal.z, dx, dz, plats, 0.9, 1.75, 1.5)
    f.y = Math.max(yta(f.x, f.z, m.falt.arstid) + 0.7, y + 1.75 + 0.2 * st + skymt.hogre + 0.4 * mjuk((slutid - 3) / 12))
    // Kommer någon springande över dit kameran står går den upp och ser över huvudet
    let nara = 0
    for (const o of m.spelare) nara = Math.max(nara, 1 - Math.hypot(o.x - f.x, o.z - f.z) / 2.2)
    over += (nara - over) * narma(2, dt)
    f.y += 1.5 * mjuk(over * 1.4)
    f.mx = mal.x; f.mz = mal.z; f.my = y + 1.15; f.fov = 46 + 16 * st
    // Är det långt dit tar det längre tid, i en båge över murarna
    const langt = Math.hypot(f.x - jakt.x, f.z - jakt.z), t = still ? 1 : mjuk(slutid / (2 + 0.09 * langt))
    satt(jakt, f, t, Math.sin(Math.PI * t) * Math.min(2.6, 0.16 * langt))
  }

  return {
    oron,
    get spelare() { return spelare }, set spelare(v) { if (v !== spelare) ny = true; spelare = v },
    get skift() { return skift }, set skift(v) { skift = v },
    skjut(dt) { skiftat += (skift - skiftat) * (lugn() ? 1 : narma(5, dt)) },
    kapa() { ny = true; slutid = 0; turtid = 0; skiftat = skift },
    uppdatera(m, handelser, dt, alfa) {
      const s = m.spelare.find((q) => q.id === spelare)
      if (!s) return
      turtid = 0
      if (m.fas === 'slut') { if (ny) folj(m, s, handelser, 0, alfa); return vinnarna(m, dt) }
      slutid = 0
      folj(m, s, handelser, dt, alfa)
      satt(jakt, null, 0, 0, Math.max(near0, klipp))
    },
    svep(m, dt) {
      const { falt } = m, st = staende(), still = lugn(), S = Math.sin(falt.rikt), C = Math.cos(falt.rikt)
      if (!turtid) skiftat = skift
      // Blicken dras lite mot dem som springer runt, så att det händer något mitt i bild
      let x = 0, z = 0
      for (const s of m.spelare) { x += s.x / m.spelare.length; z += s.z / m.spelare.length }
      const t = turtid ? narma(0.5, dt) : 1, tx = blanda(falt.mitt[0], x, 0.6), tz = blanda(falt.mitt[1], z, 0.6)
      mal.x += (tx - mal.x) * t; mal.z += (tz - mal.z) * t
      turtid += still ? 1e-6 : Math.max(dt, 1e-6)
      const nr = Math.floor(turtid / TURTID) % TURER.length, { a, b } = TURER[nr], u = still ? 0.5 : (turtid % TURTID) / TURTID, langs = blanda(a[0], b[0], u), hoger = blanda(a[1], b[1], u), f = flyg, y = yta(falt.mitt[0], falt.mitt[1], falt.arstid)
      f.x = falt.mitt[0] + S * langs - C * hoger; f.z = falt.mitt[1] + C * langs + S * hoger; f.y = y + blanda(a[2], b[2], u) + 1.2 * st
      undan(falt, f, 3.5)
      f.mx = mal.x; f.mz = mal.z; f.my = y + 1.6; f.fov = 46 + 18 * st
      satt(f, null, 0, 0, GLES)
      ny = true; slutid = 0
    },
    kasta() { ny = true; k.fov = fov0; k.near = near0; k.updateProjectionMatrix() }
  }
}
