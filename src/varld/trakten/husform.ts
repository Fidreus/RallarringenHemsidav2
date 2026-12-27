/**
 * Formen på ett hus i tabellen: kroppar med egna tak (samma räkning som gatans hus, gata/husB/form.ts) och var fönster, dörrar
 * och balkonger sitter. Fönstren är inte inmätta ett och ett: varje hustyp har sin planlösning, läst ur flygfotona.
 */
import { ladform, ryms, type Husform, type Lada, type Vagg } from '../gata/husB/form'
import { slump } from '../slump'
import { hornen, type Sida, type Trakthus } from './husdata'

export type Oppningsslag = 'fonster' | 'dorr' | 'altandorr' | 'port' | 'fransk' | 'glasvagg'
export interface Oppning { v: Vagg; s: number; y: number; b: number; h: number; slag: Oppningsslag; luft: number; /** Dörr med skärmtak. */ tak?: boolean }

export const fro = (h: Trakthus) => (typeof h.id === 'number' ? h.id : [...h.id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7)) % 100003

/** Golvets höjd ur marken under husets hörn, och hur långt väggarna måste gå ner för att nå den i en slänt. */
export function golvet(h: Trakthus, hojd: (x: number, z: number) => number): { y0: number; ner: number } {
  const y = h.delar.flatMap((d) => hornen(h.ram, d.r).map(([x, z]) => hojd(x, z))), medel = y.reduce((s, v) => s + v, 0) / y.length, hogst = Math.max(...y)
  const y0 = (medel + hogst) / 2
  return { y0, ner: Math.min(-0.85, Math.min(...y) - y0 - 0.3) }
}

export function form(h: Trakthus, ner: number): Husform {
  const lador = h.delar.map((d): Lada => {
    const [x0, x1, z0, z1] = d.r, x = d.langs === 'x', gx = x ? d.ut[1] : d.ut[0], gz = x ? d.ut[0] : d.ut[1]
    // Ett platt tak är ett sadeltak som nästan inte lutar
    return { r: { x0: x0 - gx, x1: x1 + gx, z0: z0 - gz, z1: z1 + gz }, langs: d.langs, fot: d.fot, nock: d.slag === 'platt' ? d.fot + 0.02 : d.nock, slag: d.slag === 'pulpet' ? 'pulpet' : 'sadel', ut: d.ut, hog: d.hog, oppen: d.oppen && { sida: d.oppen[0], djup: d.oppen[1] } }
  })
  return ladform(fro(h), { o: h.ram.o, ex: h.ram.ex, ez: h.ram.ez, s: 1 }, 0, lador, [], ner)
}

/**
 * En rad på en sida: [läge från vänster sett utifrån (-0,5..0,5 av väggen), bredd, höjd, höjd över våningens golv, slag, luft].
 */
type Plats = [number, number, number, number, Oppningsslag?, number?]
const F = (t: number, b = 1.1, h = 1.2, luft = 2, y = 0.95): Plats => [t, b, h, y, 'fonster', luft]
const L = (t: number, y = 1.35): Plats => [t, 0.62, 0.62, y, 'fonster', 1]
const DORR = (t: number): Plats => [t, 1, 2.1, 0.05, 'dorr']
const ALTAN = (t: number, b = 1.6): Plats => [t, b, 2.05, 0.1, 'altandorr', 2]
const HOGT = (t: number): Plats => [t, 0.75, 1.5, 0.75, 'fonster', 1]

/** Sidornas våningar, nerifrån. `fram` = z1, `bak` = z0, `gavel` = de två andra. */
interface Plan { fram: Plats[][]; bak: Plats[][]; vanster: Plats[][]; hoger: Plats[][] }
const PLANER: Record<string, Plan> = {
  villaLang: {
    fram: [[F(-0.32, 1.6), L(-0.1), DORR(0.08), L(0.22), L(0.36)], [F(-0.28), L(0.02), F(0.3)]],
    bak: [[F(-0.3, 1.6), ALTAN(0), F(0.3)], [F(-0.3), [0, 0.95, 2.05, 0.05, 'altandorr', 1], F(0.3)]],
    vanster: [[F(-0.22), F(0.22)], [L(0)]], hoger: [[F(-0.22), F(0.22)], [L(0)]]
  },
  // Gaveln mot gatan är vänster sida (väster om entrén) eller höger: båda får gavelns fönster
  villaGavel: {
    fram: [[F(-0.3, 1.9, 1.2, 3), DORR(0.06), L(0.3)], [L(-0.4), [0, 0.95, 2.05, 0.05, 'altandorr', 1], L(0.4)]],
    bak: [[F(-0.25), F(0.25)], [L(-0.28), L(0.28)]],
    vanster: [[F(-0.2), L(0.25)], [F(0)]], hoger: [[F(-0.2), L(0.25)], [F(0)]]
  },
  parhus: {
    fram: [[F(-0.3), DORR(0.04), L(0.24)], [HOGT(-0.28), HOGT(-0.08), L(0.24)]],
    bak: [[ALTAN(-0.2), F(0.24)], [HOGT(-0.3), HOGT(0), HOGT(0.3)]],
    vanster: [[L(0)], [L(-0.2), L(0.2)]], hoger: [[L(0)], [L(-0.2), L(0.2)]]
  },
  plommon: {
    fram: [[F(-0.3), DORR(0), F(0.3)], [F(-0.3), F(0.3)]],
    bak: [[ALTAN(-0.15), F(0.28)], [F(-0.3), L(0), F(0.3)]],
    vanster: [[F(0)], [F(-0.2, 0.9), F(0.2, 0.9)]], hoger: [[F(0)], [F(-0.2, 0.9), F(0.2, 0.9)]]
  },
  vitVilla: {
    fram: [[F(-0.34), L(-0.14), DORR(0.02), F(0.2), F(0.38, 0.9)]],
    bak: [[ALTAN(-0.25), F(0.02, 1.2), ALTAN(0.28, 0.9)]],
    vanster: [[F(0)]], hoger: [[F(0)]]
  },
  gronVilla: { fram: [[F(-0.3), DORR(0), F(0.3)]], bak: [[ALTAN(-0.2), F(0.25, 1.6)]], vanster: [[F(0)]], hoger: [[F(0)]] },
  villaNorr: { fram: [[F(-0.3, 1.5), DORR(-0.04), F(0.18), F(0.36, 0.9)]], bak: [[F(-0.3), ALTAN(0), F(0.3)]], vanster: [[F(0)]], hoger: [[F(0)]] },
  // Två våningar lika: treluft, fransk balkong, tvåluft, tvåluft, fransk balkong, treluft
  loftgangBak: {
    fram: [], vanster: [], hoger: [],
    bak: [0, 1].map(() => [F(-0.4, 1.7, 1.2, 3), [-0.24, 1.1, 2.05, 0.1, 'fransk', 2] as Plats, F(-0.08), F(0.08), [0.24, 1.1, 2.05, 0.1, 'fransk', 2] as Plats, F(0.4, 1.7, 1.2, 3)])
  }
}

export function oppningar(h: Trakthus, f: Husform): Oppning[] {
  const ut: Oppning[] = [], r = slump(fro(h) + 5)
  const vagg = (del: number, sida: Sida) => f.vaggar.find((v) => v.del === del && v.sida === sida)
  const lagg = (v: Vagg, t: number, y: number, b: number, hh: number, slag: Oppningsslag = 'fonster', luft = 1, tak = false) => {
    const L_ = v.s1 - v.s0, hog = v.sida === 'z1' || v.sida === 'x0' ? 1 : -1, s = (v.s0 + v.s1) / 2 + t * L_ * hog
    if (b > L_ - 0.3 || !ryms(v, s, { y, b, h: hh }, 0.06) || ut.some((o) => o.v === v && Math.abs(o.s - s) < (o.b + b) / 2 + 0.1 && o.y < y + hh && y < o.y + o.h)) return
    ut.push({ v, s, y, b, h: hh, slag, luft, tak })
  }
  const rad = (v: Vagg | undefined, p: Plats[], golv: number, tak: boolean) => {
    if (!v) return
    for (const [t, b, hh, y, slag = 'fonster', luft = 1] of p) lagg(v, t, golv + y, b, hh, golv && slag === 'dorr' ? 'fonster' : slag, luft, tak && slag === 'dorr' && !golv)
  }
  const lagd = (p: Plan, del: number, vaningsh: number, tak = true) => {
    const sidor: [Sida, Plats[][]][] = [['z1', p.fram], ['z0', p.bak], ['x0', p.vanster], ['x1', p.hoger]]
    for (const [sida, vn] of sidor) vn.forEach((rd, i) => rad(vagg(del, sida), rd, i * vaningsh, tak))
  }
  /** Fönster i jämna rader längs en vägg. */
  const jamna = (v: Vagg | undefined, steg: number, vaningar: number, vh: number, b: number, hh: number, luft = 2, dorr = false) => {
    if (!v) return
    const L_ = v.s1 - v.s0, n = Math.max(1, Math.floor((L_ - 0.6) / steg))
    for (let vn = 0; vn < vaningar; vn++) for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5
      if (dorr && !vn && i === Math.floor(n / 2)) lagg(v, t, 0.05, 1.05, 2.1, 'dorr', 1, true)
      else lagg(v, t, vn * vh + 0.95, b, hh, 'fonster', luft)
    }
  }
  const SIDOR: Sida[] = ['z1', 'z0', 'x0', 'x1']
  const t = h.typ
  if (t === 'radhus') {
    // Tre bostäder i rad, var och en med sin dörr
    for (const [sida, fram] of [['z1', true], ['z0', false]] as [Sida, boolean][]) {
      const v = vagg(0, sida)
      if (!v) continue
      for (const m of [-1 / 3, 0, 1 / 3]) {
        const T = (d: number) => m + d / 3, lista: Plats[][] = fram ? [[F(T(-0.26)), DORR(T(0.1)), L(T(0.33))], [F(T(-0.26)), F(T(0.08)), L(T(0.34))]] : [[ALTAN(T(-0.18), 1.7), F(T(0.24))], [F(T(-0.26)), F(T(0.02)), F(T(0.29))]]
        lista.forEach((rd, i) => rad(v, rd, i * 2.65, true))
      }
    }
    for (const s of ['x0', 'x1'] as Sida[]) jamna(vagg(0, s), 3, 2, 2.65, 0.75, 0.75, 1)
  } else if (t === 'loftgang') {
    lagd(PLANER.loftgangBak, 0, 2.8)
    const v = vagg(0, 'z1')
    if (v) for (let vn = 0; vn < 2; vn++) for (let i = 0; i < 5; i++) {
      const m = -0.32 + i * 0.16
      lagg(v, m - 0.035, vn * 2.8 + 0.05, 0.95, 2.1, 'dorr'); lagg(v, m + 0.04, vn * 2.8 + 1.1, 0.8, 1, 'fonster', 1)
    }
    for (const s of ['x0', 'x1'] as Sida[]) for (let vn = 0; vn < 2; vn++) rad(vagg(0, s), [F(-0.18), L(0.22)], vn * 2.8, false)
  } else if (PLANER[t]) {
    lagd(PLANER[t], 0, 2.65)
    for (let i = 1; i < h.delar.length; i++) for (const s of SIDOR) jamna(vagg(i, s), 2.4, 1, 2.65, 1.1, 1.2)
  } else if (t === 'carport' || t === 'forrad' || t === 'bod' || t === 'dubbelgarage' || t === 'garage') {
    h.delar.forEach((_, i) => {
      const fram = vagg(i, 'z1'), bak = vagg(i, 'z0')
      if (t === 'garage') { if (fram && fram.s1 - fram.s0 > 3) lagg(fram, 0, 0.04, 2.5, 2.05, 'port'); else if (fram) lagg(fram, 0, 0.05, 0.9, 2, 'dorr') }
      else if (t === 'dubbelgarage') { if (bak) lagg(bak, 0.22, 0.05, 0.95, 2.05, 'dorr') }
      else if (t === 'carport') { for (const s of SIDOR) { const v = vagg(i, s); if (v && v.s1 - v.s0 > 3 && !ut.some((o) => o.slag === 'dorr')) lagg(v, 0.3, 0.05, 0.9, 2, 'dorr') } }
      else if (fram) lagg(fram, 0, 0.05, 0.9, 1.95, 'dorr')
    })
  } else if (t === 'hoghus') {
    h.delar.forEach((d, i) => { for (const s of SIDOR) if (!d.glas?.includes(s)) jamna(vagg(i, s), 3.1, h.vaningar, d.fot / h.vaningar, 1.15, 1.35) })
  } else if (t === 'lamell' || t === 'loftgangHog' || t === 'gulvit') {
    const vaningar = h.vaningar
    h.delar.forEach((d, i) => { for (const s of SIDOR) jamna(vagg(i, s), t === 'lamell' ? 2.7 : 2.9, vaningar, d.fot / vaningar, t === 'loftgangHog' && s === 'z1' ? 0.9 : 1.3, 1.3, 2, s === 'z1') })
  } else if (t === 'affar') {
    // Skyltfönstren längs framsidan, och en bred entré på ena gaveln. Framsidan kan vara delad i flera väggstycken
    for (const v of f.vaggar.filter((q) => q.sida === 'z1' && q.del < 2)) {
      const n = Math.floor((v.s1 - v.s0 - 2) / 2.8)
      for (let i = 0; i < n; i++) lagg(v, ((i + 0.5) / n - 0.5) * 0.9, 0.35, 2.3, 2.35, 'glasvagg', 2)
    }
    for (const s of ['x0', 'x1'] as Sida[]) { const q = vagg(0, s); if (q) lagg(q, 0.25, 0.05, 1.8, 2.3, 'glasvagg', 2) }
  } else if (t === 'svartRadhus') {
    h.delar.forEach((_, i) => { for (const s of SIDOR) {
      const v = vagg(i, s)
      if (!v) continue
      const L_ = v.s1 - v.s0, n = Math.max(1, Math.floor((L_ - 0.6) / 2.6))
      for (let j = 0; j < n; j++) {
        const m = (j + 0.5) / n - 0.5 + (r() - 0.5) * 0.04, q = r()
        if (s === 'z1' && j === 0) lagg(v, m, 0.05, 1, 2.05, 'dorr', 1, false)
        else if (q < 0.2) lagg(v, m, 0.1, 1.8, 2.05, 'altandorr', 2)
        else if (q < 0.82) { const b = 0.9 + Math.floor(r() * 3) * 0.5, lag = r() < 0.3; lagg(v, m, lag ? 1.45 : 1, b, lag ? 0.6 : 1.05) }
      }
    } })
  } else {
    // Tegelhuset, de röda och gula husen och villorna längre bort
    h.delar.forEach((d, i) => { for (const s of SIDOR) jamna(vagg(i, s), t === 'tegel' ? 2.4 : 2.8, Math.max(1, Math.min(h.vaningar, Math.floor((d.fot + 0.2) / 2.4))), 2.65, t === 'falu' ? 1.1 : r() < 0.3 ? 1.6 : 1.05, 1.2, 2, s === 'z1' && i === 0) })
  }
  return ut
}
