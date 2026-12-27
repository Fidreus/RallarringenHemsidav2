/**
 * Träden och häckarna längs vägarna. En del av trakten (index.ts). Samma klossar, material och snö som på gatan (gata/vaxter), men sparsammare:
 * riktiga träd bara helt nära, längre bort samma kort som skogen, och häckarna är kärnan med ett tunt lager blad närmast kameran.
 */
import { Group, Vector3, type Material, type Mesh } from 'three/webgpu'
import { andningspaus } from '../andrum'
import { hojd } from '../gata/hojd'
import { Flock, type Avstand } from '../gata/vaxter/flock'
import { byggKarnor } from '../gata/vaxter/karna'
import { karnmaterial, kortmaterial, vedmaterial } from '../gata/vaxter/material'
import { ARTER, artnr, byggKloss, tradmatt, type Art, type Klossnamn } from '../gata/vaxter/moduler'
import type { Fjarran, Kropp, Rak } from '../gata/vaxter/plan'
import { skapaSkog } from '../gata/vaxter/skog'
import { slump } from '../slump'
import type { Del, Kvalitet, Sammanhang } from '../typer'
import type { V3 } from '../vaxter/kort'
import type { Pt } from './hinder'
import { BJORK, PRYLDATA, TALL, type Hacksort } from './prylardata'

/** Klossarnas täthet: kronorna byggs glesare än på gatan, för här far man förbi. */
const TAT: Record<Kvalitet, number> = { hog: 0.45, mellan: 0.35, lag: 0.35 }
/** Var träden börjar glesna och var korten tar över. En nivå per trädslag: varje nivå är ett ritanrop. */
const TRAD: Record<Kvalitet, Avstand> = { hog: { nara: 13, fall: 1.4, slut: 28, nivaer: [1] }, mellan: { nara: 8, fall: 1.4, slut: 18, nivaer: [1] }, lag: { nara: 5, fall: 1.4, slut: 8, nivaer: [1] } }
/** Bladen utanpå häckarna. I lag bara kärnan. */
const BLAD: Partial<Record<Kvalitet, Avstand>> = { hog: { nara: 6, fall: 1.4, slut: 30, nivaer: [1] }, mellan: { nara: 5, fall: 1.4, slut: 22, nivaer: [1] } }
const HACK: Record<Hacksort, { som: Art; vin: Art; ton: V3 }> = { lov: { som: 'hack', vin: 'kal', ton: [0.68, 0.8, 0.62] }, brun: { som: 'hack', vin: 'brun', ton: [0.66, 0.78, 0.6] }, gron: { som: 'tuja', vin: 'tuja', ton: [0.7, 0.86, 0.62] }, rod: { som: 'hack', vin: 'kal', ton: [0.95, 0.5, 0.55] } }
const SORT = ['r', 'b', 't', 'g', 't'] as const
/** Trädets kort på håll. Höga lövträd får björkens: det runda trädets kort är lågt och brett, och uppskalat blir stammen meterbred och bytet från trädet nära syns. */
const kortet = (slag: number, H: number) => { const sort = slag === 0 && H > 9 ? 'b' : SORT[slag]; return { sort, h: H / (sort === 'r' ? 0.73 : 0.95) } }

export async function skapaTraktvaxter(ctx: Sammanhang): Promise<Del> {
  const kv = ctx.kvalitet, lag = kv === 'lag', grupp = new Group(), paus = andningspaus()
  const buf = await (await fetch(`${import.meta.env.BASE_URL}tillgangar/vaxter/gatutrad.bin`)).arrayBuffer()
  const data = new Map<Klossnamn, { data: number[]; klot: number[]; fjarran: Fjarran[] }>()
  const satt = (k: Klossnamn, x: number, y: number, z: number, vrid: number, D: V3, blad: number, ton: V3, som: Art, vin: Art, lut: number, mitt: V3, radie: number) => {
    const e = data.get(k) ?? data.set(k, { data: [], klot: [], fjarran: [] }).get(k)!
    e.data.push(x, y, z, vrid, ...D, blad, ...ton, ARTER[artnr(som)].t, artnr(som), artnr(vin) + (ARTER[artnr(vin)].kal ? 0.5 : 0), 1, lut); e.klot.push(...mitt, radie)
    return e
  }
  const tontal = (r: () => number, ton: V3, sp = 0.1): V3 => { const l = 1 + (r() - 0.5) * 2 * sp, g = (r() - 0.5) * sp; return [ton[0] * (l + g), ton[1] * l, ton[2] * (l - g)] }

  // Träden: som i gata/vaxter/plan.ts, men bara två slags kronor (lövträden har björkens form med egna blad): varje form är två ritanrop
  for (const [x, z, R, H, slag] of PRYLDATA.trad) {
    const r = slump(Math.round((x + 500) * 97) * 7919 + Math.round((z + 500) * 97)), y = hojd(x, z)
    const typ = slag >= TALL ? 'tall' : 'bjork2', som: Art = slag === BJORK ? 'bjork' : slag >= TALL ? 'tall' : 'lov', vin: Art = som === 'bjork' ? 'bjorkkal' : som === 'lov' ? 'lovkal' : som
    const m = tradmatt(typ), s = H / m.hojd, b = Math.min(1.5, Math.max(0.72, R / (m.krona * s))) * s, ton: V3 = som === 'tall' ? [0.86, 0.92, 0.85] : som === 'bjork' ? [0.95, 0.98, 0.84] : [0.92, 0.95, 0.8]
    const e = satt(typ, x, y - 0.15, z, r() * 6.2832, [b * m.skala, s * m.skala, b * m.skala], Math.min(1.25, Math.max(0.7, (s * 1.4 + b * 0.6) / 2)), tontal(r, ton), som, vin, 0, [x, y + H * 0.55, z], Math.hypot(R, H * 0.5))
    e.fjarran.push({ x, y, z, ...kortet(slag, H) })
  }

  // Häckarna
  const raka: Rak[] = [], kroppar: Kropp[] = []
  for (const h of PRYLDATA.hackar) {
    const { som, vin, ton } = HACK[h.s], W = Math.max(0.55, h.b)
    for (let i = 1; i < h.l.length; i++) {
      const a = h.l[i - 1], b = h.l[i], L = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (L < 0.2) continue
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], fro = Math.round(a[0] * 13 + a[1] * 7)
      // Bitarna går en halv bredd in i varandra i hörnen
      const fa = i > 1 ? W * 0.3 : 0, fb = i < h.l.length - 1 ? W * 0.3 : 0
      raka.push({ a: [a[0] - d[0] * fa, a[1] - d[1] * fa], b: [b[0] + d[0] * fb, b[1] + d[1] * fb], h: h.h, w: W, som, vin, ton, fro })
      if (!BLAD[kv]) continue
      const n = Math.max(1, Math.round(L)), s = L / n, r = slump(fro + 4000), vrid = Math.atan2(-d[1], d[0])
      // Blad också över de fria ändarna, annars syns de som svarta plattor: en kort bit häck på tvären (inget eget slags gavel, det vore ett ritanrop till)
      for (const [p, u] of [...(i === 1 ? [[a, 1]] : []), ...(i === h.l.length - 1 ? [[b, -1]] : [])] as [Pt, number][]) {
        const q = [p[0] - d[0] * u * 0.03, p[1] - d[1] * u * 0.03], x = q[0] + d[1] * (W / 2 - 0.05), z = q[1] - d[0] * (W / 2 - 0.05), y = hojd(x, z)
        satt('hack', x, y, z, Math.atan2(-d[0], -d[1]), [W - 0.1, h.h, 0.22], Math.min(1.35, Math.max(0.82, Math.sqrt((2 * h.h + W) / 4.4))), tontal(r, ton, 0.07), som, vin, 0, [q[0], y + h.h / 2, q[1]], Math.hypot(h.h, W) / 2)
      }
      for (let k = 0; k < n; k++) {
        const vand = r() < 0.5, t = (k + (vand ? 1 : 0)) * s, x = a[0] + d[0] * t, z = a[1] + d[1] * t, y = hojd(x, z), m = [a[0] + d[0] * (k + 0.5) * s, a[1] + d[1] * (k + 0.5) * s]
        satt('hack', x, y, z, vrid, [vand ? -s : s, h.h, W - 0.06], Math.min(1.35, Math.max(0.82, Math.sqrt((2 * h.h + W) / 4.4))), tontal(r, ton, 0.07), som, vin, (hojd(a[0] + d[0] * (k + (vand ? 0 : 1)) * s, a[1] + d[1] * (k + (vand ? 0 : 1)) * s) - y) / s * (vand ? -1 : 1), [m[0], y + h.h / 2, m[1]], Math.hypot(s, h.h, W) / 2)
      }
    }
  }
  // Buskarna: en tät mitt med tre korta bitar häckblad i kors utanpå (ett eget slags kloss för buskar vore ett ritanrop till). Mitten når ner i marken, annars ser klotet ut att sväva
  for (const [x, z, R, H] of PRYLDATA.buskar) {
    const r = slump(Math.round((x + 500) * 89) + Math.round((z + 500) * 83)), y = hojd(x, z), v = r() * 6.2832
    if (BLAD[kv]) for (let k = 0; k < 3; k++) {
      const a = v + k * 1.0472, l = R * 1.55
      satt('hack', x - Math.cos(a) * l / 2, y - 0.05, z + Math.sin(a) * l / 2, a, [l, H * (0.66 + 0.1 * r()), R * 0.95], Math.min(1.35, Math.max(0.82, Math.sqrt((R + H * 0.5) / 1.4))), tontal(r, [0.86, 0.94, 0.7]), 'lov', 'lovkal', 0, [x, y + H / 2, z], Math.hypot(R, H / 2))
    }
    const kropp = (dx: number, dz: number, br: number, hog: number, rund = false) => kroppar.push({ x: x + dx, z: z + dz, r: R * br, y0: -0.12 * H, h: H * hog, form: 'klot', art: 'hack', ton: [0.55, 0.62, 0.48], rund })
    // En större buske är flera klot i varandra: ett ensamt ser på håll ut som ett kantigt ägg
    if (R < 1.2) kropp(0, 0, 0.78, 0.92)
    else { kropp(0, 0, 0.62, 0.92, R > 1.6); for (let k = 0; k < 4; k++) { const a = v + 0.5 + k * 1.571 + (r() - 0.5) * 0.7, ut = R * (0.42 + 0.14 * r()); kropp(Math.cos(a) * ut, Math.sin(a) * ut, 0.42 + 0.12 * r(), 0.55 + 0.27 * r()) } }
  }
  await paus()

  const flock = new Flock(kortmaterial(kv), vedmaterial(), lag ? 0 : 30, kv === 'hog' ? 2 : 3), egna = new Map<Klossnamn, Fjarran[]>()
  for (const [k, e] of data) if (k !== 'hack') egna.set(k, e.fjarran)
  const skog = skapaSkog(kv, egna, PRYLDATA.skog.map(([x, z, H, slag]) => { const { sort, h } = kortet(slag, H); return [sort, x, z, h] }))
  await paus()
  for (const [k, e] of data) {
    const blad = k === 'hack'
    flock.lagg(k, byggKloss(k, buf, blad ? TAT[kv] * 0.6 : k === 'tall' ? 0.35 : TAT[kv]), e.data, e.klot, blad ? BLAD[kv]! : TRAD[kv], blad || lag ? 0 : 0.1, blad ? undefined : (i) => skog.visa(k, i))
    await paus()
  }
  // Kärnan i den enkla formen i alla kvaliteter: en sjättedel så många trianglar, och bladen utanpå döljer kanterna nära
  const karnor = await byggKarnor(raka, kroppar, karnmaterial(kv, 0.42), 'lag', paus)
  karnor.nat.mesh.renderOrder = 3 // efter lyktornas pölar, som prylarna
  grupp.add(karnor.nat.mesh, flock.grupp, skog.o); if (!lag) grupp.add(...karnor.skuggor)
  grupp.traverse((o) => { if ((o as Mesh).isMesh) o.renderOrder = 3 }) // efter lyktornas pölar (prylar.ts), annars lyser stammarna en halvmeter upp
  // I låg ritas häckarna bara så här långt bort, meter till rutans kant
  const rutor = lag ? karnor.nat.bitar.map((b) => ({ b, alla: b.ix })) : [], inga: Uint32Array[] = [], oga = new Vector3()
  if (import.meta.env.DEV) console.warn(`trakten/vaxter: ${PRYLDATA.trad.length} träd, ${PRYLDATA.skog.length} kort till, ${raka.length} häckbitar`)

  return {
    grupp,
    uppdatera(_dt, _tid, kamera) {
      if (flock.uppdatera(kamera, () => skog.borja())) skog.klart()
      kamera.getWorldPosition(oga)
      for (const { b, alla } of rutor) { const vill = b.klot.center.distanceTo(oga) - b.klot.radius < 70 ? alla : inga; if (b.ix !== vill) b.ix = vill }
      karnor.nat.uppdatera(kamera)
    },
    kasta() { flock.kasta(); grupp.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose() } }) }
  }
}
