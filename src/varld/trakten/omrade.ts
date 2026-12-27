/**
 * Vad traktens mark täcker och hur fint den ritas. Kartan, nätet och materialen är gatans egna (gata/mark): här står bara vad som ligger var. Husramen
 * för nr 66 där inget annat sägs.
 */
import karta from '../../../data/karta.json'
import type { Kvalitet } from '../typer'
import type { P2 } from '../gata/data'
import { AVLAST, EGNA_YTOR, F, KVAR, MITT, RADIE, avstRekt, iKvar, iRam, klamp, mjuk, nedkort, takytor, urRam, vagnat, type Hal, type Karta, type Omrade } from '../gata/mark/former'
import type { Natram, Rutplan } from '../gata/mark/nat'
import { ovardat, vallruta } from '../gata/vall'
import { BANLINJER } from '../banlinjer'
import { TRAKTHINDER } from './hinder'
import { infarter } from './infarter'
import { AFFAR, AFFARSLANK, AFFARSVAG, HOVS, REFUGER, TRAKTYTOR, tillBanan, traktvagar } from './vagar'

/** Den täta delen av kartan: banorna och fyrtio meter runt om dem. */
const INRE: Hal = { x0: -418, x1: 462, z0: -218, z1: 202 }, YTTRE: Hal = { x0: -508, x1: 562, z0: -308, z1: 298 }
/** Marken räcker så här långt utanför banan, meter. */
const UTANFOR = 130

// --- Avståndet till banorna, i ett grovt nät -----------------------------------------------------------------------------------------
const AS = 8, AX = -544, AZ = -344, AB = 144, AH = 88, avst = new Float32Array(AB * AH)
{
  const p = BANLINJER.flatMap((b) => b.linje.filter((_, i) => i % 2 === 0).map(([x, z]) => iRam([x, z])))
  for (let j = 0; j < AH; j++) for (let i = 0; i < AB; i++) { let m = 1e9; const X = AX + i * AS, Z = AZ + j * AS; for (const [x, z] of p) { const d = (x - X) ** 2 + (z - Z) ** 2; if (d < m) m = d } avst[j * AB + i] = Math.sqrt(m) }
}
/** Meter till närmaste långa bana. */
export function banavst(X: number, Z: number) {
  const u = klamp((X - AX) / AS, 0, AB - 1.001), v = klamp((Z - AZ) / AS, 0, AH - 1.001), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, n = j * AB + i
  return (avst[n] * (1 - s) + avst[n + 1] * s) * (1 - t) + (avst[n + AB] * (1 - s) + avst[n + AB + 1] * s) * t
}
/** Finns det mark här? Samma cirkel som gatans, och så långt banan behöver utanför den. */
export const iTrakten = (X: number, Z: number, marginal = 0) => Math.hypot(X - MITT[0], Z - MITT[1]) < RADIE - 15 - marginal || banavst(X, Z) < UTANFOR - marginal

const cirkel = (x: number, z: number, r: number, n = 64): P2[] => Array.from({ length: n }, (_, i): P2 => [x + Math.cos((i / n) * 2 * Math.PI) * r, z + Math.sin((i / n) * 2 * Math.PI) * r])

export function skapaOmrade(kval: Kvalitet): Omrade {
  // Gatans snövallar är breda efter dess nät, traktens efter sitt. De går ihop på några meter
  const nara = kval === 'hog' ? 1 : kval === 'mellan' ? 1.5 : 2.1, har = kval === 'hog' ? 1.6 : kval === 'mellan' ? 2.4 : 4
  const parkering = (karta.ytor as { slag: string; kontur: number[][] }[]).filter((y) => y.slag === 'parking' && y.kontur.some(([x, z]) => tillBanan(x, z) < 150)).map((y) => ({ slag: 'asfalt' as const, poly: y.kontur.map(iRam) }))
  return {
    inne: kval === 'lag' ? 0.8 : kval === 'mellan' ? 0.5 : 0.4, ute: kval === 'hog' ? 1.25 : 2.5, inre: INRE, yttre: YTTRE, spar: 1,
    vagar: vagnat(traktvagar(), AVLAST, 5),
    egna: [...parkering, ...EGNA_YTOR.map((y) => ({ ...y, poly: y.poly.map(iRam) })), ...TRAKTYTOR.map((y) => ({ ...y, poly: y.poly.map(iRam) })), ...infarter().map((p) => ({ slag: 'asfalt' as const, poly: p.map(iRam) }))],
    tak: () => [...takytor(false), ...TRAKTHINDER.hus.map((h) => h.map(iRam))],
    grov: (X, Z) => nara + (har - nara) * mjuk(1, 14, avstRekt(X, Z, KVAR)),
    med: (p) => p.some(([X, Z]) => avstRekt(X, Z, KVAR) > -2),
    *ovanpa(mala, bit) {
      for (const p of [AFFARSVAG, AFFARSLANK, ...REFUGER.flatMap((r) => (r.malad ? [r.malad] : []))]) mala(p.map(iRam), F.asfalt)
      yield
      for (const r of [HOVS, AFFAR]) {
        mala(cirkel(r.x, r.z, r.sten).map(iRam), -1)
        bit(cirkel(r.x, r.z, r.sten).map(iRam), 'marksten', '#8F8C86')
        mala(cirkel(r.x, r.z, r.gras).map(iRam), -1)
        yield
      }
    }
  }
}

/** Fina rutor där vägkanten och snövallen syns från banan, stora där bara skogen står. */
export async function traktplan(k: Karta, kval: Kvalitet, paus: () => Promise<void> | void): Promise<Rutplan> {
  const q = kval === 'hog' ? 0 : kval === 'mellan' ? 1 : 2
  // Meter per ruta vid vägkanten, på vägen och i gräset: inom 14 m från banan, 34 m, 80 m och längre bort
  const KANT = [[1, 2, 4, 8], [2, 8, 8, 16], [8, 8, 16, 32]][q], VAG = [[4, 4, 8, 16], [8, 8, 16, 32], [16, 16, 32, 32]][q], GRAS = [[8, 8, 16, 32], [16, 16, 32, 32], [32, 32, 32, 32]][q], FEL = [0.02, 0.04, 0.07][q]
  const x0 = YTTRE.x0 + 2, x1 = YTTRE.x1 - 2, z0 = YTTRE.z0 + 2, z1 = YTTRE.z1 - 2, nx = x1 - x0, nz = z1 - z0, vill = new Float32Array(nx * nz).fill(32), slag = new Uint8Array(nx * nz)
  for (let j = 0; j < nz; j++) {
    if (j % 16 === 0) await paus()
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i, X = x0 + i + 0.5, Z = z0 + j + 0.5
      if (iKvar(X, Z)) continue
      const v = k.prov(F.asfalt, X, Z), h = Math.max(k.prov(F.marksten, X, Z), k.prov(F.sten, X, Z), k.prov(F.tra, X, Z)), d = banavst(X, Z), z = d < 14 ? 0 : d < 34 ? 1 : d < 80 ? 2 : 3, ute = avstRekt(X, Z, INRE) > 0, r = ute ? 1.27 : 0.9
      slag[n] = (v > -r ? 1 : 0) | (h > -r ? 2 : 0) | (Math.max(v, h) < r ? 4 : 0)
      const kant = Math.abs(v + 0.35)
      let w = kant < 0.9 ? KANT[z] : v > 0 ? VAG[z] : GRAS[z]
      const [x, y] = urRam(X, Z)
      // Där banan går över gräs är det nedkört i mitten
      if (!z && nedkort(k, X, Z) > 0.15) w = kval === 'lag' ? 2 : 1
      vill[n] = Math.min(w, ovardat(x, y) > 0.3 ? vallruta(x, y, kval) * 2 : 32, avstRekt(X, Z, KVAR) < 6 ? 8 : 32)
    }
  }
  return { x0, z0, nx, nz, vill, slag, slapp: (X, Z) => { const d = banavst(X, Z); return FEL * (d < 10 ? 1 : d < 34 ? 4 : d < 80 ? 10 : 18) } }
}

const DEL = 104
/** Delarna är rutor på hundra meter, så att bara det framför kameran ritas. */
export const traktram = (skarv: Natram['skarv'], halen: readonly Hal[]): Natram => ({
  halv: 1024, skarv, halen, del: (X, Z) => Math.floor((X + 1040) / DEL) * 100 + Math.floor((Z + 1040) / DEL),
  utom: (X, Z, s) => { const a = X + s / 2, b = Z + s / 2; return !iTrakten(a, b, -s * 0.7) }
})
