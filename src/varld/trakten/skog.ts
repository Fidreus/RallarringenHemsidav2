/**
 * Skogen längst bort i trakten, med samma krontak och träd som runt gatan (gata/mark/fjarrskog.ts). Den lämnar fria stråk för banorna, vägarna och
 * husen. Närmast där man kör står bara enstaka träd med luft emellan, för krontaket är en slät vägg på nära håll. De fina träden längs vägarna kommer ur vaxter.ts.
 */
import karta from '../../../data/karta.json'
import type { Kvalitet } from '../typer'
import { brusCpu } from '../mark/brus'
import { F, KVAR, avstGatan, avstRekt, iRam, mjuk, takytor, urRam, type Karta } from '../gata/mark/former'
import type { P2 } from '../gata/data'
import type { Skogsplats } from '../gata/mark/fjarrskog'
import { TRAKTHINDER } from './hinder'
import { banavst, iTrakten } from './omrade'

const RUTA = 24

export function traktskog(k: Karta, kval: Kvalitet): Skogsplats {
  // Husen och de öppna ytorna i rutor, så att frågan går fort
  const kanter = (lista: P2[][], ut: number) => {
    const m = new Map<number, P2[][]>()
    for (const p of lista) {
      const xs = p.map((q) => q[0]), zs = p.map((q) => q[1])
      for (let i = Math.floor((Math.min(...xs) - ut) / RUTA); i <= Math.floor((Math.max(...xs) + ut) / RUTA); i++) for (let j = Math.floor((Math.min(...zs) - ut) / RUTA); j <= Math.floor((Math.max(...zs) + ut) / RUTA); j++) { const n = i * 1000 + j, l = m.get(n); if (l) l.push(p); else m.set(n, [p]) }
    }
    return (X: number, Z: number) => { let d = 99; for (const p of m.get(Math.floor(X / RUTA) * 1000 + Math.floor(Z / RUTA)) ?? []) d = Math.min(d, tillYta(p, X, Z)); return d }
  }
  const hus = kanter([...takytor(false), ...TRAKTHINDER.hus.map((h) => h.map(iRam))], 24)
  // Ängen väster om Kungsgårdsvägen i norr är igenvuxen: på fotona står skogen tät ända fram till vägen
  const oppet = kanter((karta.ytor as { id: number; slag: string; kontur: number[][] }[]).filter((y) => y.id !== 221368931).filter((y) => y.slag === 'grass' || y.slag === 'meadow' || y.slag === 'playground').map((y) => y.kontur.map(iRam)), 8)
  /** Avståndet till närmaste väg i kartan, upp till en dryg meter: längre bort provas några punkter runt om. */
  const vag = (X: number, Z: number, r: number) => { for (let a = 0; a < 8; a++) { const x = X + Math.cos(a * 0.785) * r, z = Z + Math.sin(a * 0.785) * r; if (Math.max(k.prov(F.asfalt, x, z), k.prov(F.grus, x, z), k.prov(F.marksten, x, z), k.prov(F.sten, x, z)) > -0.9) return true } return false }
  // Längst ut växer skogen ihop över vägarna, så att ingen av dem slutar i tomma luften
  const vid = (X: number, Z: number) => banavst(X, Z) < 106 && (Math.max(k.prov(F.asfalt, X, Z), k.prov(F.grus, X, Z), k.prov(F.marksten, X, Z), k.prov(F.sten, X, Z)) > -1.2 || vag(X, Z, 2.2))
  const skog = (X: number, Z: number) => {
    if (avstRekt(X, Z, KVAR) < 6) return 0
    const b = banavst(X, Z), kant = mjuk(44, 66, b + 26 * (brusCpu(0, X, Z, 95) - 0.5) + 12 * (brusCpu(2, X, Z, 31) - 0.5))
    if (!kant) return 0
    const h = hus(X, Z), gata = mjuk(60, 90, avstGatan(...urRam(X, Z)))
    return kant * gata * mjuk(13, 20, h) * mjuk(-3, 4, oppet(X, Z)) * (vid(X, Z) ? 0 : 1)
  }
  // Krontaket ligger längst in, bakom många rader träd: det är bara till för att man inte ska se igenom skogen
  const tak = (X: number, Z: number) => { const b = banavst(X, Z); if (b < 108) return 0; const s = skog(X, Z); return s && s * mjuk(110, 124, b + 14 * (brusCpu(1, X, Z, 60) - 0.5)) * mjuk(18, 28, hus(X, Z)) * (b < 112 && vag(X, Z, 5) ? 0 : 1) }
  return {
    mitt: [20, 0], radie: 545, inom: (X, Z, m) => iTrakten(X, Z, m - 12), skog, tak,
    fri: (X, Z) => banavst(X, Z) > 40 && hus(X, Z) > 8 && !vid(X, Z),
    avst: { lag: 11, mellan: 8.6, hog: 7.2 }[kval], steg: { lag: 28, mellan: 20, hog: 14 }[kval]
  }
}
/** Meter till en sluten kontur, negativt innanför. */
function tillYta(p: readonly P2[], x: number, z: number) {
  let d = 1e9, i = false
  for (let a = 0, b = p.length - 1; a < p.length; b = a++) {
    const ex = p[b][0] - p[a][0], ez = p[b][1] - p[a][1], wx = x - p[a][0], wz = z - p[a][1], t = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez || 1)))
    d = Math.min(d, Math.hypot(wx - ex * t, wz - ez * t))
    if (p[a][1] > z !== p[b][1] > z && x < (ex * (z - p[a][1])) / ez + p[a][0]) i = !i
  }
  return i ? -d : d
}
