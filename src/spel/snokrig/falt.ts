/**
 * Slagfältet i triangeln mitt emot nr 66: forten, skydden, drivorna och gränsen. Ren räkning utan three, så att reglerna går att prova utan webbläsare.
 * Det som redan står där (granen, björkarna, renarna, lyktorna) hämtas ur gatan, så att det alltid stämmer med bilden.
 */
import { vaggarOchStolpar } from '../../varld/gata/vaggar'
import { TRIANGEL } from '../../varld/tomt'
import { slump } from '../../varld/slump'
import type { Lage } from '../../varld/typer'
import { lastarvagar } from './lastarvag'
import type { Bas, Bit, Falt, Hinder, LagId, Mur, P2 } from './typer'

const ROD: P2 = [-31.2, 6.15], BLA: P2 = [-21.6, -6.8]
const KANT = 0.9 //    meter från gräskanten in till gränsen: ingen ska ut på gatan
const BAKOM = 3.6, SIDAN = 9.5 // så långt bakom forten och åt sidan från mitten man får gå
const RADIE = 2.35 //  murens avstånd från fortets mitt
const BORD = 0.42 //   bordet med chokladen står i vägen som en rund pelare

// Samma tal som HUS66 i varld/plats.ts, som inte går att läsa utan three
const C = Math.cos(1.647), S = Math.sin(1.647), ur66 = ([X, Z]: readonly number[]): P2 => [X * C + Z * S - 53.092, -X * S + Z * C + 29.774]
const dx = BLA[0] - ROD[0], dz = BLA[1] - ROD[1], L = Math.hypot(dx, dz), D = { x: dx / L, z: dz / L }, H = { x: -D.z, z: D.x } // H = höger sett från röda laget
/** Så långt framför det röda fortet och åt höger sett därifrån. */
export const franRod = (fram: number, hoger: number): P2 => [ROD[0] + D.x * fram + H.x * hoger, ROD[1] + D.z * fram + H.z * hoger]

/** Skär bort det av ytan som ligger på fel sida om linjen: kvar blir (p - a) · n >= 0. */
const skar = (p: readonly P2[], a: P2, nx: number, nz: number): P2[] => p.flatMap((q, i) => {
  const r = p[(i + 1) % p.length], u = (q[0] - a[0]) * nx + (q[1] - a[1]) * nz, v = (r[0] - a[0]) * nx + (r[1] - a[1]) * nz
  const skarning: P2[] = u * v < 0 ? [[q[0] + ((r[0] - q[0]) * u) / (u - v), q[1] + ((r[1] - q[1]) * u) / (u - v)]] : []
  return u >= 0 ? [q, ...skarning] : skarning
})
function granslinje(): P2[] {
  const h = (fram: number, hoger: number) => franRod(fram, hoger)
  let p: P2[] = [h(-BAKOM, -SIDAN), h(L + BAKOM, -SIDAN), h(L + BAKOM, SIDAN), h(-BAKOM, SIDAN)]
  const [sydost, nordost] = [ur66(TRIANGEL[0]), ur66(TRIANGEL[1])], t = TRIANGEL.map(ur66)
  // Bara sidorna som kan nå fältet: östra och västra kanten
  for (const [a, b] of [[sydost, nordost], [t[4], t[5]]] as const) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = -30, mz = 0
    let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l
    if ((mx - a[0]) * nx + (mz - a[1]) * nz < 0) { nx = -nx; nz = -nz }
    p = skar(p, [a[0] + nx * KANT, a[1] + nz * KANT], nx, nz)
  }
  return p
}

/** Vad en mur är byggd av på vintern och på sommaren. */
const BYGGE = { jul: { slag: 'block', n: 11, rader: 4, b: 0.6, h: 0.33, d: 0.42 }, dag: { slag: 'bal', n: 7, rader: 3, b: 0.95, h: 0.42, d: 0.46 } } as const

export function skapaFalt(arstid: Lage, nyar = false): Falt {
  const murar: Mur[] = [], bitar: Bit[] = [], r = slump(1207), M = BYGGE[arstid]
  const mur = (m: Mur) => murar.push(m) - 1
  /** Lägger en bit. Den vilar på de bitar i raden under som den når över. */
  const lagg = (nr: number, slag: Bit['slag'], rad: number, x: number, z: number, rikt: number, b: number, h: number, d: number) => {
    const under = rad ? bitar.filter((q) => q.mur === nr && q.rad === rad - 1 && Math.hypot(q.x - x, q.z - z) < (q.b + b) * 0.42).map((q) => q.id) : []
    bitar.push({ id: bitar.length, slag, mur: nr, rad, x, z, y: h * (rad + 0.5), rikt: rikt + (r() - 0.5) * 0.06, b, h, d, under })
  }
  const rikt = Math.atan2(D.x, D.z), fort = (lag: LagId): Bas => {
    const [x, z] = lag ? BLA : ROD, mot = lag ? rikt + Math.PI : rikt, nr = mur({ slag: 'fort', lag, x, z, rikt: mot, besok: null })
    const plats = (fram: number, hoger: number): P2 => [x + Math.sin(mot) * fram - Math.cos(mot) * hoger, z + Math.cos(mot) * fram + Math.sin(mot) * hoger]
    // Muren: en båge mot motståndarna, med krenelering överst och ett torn i varje ände. Varannan rad slutar med en halv bit, så att inget hänger ut över raden under
    for (let rad = 0; rad < M.rader; rad++) {
      const n = M.n + (rad % 2)
      for (let i = 0; i < n; i++) {
        if (rad === 2 && (i === 0 || i === n - 1 || (M.rader === 3 && i % 3 === 2))) continue
        if (rad === 3 && (i < 2 || i > n - 3 || i % 3 === 1)) continue
        const halv = rad === 1 && (i === 0 || i === n - 1), fran = i - (n - 1) / 2, a = mot + ((halv ? fran - Math.sign(fran) / 4 : fran) / M.n) * 2.75
        lagg(nr, M.slag, rad, x + Math.sin(a) * RADIE, z + Math.cos(a) * RADIE, a, halv ? M.b / 2 : M.b, M.h, M.d - rad * 0.02)
      }
    }
    // Den första platsen är spelarens: i öppningen bredvid muren, så att den som går rakt fram kommer ut på fältet
    return { lag, x, z, rikt: mot, flagga: plats(-0.3, -2.3), varm: plats(-1.5, 1.2), varmradie: 1.5, platser: [plats(0, 2.95), plats(0.9, -1), plats(0.1, 1.3), plats(-0.5, -0.5)] }
  }
  const baser = [fort(0), fort(1)] as const
  // Skydden mitt på fältet, lika för båda lagen: samma plats sett från var sitt fort
  for (const [fram, hoger, vrid] of [[4.9, -2.8, -0.3], [4.7, 2.95, 0.25]]) for (const fran of [0, 1]) {
    const p = franRod(fran ? L - fram : fram, fran ? -hoger : hoger), mot = rikt + vrid + (fran ? Math.PI : 0), nr = mur({ slag: 'skydd', lag: null, x: p[0], z: p[1], rikt: mot, besok: null })
    const rader = arstid === 'jul' ? [4, 3, 2] : [2, 2, 2]
    rader.forEach((n, rad) => { for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * M.b; lagg(nr, M.slag, rad, p[0] - Math.cos(mot) * s, p[1] + Math.sin(mot) * s, mot, M.b, arstid === 'jul' ? 0.37 : 0.42, M.d + 0.04) } })
  }
  // Drivorna som Johnny skjuter in från gatan. Båda ligger på mittlinjen, så att de är till lika stor nytta för båda lagen
  for (const [besok, hoger, vrid] of [[0, -1.4, -0.1], [1, 2.15, 0.3]] as const) {
    const p = franRod(L / 2, hoger), mot = rikt + vrid, nr = mur({ slag: 'driva', lag: null, x: p[0], z: p[1], rikt: mot, besok })
    ;[4, 3, 2].forEach((n, rad) => { for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * 0.62; lagg(nr, 'driva', rad, p[0] - Math.cos(mot) * s, p[1] + Math.sin(mot) * s, mot, 0.64, 0.38, 1.3 - rad * 0.35) } })
  }
  const hinder: Hinder[] = vaggarOchStolpar(arstid).stolpar.filter((q) => q.x > -46 && q.x < -10 && q.z > -18 && q.z < 18)
    .map((q) => ({ x: q.x, z: q.z, r: q.r, h: q.slag === 'trad' ? (q.r > 1.5 ? 9 : 4) : q.slag === 'lykta' ? 6 : 0.9, slag: q.slag === 'trad' ? (q.r > 1.5 ? 'gran' : 'trad') : 'annat' }))
  for (const b of baser) hinder.push({ x: b.varm[0], z: b.varm[1], r: BORD, h: 0.8, slag: 'annat' })
  const lastarvagar_ = lastarvagar(franRod, rikt, L)
  return { arstid, nyar, mitt: franRod(L / 2, 0), rikt, langd: L, grans: granslinje(), baser, murar, bitar, hinder, lastarvag: lastarvagar_[0].in_, lastarvagar: lastarvagar_ }
}
