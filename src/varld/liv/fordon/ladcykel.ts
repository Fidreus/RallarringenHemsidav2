/**
 * Lådcykeln på 62: trehjulig transportcykel med trälåda fram, regnkapell, fram- och baklampa och reflexer.
 * Origo mitt under. Sadel 0,95 m, vevlager 0,30 m upp och 0,18 m framför sadeln, styrstam 0,65 m och handtag 0,55 m framför den.
 */
import { Object3D } from 'three/webgpu'
import type { Sammanhang } from '../../typer'
import { uSno } from '../../miljo'
import type { Fordon } from '../typer'
import { LAMPA, LED, SLAG, flytt, kurva, lerp, mjuk, v3, type P3, type Par, type Yta } from './form'
import { gloria, maskin } from './fordon'
import { cykelhjul } from './hjul'

/** Vad som ligger i lådan. */
export type Last = 'tom' | 'gran' | 'paket' | 'kapell'
export interface Ladcykel extends Fordon {
  /** Byter last. Utan att någon ber om det byts den när cykeln är utom synhåll: gran, paket eller kapell på vintern, kapell eller tom låda annars. */
  lasta(last: Last): void
}

const SADEL = -0.50, VEV = { y: 0.30, z: SADEL + 0.18, arm: 0.17 }, STAM = SADEL + 0.65, BAK = { z: -0.78, r: 0.34 }, FRAM = { z: 0.66, r: 0.27, x: 0.415 }
const RAM: Yta = { f: 0x16191c, ra: 0.4, slag: SLAG.lack }, SVART: Yta = { f: 0x0c0d0e, ra: 0.7 }, ALU: Yta = { f: 0xb4b8bc, ra: 0.3, me: 0.9 }, TRA: Yta = { f: 0xa8713c, ra: 0.55, slag: SLAG.tra }, INNE: Yta = { f: 0x7a5230, ra: 0.8, slag: SLAG.tra, ao: 0.6 }, BRUN: Yta = { f: 0x3a2115, ra: 0.6 }
/** Lådan: z bak och fram, höjd nere och uppe, halv bredd nere och uppe. */
const L = { z0: 0.225, z1: 1.06, y0: 0.35, y1: 0.86, b0: 0.255, b1: 0.325, lut: 0.07 }

export function bygg({ tat, glas }: Par, niva: 0 | 1 | 2) {
  const fin = niva > 0, sid = [5, 7, 10][niva], ror = (p: readonly P3[], r: number, y: Yta = RAM, lock = false) => tat.ror(p, r, sid, y, { lock })
  // --- Ram: låg balk under lådan, sadelrör, bakgaffel ---
  tat.ror(kurva([[0, 0.44, SADEL + 0.13], [0, VEV.y + 0.03, VEV.z + 0.04], [0, 0.285, -0.05], [0, 0.29, 0.4], [0, 0.29, 0.98]], fin ? 4 : 1), 0.026, sid, RAM, { lock: true })
  ror([[0, VEV.y, VEV.z], [0, 0.80, SADEL + 0.045]], 0.019)
  ror([[0, 0.78, SADEL + 0.05], [0, 0.925, SADEL + 0.005]], 0.0135, ALU)
  ror([[0, 0.29, STAM + 0.03], [0, 0.93, STAM]], 0.021)
  ror([[0, 0.62, SADEL + 0.10], [0, 0.60, -0.12], [0, 0.66, STAM + 0.01]], 0.017)
  tat.ror([[-0.05, VEV.y, VEV.z], [0.05, VEV.y, VEV.z]], 0.026, sid, RAM, { lock: true })
  tat.spegla(() => {
    ror([[0.02, VEV.y, VEV.z - 0.02], [0.055, BAK.r, BAK.z]], 0.0095)
    ror([[0.015, 0.76, SADEL + 0.04], [0.055, BAK.r, BAK.z]], 0.0085)
    ror([[0, 0.29, FRAM.z], [FRAM.x - 0.03, FRAM.r, FRAM.z]], 0.018)
    for (const z of [0.36, 0.92]) ror([[0, 0.292, z], [0.24, 0.33, z]], 0.012)
  })
  // --- Hjul och skärmar ---
  cykelhjul(tat, { x: 0, z: BAK.z, r: BAK.r, b: 0.045, led: LED.hjul, nav: 0.05 }, niva)
  const skarm = (r: number, x: number, z: number, v0: number, v1: number) => { const n = fin ? 11 : 6; tat.duk(n, 5, (i, j, ut) => { const v = lerp(v0, v1, i / (n - 1)), t = j / 2 - 1; ut.set(x + t * 0.031, r + (r + 0.022 - t * t * 0.014) * Math.cos(v), z + (r + 0.022 - t * t * 0.014) * Math.sin(v)) }, RAM, { mitt: v3(x, r, z), uv: () => [0.85, 0] }) }
  skarm(BAK.r, 0, BAK.z, -1.95, 0.75)
  tat.spegla(() => {
    cykelhjul(tat, { x: FRAM.x, z: FRAM.z, r: FRAM.r, b: 0.05, led: LED.styrhjul, nav: 0.04 }, niva)
    tat.med(null, [FRAM.x, FRAM.r, FRAM.z, LED.styr], () => { skarm(FRAM.r, FRAM.x, FRAM.z, -1.5, 0.7); if (fin) tat.ror([[FRAM.x - 0.045, FRAM.r, FRAM.z], [FRAM.x - 0.04, FRAM.r + 0.2, FRAM.z], [FRAM.x, FRAM.r * 2 + 0.02, FRAM.z]], 0.008, 5, SVART) })
  })
  // --- Vev, trampor, kedja ---
  tat.med(null, [0, VEV.y, VEV.z, LED.vev], () => {
    tat.spegla((s) => tat.ror([[0.052, VEV.y, VEV.z], [0.088, VEV.y + s * VEV.arm, VEV.z]], 0.0105, 5, ALU, { lock: true }))
    tat.med(flytt(-0.045, VEV.y, VEV.z), null, () => { tat.svarv([[0.086, 0.003], [0.086, -0.003], [0.062, -0.003]], fin ? 20 : 10, { ...ALU, f: 0x8a8d90 }); if (fin) for (let i = 0; i < 5; i++) { const v = (i / 5) * Math.PI * 2; tat.ror([[0, 0, 0], [0, 0.068 * Math.cos(v), 0.068 * Math.sin(v)]], 0.007, 4, ALU) } })
  })
  tat.spegla((s) => tat.med(null, [VEV.arm, 0, 0, LED.pedal], () => {
    tat.lada(0.092, 0.018, 0.085, flytt(0.137, VEV.y + s * VEV.arm, VEV.z), SVART, 0.004)
    for (const z of [0.044, -0.044]) tat.lada(0.05, 0.014, 0.003, flytt(0.137, VEV.y + s * VEV.arm, VEV.z + z), { f: 0xe87a12, ra: 0.3, slag: SLAG.reflex })
  }))
  {
    const p: P3[] = [], n = fin ? 7 : 4, arc = (z: number, y: number, r: number, v0: number, v1: number) => { for (let i = 0; i <= n; i++) { const v = lerp(v0, v1, i / n); p.push([-0.045, y + r * Math.cos(v), z + r * Math.sin(v)]) } }
    arc(VEV.z, VEV.y, 0.085, 0.05, Math.PI - 0.05); arc(BAK.z, BAK.r, 0.036, Math.PI, Math.PI * 2); p.push(p[0])
    tat.ror(p, 0.0055, 4, { f: 0x6d6a66, ra: 0.45, me: 0.7, slag: SLAG.kedja }, { ring: true })
    if (fin) tat.duk(8, 3, (i, j, ut) => { const h = i / 7, z = lerp(VEV.z + 0.10, BAK.z + 0.05, h), y = lerp(VEV.y + 0.088, BAK.r + 0.045, h) + 0.012 - 0.09 * mjuk(0.16, 0, h); ut.set(-0.045 - (j ? 0.018 : -0.012), y - (j === 2 ? 0.03 : 0), z) }, SVART, { mitt: v3(0.2, 0.2, -0.5), skarpJ: [1] })
  }
  // --- Sadel, pakethållare, baklampa ---
  tat.klot([0.092, 0.034, 0.135], fin ? 2 : 1, flytt(0, 0.945, SADEL + 0.01, 0.03), BRUN, (p) => { p.x *= 1 - 0.72 * mjuk(-0.02, 0.10, p.z); p.y += 0.014 * mjuk(-0.05, -0.12, p.z); if (p.y < 0) p.y *= 0.6 })
  tat.spegla(() => { ror([[0.06, 0.735, SADEL - 0.02], [0.065, 0.735, -1.08], [0.02, 0.735, -1.10]], 0.006, SVART); ror([[0.062, BAK.r, BAK.z], [0.065, 0.735, -0.98]], 0.005, SVART) })
  if (fin) for (const z of [-0.66, -0.80, -0.94]) tat.ror([[-0.065, 0.737, z], [0.065, 0.737, z]], 0.005, 4, SVART)
  tat.lada(0.09, 0.05, 0.03, flytt(0, 0.70, -1.105), SVART, 0.008)
  tat.lada(0.05, 0.028, 0.008, flytt(0, 0.705, -1.122), { f: 0x7a0508, ra: 0.15, lampa: LAMPA.bak })
  tat.klot([0.028, 0.028, 0.006], 1, flytt(0, 0.60, -1.12), { f: 0xb01010, ra: 0.2, slag: SLAG.reflex })
  // --- Styret vrids runt stammen ---
  tat.med(null, [0, 0, 0, LED.framvagn], () => {
    ror([[0, 0.90, STAM], [0, 1.075, STAM]], 0.014, ALU)
    tat.ror(kurva([[-0.33, 1.10, STAM - 0.125], [-0.22, 1.105, STAM - 0.075], [-0.12, 1.105, STAM + 0.01], [0, 1.08, STAM + 0.012], [0.12, 1.105, STAM + 0.01], [0.22, 1.105, STAM - 0.075], [0.33, 1.10, STAM - 0.125]], fin ? 3 : 1), 0.0115, fin ? 7 : 5, ALU, { lock: true })
    tat.spegla((s) => {
      tat.ror([[0.225, 1.105, STAM - 0.078], [0.345, 1.099, STAM - 0.131]], 0.0165, fin ? 8 : 5, BRUN, { lock: true })
      if (fin) { tat.ror([[0.19, 1.10, STAM - 0.045], [0.23, 1.085, STAM - 0.02], [0.32, 1.08, STAM - 0.062]], 0.0055, 4, ALU); if (s < 0) tat.klot([0.026, 0.02, 0.026], 1, flytt(0.15, 1.135, STAM - 0.02), ALU) }
    })
  })
  // --- Lådan ---
  const { z0, z1, y0, y1, b0, b1, lut } = L, tj = 0.013, plan = (s: number, h: number, inat: number): [number, number, number] => { const b = lerp(b0, b1, h) - inat, y = lerp(y0, y1, h), za = z0 - 0.01 * h + inat, zb = z1 + lut * h - inat; return s === 0 ? [b, y, za] : [b, y, zb] }
  tat.spegla(() => {
    for (const [inat, yt] of [[0, TRA], [tj, INNE]] as const) {
      tat.duk(2, 3, (i, j, ut) => ut.set(...plan(i, j / 2, inat)), yt, { mitt: inat ? v3(5, 0.6, 0.65) : v3(0, 0.6, 0.65), uv: (i, j) => [i * 0.86, (j / 2) * (y1 - y0) + 0.01] })
      for (const s of [0, 1]) tat.duk(2, 3, (i, j, ut) => { ut.set(...plan(s, j / 2, inat)); ut.x *= i }, yt, { mitt: v3(0, 0.6, inat ? (s ? 5 : -5) : 0.65), uv: (i, j) => [i * 0.32 + 1.7, (j / 2) * (y1 - y0) + 0.01] })
    }
    // Aluminiumlist runt kanten och i hörnen
    const kant: P3[] = [[0, y1 + 0.004, z0 - 0.005], [b1 - 0.006, y1 + 0.004, z0 - 0.005], [b1 - 0.003, y1 + 0.004, z0 + 0.004], [b1 - 0.003, y1 + 0.004, z1 + lut - 0.012], [b1 - 0.012, y1 + 0.004, z1 + lut - 0.004], [0, y1 + 0.004, z1 + lut - 0.004]]
    tat.ror(kant, 0.0125, 5, ALU)
    for (const s of [0, 1]) tat.ror([plan(s, 0, -0.001), plan(s, 1, -0.001)], 0.0095, 5, ALU)
    // Reflexband längs sidan och ett runt varje hörn fram
    const h = 0.60, a = plan(0, h, -0.003), b = plan(1, h, -0.003), dy = 0.017
    tat.duk(2, 2, (i, j, ut) => ut.set((i ? b : a)[0] + (j ? 0.0015 : -0.0015), (i ? b : a)[1] + (j ? dy : -dy), i ? b[2] - 0.02 : a[2] + 0.02), { f: 0xe6e8ea, ra: 0.35, slag: SLAG.reflex }, { mitt: v3(0, 0.6, 0.65) })
    tat.duk(2, 2, (i, j, ut) => ut.set(lerp(0.10, b[0] - 0.02, i), b[1] + (j ? dy : -dy), b[2] + 0.002 + (j ? 0.002 : -0.002)), { f: 0xe6e8ea, ra: 0.35, slag: SLAG.reflex }, { mitt: v3(0, 0.6, 0.65) })
  })
  tat.lada(b0 * 2 - 0.01, 0.015, z1 - z0 - 0.02, flytt(0, y0 + 0.008, (z0 + z1) / 2), INNE)
  tat.lada(b0 * 2, 0.02, z1 - z0, flytt(0, y0 - 0.012, (z0 + z1) / 2), SVART)
  // Framlampan sitter på lådans framkant
  tat.med(flytt(0, 0.80, z1 + lut * 0.88 + 0.004, 0, -Math.PI / 2), null, () => tat.svarv([[0.034, 0], [0.040, 0.03], [0.036, 0.042], [0.030, 0.036], [0, 0.034]], fin ? 14 : 8, (b) => (b < 3 ? SVART : { f: 0xe4e9ee, ra: 0.1, me: 0.3, lampa: LAMPA.fram }), 0.5))
  gloria(glas, v3(0, 0.80, z1 + lut + 0.06), v3(0, 0, 1), 0xfff0da, 0.10, 0.45)

  // --- Last: granen på väg hem, nätad, med toppen över framkanten ---
  const topp = v3(0.05, 1.32, 1.78), rot = v3(-0.03, 0.56, 0.22), axel = topp.clone().sub(rot), langd = axel.length(), m = flytt(rot.x, rot.y, rot.z, Math.atan2(axel.z, axel.y)), GRAN: Yta = { f: 0x1c3a1e, ra: 0.9, slag: SLAG.gran, lampa: LAMPA.gran }
  tat.med(m, null, () => {
    tat.ror([[0, -0.05, 0], [0, langd * 0.9, 0]], (t) => 0.03 * (1 - t * 0.8), 6, { f: 0x5a4029, ra: 0.9, lampa: LAMPA.gran }, { lock: true })
    const vaning = [6, 13, 17][niva], tagg = [7, 10, 13][niva]
    for (let q = 0; q < vaning; q++) {
      const h = q / vaning, y = 0.08 + h * (langd - 0.12), R = (0.29 - 0.06 * mjuk(0.12, 0, h)) * (1 - h * 0.84) * (1 + 0.07 * Math.sin(q * 5))
      tat.duk(tagg * 2 + 1, 3, (i, j, ut) => {
        const v = (i / (tagg * 2)) * Math.PI * 2 + q * 1.1, u = i % 2, r = [0.02, R * 0.62, R * (u ? 1.05 + 0.14 * Math.sin(i * 7 + q * 3) : 0.60)][j]
        ut.set(Math.sin(v) * r, y + (langd / vaning) * [2.1, 1.0, u ? 0.75 : 0.35][j], Math.cos(v) * r)
      }, GRAN, { mitt: v3(0, y - 0.1, 0) })
    }
    for (const h of fin ? [0.3, 0.62] : []) { const R = 0.262 * (1 - h * 0.84); tat.ror(Array.from({ length: 13 }, (_, i): P3 => [Math.sin((i / 12) * 6.2832) * R, 0.08 + h * langd, Math.cos((i / 12) * 6.2832) * R]), 0.006, 3, { f: 0xe7dcc2, ra: 0.9, lampa: LAMPA.gran }, { ring: true }) }
  })
  // Julklappar med band
  const paket = (b: number, h: number, d: number, x: number, y: number, z: number, gir: number, f: number, band: number) => {
    const M = flytt(x, y + h / 2, z, 0, gir), P: Yta = { f, ra: 0.42, lampa: LAMPA.paket }, B: Yta = { f: band, ra: 0.3, me: 0.25, lampa: LAMPA.paket }
    tat.lada(b, h, d, M, P, 0.006); tat.lada(b + 0.004, h + 0.004, 0.03, M, B); tat.lada(0.03, h + 0.004, d + 0.004, M, B)
    if (fin) for (const s of [1, -1]) tat.med(M, null, () => tat.klot([0.045, 0.02, 0.022], 1, flytt(s * 0.035, h / 2 + 0.018, 0, 0, 0, s * 0.5), B))
  }
  paket(0.40, 0.28, 0.34, 0.03, y0 + 0.02, 0.45, 0.1, 0x9c1a1c, 0xe8d9a8); paket(0.34, 0.36, 0.28, -0.06, y0 + 0.02, 0.82, -0.2, 0x1f5a35, 0xc9282a); paket(0.27, 0.20, 0.24, 0.04, y0 + 0.31, 0.46, 0.5, 0xe9e4d6, 0xb0201f); paket(0.20, 0.14, 0.18, -0.04, y0 + 0.385, 0.83, 0.15, 0x24487e, 0xdfe3e8)
  // Regnkapellet: tyg över två bågar med fönster fram och på sidorna
  const pr: P3[] = [[0.335, y1 + 0.005, z0 - 0.012], [0.325, 1.06, z0 - 0.03], [0.295, 1.30, z0 + 0.02], [0.28, 1.365, z0 + 0.14], [0.28, 1.37, z0 + 0.36], [0.29, 1.29, z0 + 0.56], [0.315, 1.05, z1 - 0.03], [0.335, y1 + 0.005, z1 + lut + 0.006]], TYG: Yta = { f: 0x24322c, ra: 0.85, slag: SLAG.tyg, lampa: LAMPA.kapell }, K = kurva(pr, niva === 2 ? 3 : fin ? 2 : 1), n = K.length, TR = [0, 0.5, 0.82, 1]
  const kp = (i: number, t: number, ut = v3()) => { const p = K[i], rund = (1 - t * t) * 0.03; return ut.set(p.x * t, p.y + (p.y > 1.2 ? rund : 0), p.z + (p.y > 1.2 ? 0 : i > n / 2 ? rund : -rund)) }, i0 = Math.round((n - 1) * 0.70), i1 = Math.round((n - 1) * 0.93), GL: Yta = { f: 0x404040, ra: 0.22, slag: SLAG.glas, lampa: LAMPA.kapell }
  tat.spegla(() => {
    tat.duk(n, TR.length, (i, j, ut) => kp(i, TR[j], ut), (i, j) => (i >= i0 && i < i1 && j < 2 ? null : TYG), { mitt: v3(0, 1, 0.65) })
    // Sidan: från kanten upp till bågen, med ett fönster
    const sida = (i: number, h: number, ut = v3()) => { const p = K[i]; return ut.set(lerp(0.335, p.x, h) + 0.012 * Math.sin(h * 3.14), lerp(y1 + 0.005, p.y, h), p.z) }, HR = [0, 0.28, 0.78, 1], s0 = Math.round((n - 1) * 0.36), s1 = Math.round((n - 1) * 0.66)
    tat.duk(n, 4, (i, j, ut) => sida(i, HR[j], ut), (i, j) => (i >= s0 && i < s1 && j === 1 ? null : TYG), { mitt: v3(0, 1, 0.65) })
    glas.spegla(() => glas.duk(s1 - s0 + 1, 2, (i, j, ut) => sida(i + s0, HR[j + 1], ut), GL, { mitt: v3(0, 1, 0.65), uv: (i, j) => [i / (s1 - s0), j] }))
  })
  glas.spegla(() => glas.duk(i1 - i0 + 1, 3, (i, j, ut) => kp(i + i0, TR[j], ut), GL, { mitt: v3(0, 1, 0.65), uv: (i, j) => [i / (i1 - i0), 0.5 + j / 4] }))
}

/** Sätt en människa med hållningen 'cykla' i `sate`. Fötterna följer veven och händerna styret genom `sate.userData`. */
export function skapaLadcykel(ctx: Sammanhang): Ladcykel {
  const sate = new Object3D(), LASTER: Last[] = ['tom', 'gran', 'paket', 'kapell'], VINTER: Last[] = ['gran', 'paket', 'kapell'], SOMMAR: Last[] = ['kapell', 'tom']
  sate.position.set(0, 0, SADEL)
  sate.userData.vev = sate.userData.ratt = 0
  let last: Last = ctx.lage === 'jul' ? 'gran' : 'kapell', vinter = ctx.lage === 'jul', tur = 0, sedd = true, takt = 0
  const f = maskin(ctx, {
    matt: { langd: 2.24, bredd: 0.90, hjulbas: FRAM.z - BAK.z, hojd: 1.38, fram: FRAM.z }, bak: -0.98, framme: 1.0, spar: FRAM.x, stral: 0.02, nar: 9, mjukhet: [0.002, 0.003], sate, bygg, radie: 10, grans: [ctx.kvalitet === 'lag' ? 7 : ctx.kvalitet === 'mellan' ? 15 : 28, 110],
    varje(l, dt, k) {
      // Den som bromsar eller rullar slutar trampa. Utväxling 2,2
      takt += ((k.broms || Math.abs(k.fart) < 0.15 ? 0 : k.fart) - takt) * (1 - Math.exp(-7 * dt))
      l.ror.w = (l.ror.w + (takt * dt) / (0.33 * 2.2)) % (Math.PI * 2)
      l.extra.y = 0
      sate.userData.vev = l.ror.w
      sate.userData.ratt = l.ror.y
      l.syns.y = LASTER.indexOf(last)
    }
  }), uppdatera = f.uppdatera
  f.lagen.mark.z = STAM
  return {
    ...f,
    lasta(ny) { last = ny },
    uppdatera(dt, k, avstand) {
      const v = uSno.value > 0.5, syns = avstand < 95
      if (v !== vinter || (sedd && !syns)) { vinter = v; const val = v ? VINTER : SOMMAR; last = val[tur++ % val.length] }
      sedd = syns
      uppdatera(dt, k, avstand)
    }
  }
}
