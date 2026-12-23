// Slingor på husen: längs vindskivor och hängrännor, som istappar, virade runt stolpar och över häckar. Sladden följer alltid något fast.
import { Matrix4, Vector3 } from 'three/webgpu'
import { blanda, v3, type Bygge, type Yta } from '../../jul/bygge'
import { sladd } from '../../jul/lampor'
import { infall, type Skenytor } from '../../jul/sken'
import type { Kort } from '../../jul/barr'
import type { Hack, P2 } from '../data'
import { motGatan, type Staketbit } from '../prylar/lista'
import type { Gavel, Stolpe, Takfot } from './hus'
import { BROKIG, type Kulor, type Ljus } from './lampor'

/** kall = vitt med dragning åt blått, som många ledslingor. */
export type Slingfarg = 'varm' | 'brokig' | 'kall' | 'rod'
const KALL: Kulor = [0.82, 0.9, 1], ROD: Kulor = [1, 0.1, 0.04]
const SLADD: Yta = { farg: 0x101312, grov: 0.55 }, VITSLADD: Yta = { farg: 0xb9bcc0, grov: 0.5 }

export class Slingor {
  constructor(private lampor: Ljus[], private sken: Skenytor, private rnd: () => number, private lag: boolean) {}
  private farg(f: Slingfarg, k: number) { return f === 'brokig' ? BROKIG[k % 5] : f === 'kall' ? KALL : f === 'rod' ? ROD : undefined }

  /** Sladd med lampor som hänger rakt ner, upphängd i en rät kant. */
  private hang(b: Bygge, a: Vector3, c: Vector3, avst: number, f: Slingfarg, start = 0): Ljus[] {
    const n = Math.max(2, Math.round(a.distanceTo(c) / avst)), ut: Ljus[] = [], r = this.rnd
    let forra: Vector3 | null = null
    for (let k = 0; k <= n; k++) {
      const p = a.clone().lerp(c, k / n); p.y += (r() - 0.5) * 0.008
      if (forra) b.ror(sladd(forra, p, 0.014 + r() * 0.012, this.lag ? 2 : 4), 0.0034, this.lag ? 3 : 4, SLADD)
      const d = v3((r() - 0.5) * 0.16, -1, (r() - 0.5) * 0.16).normalize()
      ut.push({ p: p.clone().addScaledVector(d, 0.026), d, r: 0.0155, l: 0.04, styrka: 0.88 + r() * 0.24, farg: this.farg(f, start + k), sockel: 2, glod: 0.13 })
      forra = p
    }
    this.lampor.push(...ut)
    ut.forEach((l, k) => { if (!this.lag || k % 2) this.sken.kort(l.p, this.lag ? 0.25 : 0.17, 0.12, f === 'varm' ? 1.3 : 0.5) })
    return ut
  }

  /** Längs båda vindskivorna, med skenet på väggen innanför. */
  gavel(b: Bygge, g: Gavel, f: Slingfarg = 'varm') {
    const ner = 0.225, avst = this.lag ? 0.34 : 0.29, F = g.ut.clone().multiplyScalar(0.036), alla: Ljus[] = [], upp = v3(0, 1, 0)
    for (const [fot, e] of [[g.a, 0], [g.b, 1]] as const) {
      const s = g.t.clone().sub(fot).normalize(), n = v3(0, -1, 0).addScaledVector(s, s.y).normalize(), p0 = fot.clone().addScaledVector(s, 0.12).addScaledVector(n, ner).add(F), p1 = g.t.clone().addScaledVector(upp, -ner / Math.hypot(s.x, s.z)).add(F)
      alla.push(...this.hang(b, e ? p1 : p0, e ? p0 : p1, avst, f, e * 2))
    }
    // Väggen: rutnät från strax under takskivan och ner så långt gaveln är fri
    const hor = v3(g.ut.z, 0, -g.ut.x), A = g.a, w = g.b.clone().sub(A).dot(hor), t = g.t.clone().sub(A).dot(hor), in_ = g.ut.clone().multiplyScalar(-g.inat + 0.055), sl = [(g.t.y - g.a.y) / t, (g.t.y - g.b.y) / (w - t)]
    this.sken.yta(this.lag ? 12 : 16, this.lag ? 2 : 3, (u, v) => {
      const x = blanda(0.55, w - 0.55, u), tak = g.t.y - (x < t ? (t - x) * sl[0] : (x - t) * sl[1]) - 0.24, y = Math.max(g.botten, tak - v * v * 1.5), p = A.clone().addScaledVector(hor, x).add(in_).setY(y)
      return { p, e: infall(alla, p, g.ut) * (f === 'varm' ? 1.9 : 0.8) * (1 - v) * (g.slat ? Math.min(1, (y - g.botten) / 0.4) : 1) }
    })
  }

  /** Längs hängrännans framkant. */
  takfot(b: Bygge, t: Takfot, f: Slingfarg = 'varm') {
    const d = t.b.clone().sub(t.a).normalize(), F = t.ut.clone().multiplyScalar(0.096).setY(-0.045)
    this.hang(b, t.a.clone().addScaledVector(d, 0.12).add(F), t.b.clone().addScaledVector(d, -0.08).add(F), this.lag ? 0.34 : 0.29, f)
  }

  /** Istappsslinga: korta trådar av olika längd med små ljus, tätt längs rännan. */
  istappar(b: Bygge, t: Takfot, f: Slingfarg = 'varm') {
    const d = t.b.clone().sub(t.a), L = d.length() - 0.2, F = t.ut.clone().multiplyScalar(0.096).setY(-0.045), a = t.a.clone().add(F).addScaledVector(d.normalize(), 0.1), LANGD = [0.42, 0.22, 0.56, 0.32, 0.14, 0.48, 0.26], avst = this.lag ? 0.2 : 0.14, n = Math.round(L / avst), r = this.rnd, ner = v3(0, -1, 0)
    b.ror([a, a.clone().addScaledVector(d, L)], 0.003, 3, VITSLADD)
    for (let k = 0; k <= n; k++) {
      const p = a.clone().addScaledVector(d, (k / n) * L), l = LANGD[k % 7], m = Math.max(1, Math.round(l / (this.lag ? 0.14 : 0.1)))
      if (!this.lag) b.ror([p, p.clone().addScaledVector(ner, l)], 0.0014, 3, VITSLADD)
      for (let i = 1; i <= m; i++) this.lampor.push({ p: p.clone().addScaledVector(ner, (i / m) * l), d: ner.clone(), r: 0.0052, l: 0.015, styrka: 0.75 + r() * 0.3, farg: this.farg(f, k), sockel: 1, glod: this.lag ? 0.06 : 0.05, takt: r() < 0.1 ? 2 : 0 })
      if (k % (this.lag ? 3 : 2) === 0) this.sken.kort(p, this.lag ? 0.34 : 0.24, 0.1, f === 'varm' ? 0.9 : 0.4)
    }
  }

  /** Granrisgirlang med slinga, virad runt en fyrkantig stolpe. Ger kvistarna. */
  stolpe(b: Bygge, s: Stolpe): Kort[] {
    const H = s.topp.y - s.fot.y - 0.12, varv = H / 0.42, n = Math.round(varv * (this.lag ? 10 : 16)), r = this.rnd, kort: Kort[] = [], pkt: Vector3[] = []
    for (let k = 0; k <= n; k++) { const v = (k / n) * varv * Math.PI * 2, c = Math.cos(v), z = Math.sin(v), q = Math.min(s.halv / Math.max(Math.abs(c), 1e-3), s.halv / Math.max(Math.abs(z), 1e-3), s.halv * 1.24) + 0.02; pkt.push(v3(s.fot.x + c * q, s.fot.y + 0.1 + (k / n) * H, s.fot.z + z * q)) }
    b.ror(pkt, 0.015, this.lag ? 4 : 5, { farg: 0x1c2a17, grov: 1 })
    const per = this.lag ? 3 : 6
    for (let k = 0; k < n; k++) {
      const a = pkt[k], c = pkt[k + 1], t = c.clone().sub(a).normalize(), ut = v3(a.x - s.fot.x, 0, a.z - s.fot.z).normalize(), si = t.clone().cross(ut)
      for (let i = 0; i < per; i++) { const q = r() * 6.28, sv = ut.clone().multiplyScalar(Math.max(-0.1, Math.cos(q))).addScaledVector(si, Math.sin(q)), d = t.clone().multiplyScalar(0.75).addScaledVector(sv, 0.65).normalize(), p = a.clone().lerp(c, r()), nn = ut.clone().addScaledVector(d, -ut.dot(d)).normalize(); kort.push({ p: [p.x, p.y, p.z], d: [d.x, d.y, d.z], n: [nn.x, nn.y, nn.z], l: (this.lag ? 0.1 : 0.075) + r() * 0.035, slag: 3 + (i % 2), boj: 0, ljus: 0.6 + r() * 0.4, sno: 0, ton: 0.95 + r() * 0.5, ut: [0, 0] }) }
      if (k % 2 === 0) this.lampor.push({ p: a.clone().addScaledVector(ut, 0.03), d: ut.clone().add(v3((r() - 0.5) * 0.8, r() * 0.8 - 0.3, (r() - 0.5) * 0.8)).normalize(), r: 0.0075, l: 0.02, styrka: 0.8 + r() * 0.3, sockel: 0, glod: 0.07, takt: k % 10 === 0 ? 2 : 0 })
    }
    return kort
  }

  /** Slinga virad tätt runt en trädstam. rad = stammens mitt och radie på olika höjd. */
  stam(b: Bygge, rad: readonly (readonly [number, number, number, number])[], mark: number) {
    const h0 = rad[0][0], h1 = rad[rad.length - 1][0], stig = this.lag ? 0.2 : 0.16, varv = (h1 - h0) / stig, per = this.lag ? 5 : 8, n = Math.round(varv * per), pkt: Vector3[] = [], r = this.rnd
    for (let k = 0; k <= n; k++) {
      const h = blanda(h0, h1, k / n), q = Math.min(rad.length - 2, Math.floor((h - h0) / (rad[1][0] - h0))), t = Math.min(1, (h - rad[q][0]) / (rad[q + 1][0] - rad[q][0])), m = (i: 1 | 2 | 3) => blanda(rad[q][i], rad[q + 1][i], t), v = (k / per) * Math.PI * 2, R = m(3) / Math.cos(Math.PI / per) + 0.004, ut = v3(Math.cos(v), 0, Math.sin(v))
      pkt.push(v3(m(1), mark + h, m(2)).addScaledVector(ut, R))
      const p = v3(m(1), mark + h, m(2)).addScaledVector(ut, m(3) + 0.012)
      this.lampor.push({ p, d: ut.clone().add(v3((r() - 0.5) * 0.7, r() * 0.9 - 0.5, (r() - 0.5) * 0.7)).normalize(), r: 0.0075, l: 0.02, styrka: 0.8 + r() * 0.35, sockel: 2, glod: this.lag ? 0.085 : 0.07, takt: k % 11 === 0 ? 2 : 0 })
      if (k % 3 === 0) this.sken.kort(p, 0.3, 0.14, 1.5, ut)
    }
    b.ror(pkt, 0.0022, 3, SLADD)
  }

  /** Slinga i sicksack över en häcks ovankant och framsida. mot = åt vilket håll framsidan vetter. */
  hack(b: Bygge, h: Hack, mark: (x: number, z: number) => number, mot: (x: number, z: number) => readonly [number, number], o: { fran?: number; till?: number; farg?: Slingfarg; hojd: number; halv: number }) {
    const r = this.rnd, pkt: { p: Vector3; ut: Vector3 }[] = []
    let gatt = 0
    for (let i = 1; i < h.linje.length; i++) {
      const [ax, az] = h.linje[i - 1], [bx, bz] = h.linje[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L
      for (let s = 0; s < L; s += this.lag ? 0.2 : 0.14) {
        const q = gatt + s; if (q < (o.fran ?? 0) || q > (o.till ?? 1e9)) continue
        const x = ax + ux * s, z = az + uz * s, m = mot(x, z), e = -uz * m[0] + ux * m[1] > 0 ? 1 : -1, nx = -uz * e, nz = ux * e
        // Vågen går från ovankanten och en bit ner på framsidan
        const w = Math.sin(q * 2.6) * 0.5 + 0.5, ner = w * w * o.hojd * 0.5, ut = v3(nx, 0.35, nz).normalize(), topp = mark(x, z) + o.hojd
        pkt.push({ p: v3(x + nx * (o.halv - 0.03 + r() * 0.05), topp - 0.05 - ner + (r() - 0.5) * 0.05, z + nz * (o.halv - 0.03 + r() * 0.05)), ut })
      }
      gatt += L
    }
    pkt.forEach((q, k) => {
      this.lampor.push({ p: q.p, d: q.ut.clone().add(v3((r() - 0.5) * 0.9, r() * 0.7 - 0.2, (r() - 0.5) * 0.9)).normalize(), r: 0.0085, l: 0.023, styrka: 0.8 + r() * 0.35, farg: this.farg(o.farg ?? 'varm', k), sockel: 0, glod: 0.075, takt: k % 9 === 0 ? 2 : 0 })
      if (!this.lag || k % 2) this.sken.kort(q.p, this.lag ? 0.28 : 0.2, 0.13, (o.farg ?? 'varm') === 'varm' ? 1.7 + r() * 0.7 : 0.6, q.ut)
      if (k && !this.lag && q.p.distanceTo(pkt[k - 1].p) < 0.6) b.ror(sladd(pkt[k - 1].p, q.p, 0.012, 2), 0.0022, 3, SLADD)
    })
  }

  /** Slinga längs översta slanan på ett staket, på sidan mot gatan. Facken delas som i prylar/staket.ts: raka mellan stolpar som följer marken. */
  racke(b: Bygge, st: Staketbit, topp: number, ut: number, mark: (x: number, z: number) => number, f: Slingfarg = 'varm') {
    const L = st.linje, P: P2[] = [], fack = st.stil === 'ranch' ? 1.95 : 1.8
    for (let k = 1; k < L.length; k++) { const a = L[k - 1], c = L[k], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / fack)); for (let q = k > 1 ? 1 : 0; q <= n; q++) P.push([blanda(a[0], c[0], q / n), blanda(a[1], c[1], q / n)]) }
    const h = Math.floor(P.length / 2), g = motGatan(...L[Math.floor(L.length / 2)]).n, t = [P[h + 1 < P.length ? h + 1 : h][0] - P[h - 1][0], P[h + 1 < P.length ? h + 1 : h][1] - P[h - 1][1]], sida = -t[1] * g[0] + t[0] * g[1] >= 0 ? ut : -ut
    for (let k = 1; k < P.length; k++) { const [a, c] = [P[k - 1], P[k]], l = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = (-(c[1] - a[1]) / l) * sida, nz = ((c[0] - a[0]) / l) * sida; this.hang(b, v3(a[0] + nx, mark(...a) + topp, a[1] + nz), v3(c[0] + nx, mark(...c) + topp, c[1] + nz), this.lag ? 0.34 : 0.29, f, k) }
  }
}

/** Dörrens ram: mitten i kransen på dörrbladet, framsidan utåt. */
export const paDorren = (p: Vector3, n: Vector3, hoger: Vector3, y: number, ut: number) => { const h = hoger.clone(); if (h.clone().cross(v3(0, 1, 0)).dot(n) < 0) h.negate(); return new Matrix4().makeBasis(h, v3(0, 1, 0), n).setPosition(p.clone().addScaledVector(n, ut).setY(p.y + y)) }
