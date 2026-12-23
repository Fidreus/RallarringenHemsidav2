// Tvåkupiga betongpannor, lagda rad för rad, och nockpannor.
import { avst, bas, brus2, dela, enhet, kryss, plus, ton, utanfor, type Halvplan, type Horn, type Nat, type V3, type V4 } from './geo'

export const PANNA = { bredd: 0.3, langd: 0.375, tjock: 0.024, kupa: 0.036 }

/** Ett takfall. (u, v): u längs takfoten åt höger sett utifrån, v uppför taket. Ytan vid h = 0 är pannornas medelhöjd. */
export interface Takfall {
  o: V3
  u: V3
  v: V3
  n: V3
  /** Pannornas utbredning i u och takfallets längd i v. */
  u0: number
  u1: number
  L: number
  /** Halvplan som pannorna klipps mot, och konvexa områden som tas bort. */
  inom: Halvplan[]
  bort: Halvplan[][]
}
export const takfall = (o: V3, u: V3, lutning: number, upp: V3, rest: Omit<Takfall, 'o' | 'u' | 'v' | 'n'>): Takfall => {
  const a = (lutning * Math.PI) / 180, v: V3 = [upp[0] * Math.cos(a), Math.sin(a), upp[2] * Math.cos(a)]
  return { o, u, v, n: enhet(kryss(u, v)), ...rest }
}
export const paTak = (t: Takfall) => bas(t.o, t.u, t.v, t.n)

/** Kupprofil: breda rundade ryggar och smala rännor, medelvärde nära 0. */
export const kupa = (a: number) => { const s = 0.5 - 0.5 * Math.cos((a / 0.15) * Math.PI * 2); return PANNA.kupa * (1 - (1 - s) ** 1.7) - 0.022 }
const dkupa = (a: number) => (kupa(a + 0.001) - kupa(a - 0.001)) / 0.002
/** Kupans delning, om framkanten har en egen läpp, och om läppens kant är rundad. */
interface Form { s: number[]; lapp?: boolean; rund?: boolean }
const FIN: Form = { s: [0, 0.13, 0.32, 0.68, 0.87], lapp: true, rund: true }, MELLAN: Form = { s: [0, 0.18, 0.5, 0.82], lapp: true }, GROV: Form = { s: [0, 0.25, 0.75], lapp: true }, PLAN: Form = { s: [0.25, 0.75] }, SLAT: Form = { s: [0] } // de två sista är plana: normalerna eller bara färgen visar kuporna
export type Pannform = 'nara' | 'mellan' | 'lag' | 'bak'
/** Rad 0 ligger vid takfoten. Bara de nedersta raderna ses på nära håll. */
const formen = (d: Pannform, rad: number): Form => (d === 'nara' ? (rad < 3 ? FIN : MELLAN) : d === 'mellan' ? (rad < 3 ? MELLAN : GROV) : d === 'bak' ? SLAT : rad ? PLAN : GROV)

/** `dold` tar emot pannorna som ligger helt under snön när den är som djupast, `bar` säger vilka som syns ändå. */
export interface PannVal { form: Pannform; farg: V3; patina?: (u: number, v: number) => number; rnd: () => number; dold?: Nat; bar?: (u: number, v: number) => boolean; /** Lägg bara så här många rader från takfoten. */ antal?: number }

export function laggPannor(synliga: Nat, t: Takfall, val: PannVal) {
  const { rnd } = val, rader = Math.round(t.L / PANNA.langd), L = t.L / rader, kol = Math.max(1, Math.round((t.u1 - t.u0) / PANNA.bredd)), B = (t.u1 - t.u0) / kol, P = paTak(t), k = B / 0.3
  const klipp = [...t.inom.map((h) => [h]), ...t.bort].flat(), fro = Math.round(t.o[0] * 7 + t.o[2] * 13 + t.n[0] * 31)
  // Regnvattnet drar smuts i långa stråk nerför taket, tvärs över pannorna
  const strak = (u: number, v: number) => Math.min(1, Math.max(0, 0.5 + 0.42 * brus2(u * 5.3, v * 0.4, fro) + 0.34 * brus2(u * 1.7, v * 0.24, fro + 1)))
  for (let r = 0; r < Math.min(rader, val.antal ?? rader); r++) {
    const radfel = brus2(r * 3.7, 1.3) * 0.004, { s, lapp, rund } = formen(val.form, r), a = [...s.map((x) => x * 0.15), ...s.map((x) => 0.15 + x * 0.15), 0.3 + s[0] * 0.15], hp = a.map(kupa), dh = a.map(dkupa)
    for (let c = 0; c < kol; c++) {
      const u = t.u0 + c * B, v = r * L, mu = u + B / 2, mv = v + L / 2
      if (t.bort.some((o) => o.every((h) => avst(h, mu, mv) > 0.26)) || t.inom.some((h) => avst(h, mu, mv) < -0.26)) continue
      const nara = klipp.some((h) => Math.abs(avst(h, mu, mv)) < 0.27), nat = val.dold && !val.bar?.(mu, mv) ? val.dold : synliga
      const lyft = (rnd() - 0.5) * 0.005, roll = (rnd() - 0.5) * 0.008, glid = radfel + (rnd() - 0.5) * 0.007, vrid = (rnd() - 0.5) * 0.012, sl = rnd()
      // Någon enstaka panna är utbytt eller har mörknat mer än de andra
      const bland = ton(val.farg, 0.88 + rnd() * 0.2 + (sl < 0.03 ? -0.34 : sl > 0.982 ? 0.2 : 0) + brus2(u * 0.6, v * 0.6, 5) * 0.07), f: V3 = [bland[0], bland[1] * (0.98 + rnd() * 0.04), bland[2] * (0.97 + rnd() * 0.06)]
      const pat = val.patina?.(mu, mv) ?? 0, uv: [number, number] = [rnd() * 7, rnd() * 7]
      // ned: 0 = ovansida, 1 = läppens nederkant, 2 = framkantens rundning
      const horn = (i: number, bak: number, ned: number): Horn => {
        const x = u + a[i] * k, y = v + glid * (1 - bak) + vrid * (a[i] - 0.15) + bak * L + (rund && !ned && !bak ? 0.009 : 0), h = ned === 1 ? hp[i] - 0.006 : hp[i] + lyft * (1 - bak) + roll * (a[i] - 0.15) * 2 + PANNA.tjock * (1 - bak) - (ned === 2 ? 0.0065 : 0)
        const p = P(x, y, h), q = ned === 1 ? -0.94 : ned ? -0.72 : PANNA.tjock / L, w = ned === 1 ? 0.34 : ned ? 0.7 : 1, d = ned === 1 ? 0.1 : dh[i]
        // Normalen lutar framåt: varje panna vilar på den under
        const n = enhet([t.n[0] * w - t.u[0] * d - t.v[0] * q, t.n[1] * w - t.u[1] * d - t.v[1] * q, t.n[2] * w - t.u[2] * d - t.v[2] * q])
        return [...p, ...n, x + uv[0], y + uv[1] + (ned === 1 ? 0.03 : 0), ...f, a[i] / 0.375, ned === 1 ? 0.5 : ned ? 0.02 : bak, pat, strak(x, y)]
      }
      const bitar: Horn[][] = []
      const over = a.map((_, i) => horn(i, 0, 0)), bakre = a.map((_, i) => horn(i, 1, 0)), lapp0 = a.map((_, i) => horn(i, 0, 1)), rundning = rund ? a.map((_, i) => horn(i, 0, 2)) : over
      const lapp1 = lapp0.map((l, i) => { const o = rundning[i]; return [o[0], o[1], o[2], l[3], l[4], l[5], l[6], l[7] - 0.03, ...l.slice(8)] })
      if (!nara) {
        const lagg = (x: Horn[], y: Horn[]) => {
          const b = nat.p.length / 3
          for (const h of [...x, ...y]) nat.horn([h[0], h[1], h[2]], [h[3], h[4], h[5]], h[6], h[7], [h[8], h[9], h[10]], [h[11], h[12], h[13], h[14]])
          for (let i = 0; i < a.length - 1; i++) { const m = b + a.length; nat.i.push(b + i, b + i + 1, m + i + 1, b + i, m + i + 1, m + i) }
        }
        lagg(over, bakre)
        if (rund) lagg(rundning, over)
        if (lapp) lagg(lapp0, lapp1)
        continue
      }
      for (let i = 0; i < a.length - 1; i++) bitar.push([over[i], over[i + 1], bakre[i + 1], bakre[i]], ...(lapp ? [[lapp0[i], lapp0[i + 1], lapp1[i + 1], lapp1[i]]] : []), ...(rund ? [[rundning[i], rundning[i + 1], over[i + 1], over[i]]] : []))
      const U = (h: Horn) => (h[0] - t.o[0]) * t.u[0] + (h[1] - t.o[1]) * t.u[1] + (h[2] - t.o[2]) * t.u[2], W = (h: Horn) => (h[0] - t.o[0]) * t.v[0] + (h[1] - t.o[1]) * t.v[1] + (h[2] - t.o[2]) * t.v[2]
      let ut = bitar
      for (const h of t.inom) ut = ut.map((q) => dela(q, (e) => avst(h, U(e), W(e)))[0]).filter((q) => q.length)
      for (const o of t.bort) ut = ut.flatMap((q) => utanfor(q, o.map((h) => (e: Horn) => avst(h, U(e), W(e)))))
      ut.forEach((q) => nat.polygonHorn(q))
    }
  }
}

/** Nockpannor från A till B. sida = vågrät riktning tvärs nocken, tan = takets lutning. */
export function laggNock(nat: Nat, A: V3, B: V3, sida: V3, tan: number, val: { farg: V3; patina: (s: number) => number; bruk: V3; seg: number; rnd: () => number; andar?: [boolean, boolean] }) {
  const d = enhet([B[0] - A[0], B[1] - A[1], B[2] - A[2]]), L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = Math.max(1, Math.round(L / 0.38)), l = L / n, { rnd, seg } = val
  const R = 0.125, sank = -0.03, max = 1.72
  for (let i = 0; i < n; i++) {
    const s0 = i * l, dy = (rnd() - 0.5) * 0.008, dx = (rnd() - 0.5) * 0.008, vr = (rnd() - 0.5) * 0.02, sl = rnd(), pat = val.patina(s0 + l / 2), f = ton(val.farg, 0.88 + rnd() * 0.22)
    // Tre ringar: baksidan (går in under nästa), framkanten och läppen
    const ring: [number, number][] = [[l + 0.03, R - 0.004], [0.012, R + 0.01], [0, R + 0.004], [0, R - 0.018]]
    nat.rutnat(seg, 3, (a, j) => {
      const v = -max + (a / seg) * max * 2, [s, r] = ring[j], x = Math.sin(v) * r + dx + vr * (s - l / 2), y = Math.cos(v) * r * 0.92 + sank + dy
      return plus(plus(plus(A, d, s0 + s), sida, x), [0, 1, 0], y)
    }, f, (a, j) => [0.2 + 0.16 * Math.abs((a / seg) * 2 - 1), j === 0 ? 0.95 : 0.4, pat, sl] as V4, kryss(sida, d)[1] > 0)
  }
  // Bruk mellan nockpannan och takpannorna
  for (const k of [-1, 1]) {
    const m = Math.ceil(L / 0.11)
    nat.rutnat(m, 1, (i, j) => {
      const s = (i / m) * L, w = brus2(s * 9, k * 3) * 0.012, x = j ? 0.118 : 0.155 + w, y = j ? 0.012 : -tan * x + 0.018 + w * 0.6
      return plus(plus(plus(A, d, s), sida, x * k), [0, 1, 0], y)
    }, val.bruk, (i) => [0.2, 0.4, 0.5, (i % 5) / 5], k * (kryss(d, sida)[1]) < 0)
  }
  // Ändarna muras igen
  ;(val.andar ?? [true, true]).forEach((ja, e) => {
    if (!ja) return
    const c = plus(e ? B : A, d, e ? -0.004 : 0.004), pk: V3[] = []
    for (let i = 0; i <= seg; i++) { const v = -max + (i / seg) * max * 2; pk.push(plus(plus(c, sida, Math.sin(v) * (R - 0.01)), [0, 1, 0], Math.cos(v) * (R - 0.01) * 0.92 + sank)) }
    nat.yta(pk, e ? d : [-d[0], -d[1], -d[2]], sida, [0, 1, 0], val.bruk, [0.2, 0.4, 0.4, 0.5])
  })
}

/** Mossa i klumpar, helst i skarvarna. */
export function laggMossa(plat: Nat, t: Takfall, antal: number, storlek: number, rnd: () => number, seg = 7) {
  const P = paTak(t), rader = Math.round(t.L / PANNA.langd), L = t.L / rader
  for (let k = 0; k < antal; k++) {
    const kolumn = Math.floor(((t.u1 - t.u0 - 0.4) * rnd()) / 0.15), u = t.u0 + 0.15 * kolumn + (rnd() < 0.7 ? 0 : 0.05) + 0.15, v = (1 + Math.floor(rnd() * (rader - 1))) * L + (rnd() < 0.75 ? -0.02 : rnd() * L)
    if (t.inom.some((h) => avst(h, u, v) < 0.12) || t.bort.some((o) => o.every((h) => avst(h, u, v) > -0.12))) continue
    const r = storlek * (0.35 + rnd() * rnd() * 1.1), fr = Math.floor(rnd() * 99), c: V3 = [0.12 + rnd() * 0.06, 0.1 + rnd() * 0.06, 0.07]
    plat.rutnat(seg, seg > 5 ? 4 : 3, (i, j) => {
      const a = ((i % seg) / seg) * Math.PI * 2, e = (j / (seg > 5 ? 4 : 3)) * Math.PI * 0.5, w = 1 + brus2(Math.cos(a) * 2.2 + fr, Math.sin(a) * 2.2 + e * 2, 3) * 0.5
      return P(u + Math.cos(a) * Math.cos(e) * r * 0.75 * w, v + Math.sin(a) * Math.cos(e) * r * 1.15 * w, -0.022 + Math.sin(e) * r * 0.75 * w)
    }, c, [0.95, 0, 0.8, 1], false, true)
  }
}
