/** Datorspelarnas väg över fältet: ett rutnät i fältets egna mått (fram och höger sett från röda laget), A* och en rät linje där det går. */
import { franRod } from './falt'
import type { Fysik } from './fysik'
import { MATT, type Falt, type P2 } from './typer'

const RUTA = 0.3, MARGINAL = 0.05, NARA = 0.3

export function skapaSokvag(falt: Falt, fysik: Fysik) {
  const D = { x: Math.sin(falt.rikt), z: Math.cos(falt.rikt) }, [X0, Z0] = franRod(0, 0)
  const fram = (x: number, z: number) => (x - X0) * D.x + (z - Z0) * D.z, hoger = (x: number, z: number) => -(x - X0) * D.z + (z - Z0) * D.x
  const F = falt.grans.map((p) => fram(p[0], p[1])), H = falt.grans.map((p) => hoger(p[0], p[1])), f0 = Math.min(...F), h0 = Math.min(...H)
  const nf = Math.ceil((Math.max(...F) - f0) / RUTA), nh = Math.ceil((Math.max(...H) - h0) / RUTA), N = nf * nh
  const px = new Float32Array(N), pz = new Float32Array(N)
  for (let i = 0; i < N; i++) [px[i], pz[i]] = franRod(f0 + ((i % nf) + 0.5) * RUTA, h0 + (Math.floor(i / nf) + 0.5) * RUTA)
  /** 0 = går, 1 = trångt (kostar lite mer), 2 = bara precis (nästan aldrig, men den som hamnat i en springa måste kunna komma ut), 3 = stängt. */
  const lage = new Uint8Array(N), R = MATT.radie + MARGINAL
  const mat = (i: number) => { lage[i] = !fysik.ledigt(px[i], pz[i], MATT.radie) ? 3 : !fysik.ledigt(px[i], pz[i], R) ? 2 : fysik.ledigt(px[i], pz[i], R + NARA) ? 0 : 1 }
  for (let i = 0; i < N; i++) mat(i)
  /** Rutorna runt varje mur, som mäts om när den rasat eller lagats. */
  const kring = fysik.murar.map((m) => { const l: number[] = []; for (let i = 0; i < N; i++) if (Math.hypot(px[i] - m.x, pz[i] - m.z) < m.r + 1) l.push(i); return l })
  const ruta = (x: number, z: number) => { const a = Math.floor((fram(x, z) - f0) / RUTA), b = Math.floor((hoger(x, z) - h0) / RUTA); return a < 0 || b < 0 || a >= nf || b >= nh ? -1 : b * nf + a }
  /** Närmaste ruta som går att stå i, och helst en som går att nå härifrån: den som klämt sig in i en springa ska ut samma väg, inte genom muren. */
  function oppen(x: number, z: number) {
    const i = ruta(x, z)
    if (i >= 0 && lage[i] < 2) return i
    let b = -1, d = 9, nara = -1, e0 = 9
    for (let j = 0; j < N; j++) {
      if (lage[j] > 1) continue
      const e = (px[j] - x) ** 2 + (pz[j] - z) ** 2
      if (e < e0) { e0 = e; nara = j }
      if (e < d && fritt(x, z, px[j], pz[j])) { d = e; b = j }
    }
    return b < 0 ? nara : b
  }
  const fritt = (ax: number, az: number, bx: number, bz: number) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1); for (let i = 1; i <= n; i++) if (!fysik.ledigt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, MATT.radie - 0.03)) return false; return true }
  function rakt(ax: number, az: number, bx: number, bz: number) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15)
    for (let i = 1; i < n; i++) { const j = ruta(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n); if (j < 0 || lage[j] > 1) return false }
    return true
  }
  /** Går det att stå just här? Mäts på punkten och inte på rutan: platserna tätt bakom en mur är små. */
  const oppet = (x: number, z: number) => fysik.ledigt(x, z, MATT.radie + 0.02)
  const g = new Float32Array(N), fran = new Int32Array(N), klar = new Uint8Array(N), hog = new Int32Array(N * 8), prio = new Float32Array(N * 8)
  const GRANNAR = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]] as const
  /** Vägen från a till b utan a, eller null. `fara` = extra kostnad per ruta, för den som vill ta en omväg. */
  function sok(ax: number, az: number, bx: number, bz: number, fara?: (x: number, z: number) => number): P2[] | null {
    const a = oppen(ax, az), b = oppen(bx, bz)
    if (a < 0 || b < 0) return null
    if (!fara && ruta(ax, az) === a && rakt(ax, az, px[b], pz[b])) return [[bx, bz]]
    g.fill(1e9); klar.fill(0)
    const bf = b % nf, bh = Math.floor(b / nf), h = (i: number) => { const u = Math.abs((i % nf) - bf), v = Math.abs(Math.floor(i / nf) - bh); return Math.max(u, v) + 0.414 * Math.min(u, v) }
    let n = 0
    const in_ = (i: number, p: number) => { let k = n++; while (k) { const u = (k - 1) >> 1; if (prio[u] <= p) break; hog[k] = hog[u]; prio[k] = prio[u]; k = u } hog[k] = i; prio[k] = p }
    const ut = () => { const i = hog[0], e = hog[--n], p = prio[n]; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && prio[c + 1] < prio[c]) c++; if (prio[c] >= p) break; hog[k] = hog[c]; prio[k] = prio[c]; k = c } hog[k] = e; prio[k] = p; return i }
    g[a] = 0; fran[a] = -1; in_(a, h(a))
    while (n) {
      const i = ut()
      if (i === b) break
      if (klar[i]) continue
      klar[i] = 1
      const u = i % nf, v = Math.floor(i / nf)
      for (const [df, dh, l] of GRANNAR) {
        const c = u + df, d = v + dh
        if (c < 0 || d < 0 || c >= nf || d >= nh) continue
        const j = d * nf + c
        if (lage[j] === 3 || klar[j] || (df && dh && lage[v * nf + c] === 3 && lage[d * nf + u] === 3)) continue
        const k = g[i] + l * (1 + [0, 0.6, 6][lage[j]] + (fara ? fara(px[j], pz[j]) : 0))
        if (k < g[j] && n < hog.length - 1) { g[j] = k; fran[j] = i; in_(j, k + h(j)) }
      }
    }
    if (g[b] > 1e8) return null
    const l: number[] = []
    for (let i = b; i >= 0; i = fran[i]) l.push(i)
    l.reverse()
    // Dra snöret: hoppa över allt som går att gå rakt förbi. Med fara behålls fler punkter, annars genar den tillbaka
    const ut_: P2[] = []
    let x = ax, z = az, i = 0
    if (ruta(ax, az) !== a) { x = px[a]; z = pz[a]; ut_.push([x, z]) }
    while (i < l.length - 1) {
      let j = Math.min(l.length - 1, i + (fara ? 6 : 60))
      while (j > i + 1 && !rakt(x, z, px[l[j]], pz[l[j]])) j--
      i = j; x = px[l[j]]; z = pz[l[j]]; ut_.push([x, z])
    }
    if (ut_.length && oppet(bx, bz)) ut_[ut_.length - 1] = [bx, bz]
    return ut_.length ? ut_ : [[px[b], pz[b]]]
  }
  return { sok, rakt, fram, hoger, mur: (i: number) => { for (const j of kring[i]) mat(j) }, oppet }
}
