/** Det alla fordon delar: materialen, skuggan och ljuset på marken, fjädringen, lamporna och vad som visas på vilket avstånd. */
import { Group, Mesh, Object3D, Vector3, type BufferGeometry, type Material } from 'three/webgpu'
import { hojd } from '../../gata/hojd'
import { SOL } from '../../ljus'
import { uNatt } from '../../miljo'
import { solriktning } from '../../plats'
import type { Kvalitet, Sammanhang } from '../../typer'
import type { Fordon, Korning } from '../typer'
import { Bygge, LAMPA, SLAG, v3, type Par, type Yta } from './form'
import { glasMaterial, nyaLagen, tattMaterial, type Lagen } from './material'

/** Materialen delas av alla fordon så länge något finns kvar. */
let delat: { kval: Kvalitet; tat: Material; glas: Material; lan: number } | null = null
function lana(kval: Kvalitet) {
  if (!delat || delat.kval !== kval) delat = { kval, tat: tattMaterial(kval), glas: glasMaterial(), lan: 0 }
  delat.lan++
  return delat
}

/** I studion är golvet platt. Där stängs gatans lutning av. */
export const mark = { platt: false }

/** Skugga under fordonet, och ljuset på vägen framför och bakom. Ritas först i det genomskinliga nätet. `vid` = extra bredd, för höga maskiner med lång skugga. */
export function markduk(glas: Bygge, bredd: number, bak: number, fram: number, nar: number, vid = 0) {
  const W = bredd / 2 + vid, zz: [number, number][] = [[bak - 2.1 - vid, W + 1.7], [bak - 0.9, W + 1.9], [bak * 0.4, W + 1.9], [fram * 0.6, W + 1.9], [fram + 0.3, W + 1.7]]
  for (const h of [0.08, 0.17, 0.29, 0.45, 0.68, 1]) zz.push([fram + nar * h, W + 1.4 + nar * h * 0.30])
  // Tätare rader kring midjan, där remsan böjs
  if (vid) zz.splice(2, 0, [bak * 0.75, W + 1.9]), zz.splice(4, 0, [0, W + 1.9])
  const T = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1], y: Yta = { f: 0, slag: SLAG.mark }
  let forra: number[] = []
  for (const [z, b] of zz) {
    const rad = T.map((t) => glas.horn(v3(t * b, 0, z), v3(0, 1, 0), t * b, z, y, [t, 0, 0, 0]))
    forra.forEach((a, i) => { if (i) { glas.tri(forra[i - 1], rad[i - 1], rad[i]); glas.tri(forra[i - 1], rad[i], a) } })
    forra = rad
  }
}
/** Mjukt sken runt en lampa: vänds mot kameran. `ut` = åt vilket håll den lyser, 0 = runt om. LAMPA.fram: den sitter framför midjan på ett midjestyrt fordon. */
export const gloria = (glas: Bygge, p: Vector3, ut: Vector3, farg: number, stor: number, styrka: number, lampa: 0 | typeof LAMPA.fram | typeof LAMPA.varning = 0) => glas.flinga(p, ut, [0, 0, stor, 0.012], { f: farg, ra: styrka, slag: SLAG.gloria, lampa })
/** Rök ur ett rör: några puffar som växer, stiger och blir efter. */
export function rok(glas: Bygge, p: Vector3, fart: Vector3, antal: number, o: { f: number; tat: number; stor: number; liv: number }) {
  for (let i = 0; i < antal; i++) glas.flinga(p, fart, [i / antal, o.liv, o.stor * 0.22, o.stor], { f: o.f, ra: o.tat, slag: SLAG.rok })
}

export interface Maskinval {
  matt: Fordon['matt']
  /** Bygger formen. niva 0 = på håll, 1 = mellan, 2 = nära. `glas` har redan skuggan på marken. */
  bygg(par: Par, niva: 0 | 1 | 2, utforande: number): void
  /** Vilket utförande som gäller nu, när fordonet ser olika ut på vintern och sommaren. Byggs första gången det behövs. */
  utforande?(): number
  /** Utförandet som byggs direkt. */
  forst?: number
  /** Främre och bakre ände i z, halva spårvidden, bakaxelns z, strålkastarnas x, hur långt de lyser. */
  bak: number; framme: number; spar: number; stral: number; nar: number
  /** Hur mjukt den gungar: radianer per m/s² i nick och krängning. */
  mjukhet: readonly [number, number]
  sate?: Object3D
  /** Hur styvt den fjädrar: kraft och dämpning i nick och krängning. */
  fjader?: readonly [number, number, number, number]
  /** Hur mycket bredare än kroppen marken under ritas. */
  vid?: number
  /** Större än kroppen: snö och sken utanför. */
  radie?: number
  /** Meter till kameran: finaste formen närmare än den första, ingenting bortom den andra. */
  grans?: readonly [number, number]
  varje?(l: Lagen, dt: number, k: Readonly<Korning>): void
}

const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt))
const _f = new Vector3(), _s = new Vector3()
const sol = solriktning(SOL.dag.azimut, SOL.dag.hojd), utfall = Math.min(1.7, 1 / Math.max(0.2, sol.y)) // skuggans längd per meter höjd, inte längre än remsan räcker

export function maskin(ctx: Sammanhang, v: Maskinval): Fordon & { lagen: Lagen } {
  const mat = lana(ctx.kvalitet), grupp = new Group(), lagen = nyaLagen(), geo: BufferGeometry[] = [], { matt } = v, radie = v.radie ?? matt.langd * 0.5 + v.nar
  let nu = v.forst ?? 0
  const bygg = (niva: 0 | 1 | 2) => {
    const par: Par = { tat: new Bygge(), glas: new Bygge() }, del = new Group()
    markduk(par.glas, matt.bredd, v.bak, v.framme, v.nar, v.vid)
    v.bygg(par, niva, nu)
    for (const [namn, b, m, r] of [['tat', par.tat, mat.tat, matt.langd * 0.75], ['glas', par.glas, mat.glas, radie]] as const) {
      const g = b.klar(r, matt.hojd / 2), n = new Mesh(g, m)
      n.name = namn; n.userData = lagen; n.receiveShadow = namn === 'tat'
      if (namn === 'glas') n.renderOrder = 3
      geo.push(g); del.add(n)
    }
    grupp.add(del)
    return del
  }
  const satser = new Map<number, [Group, Group]>(), sats = () => { let s = satser.get(nu); if (!s) satser.set(nu, (s = [bygg(ctx.kvalitet === 'hog' ? 2 : 1), bygg(0)])); return s }
  const t0 = performance.now()
  let [nara, fjarran] = sats()
  const byggtid = performance.now() - t0, [nargrans, bort] = v.grans ?? [ctx.kvalitet === 'lag' ? 9 : ctx.kvalitet === 'mellan' ? 22 : 40, 170]
  grupp.userData.byggtid = byggtid
  if (v.sate) grupp.add(v.sate)
  fjarran.visible = false
  lagen.matt.set(matt.bredd / 2, v.framme, v.bak, v.spar); lagen.axlar.set(matt.fram, matt.fram - matt.hjulbas, v.stral, v.nar); lagen.mark.z = matt.fram
  const midja = matt.midja, zm = matt.fram - (midja ?? 0), [n1, n2, k1, k2] = v.fjader ?? [62, 8.5, 55, 8]
  let fart0 = 0, nick = 0, nickv = 0, krang = 0, krangv = 0, puls = 0, stilla = 9, forsta = true, na = true, kastad = false

  return {
    grupp, matt, lagen, sate: v.sate ?? null,
    uppdatera(dt, k, avstand) {
      const { ror, lampor, kropp, extra, syns, mark: m } = lagen, d = Math.min(dt, 0.1)
      const syn = avstand < bort, vill = v.utforande?.() ?? nu
      if (vill !== nu) { nara.visible = fjarran.visible = false; nu = vill; [nara, fjarran] = sats() }
      na = na ? avstand < nargrans + 2 : avstand < nargrans
      nara.visible = syn && na; fjarran.visible = syn && !na
      ror.x = (ror.x + k.fart * dt) % 8000
      ror.y = forsta ? k.styr : mot(ror.y, k.styr, 14, d)
      if (!syn) { fart0 = k.fart; return }
      // Kroppen dyker vid broms, sätter sig vid gas och lutar ut ur kurvan: en dämpad fjäder
      const acc = d > 0 && !forsta ? Math.max(-9, Math.min(9, (k.fart - fart0) / d)) : 0, sid = Math.max(-7, Math.min(7, k.fart * k.fart * (midja ? Math.tan(ror.y / 2) / midja : Math.tan(ror.y) / matt.hjulbas)))
      fart0 = k.fart
      for (let i = 0, h = d / 2; i < 2; i++) {
        nickv += (-n1 * (nick + acc * v.mjukhet[0]) - n2 * nickv) * h; nick += nickv * h
        krangv += (-k1 * (krang - sid * v.mjukhet[1]) - k2 * krangv) * h; krang += krangv * h
      }
      kropp.set(nick, krang, Math.sin(ror.x * 1.7) * Math.sin(ror.x * 0.63) * 0.004 * Math.min(1, Math.abs(k.fart) / 4), k.fart)
      // Lampor: glödljuset tänds och släcks mjukt
      puls = k.blinkers ? (puls + d * 1.45) % 1 : 0
      const blink = k.blinkers ? (puls < 0.5 ? 1 : 0) : 0
      lampor.set(mot(lampor.x, k.ljus, 9, d), mot(lampor.y, k.broms ? 1 : 0, 26, d), mot(lampor.z, k.blinkers > 0 ? blink : 0, 24, d), mot(lampor.w, k.blinkers < 0 ? blink : 0, 24, d))
      if (forsta) lampor.set(k.ljus, k.broms ? 1 : 0, 0, 0)
      // En parkerad bil är tom
      stilla = Math.abs(k.fart) > 0.05 || k.ljus > 0.05 || k.broms ? 0 : stilla + d
      syns.x = stilla < 2 ? 1 : 0
      extra.y = stilla < 1 ? 1 : 0
      _f.set(0, 0, 1).applyQuaternion(grupp.quaternion); _s.set(1, 0, 0).applyQuaternion(grupp.quaternion)
      syns.z = -(sol.x * _s.x + sol.z * _s.z) * utfall; syns.w = -(sol.x * _f.x + sol.z * _f.z) * utfall
      if (mark.platt || lampor.x < 0.02 || uNatt.value < 0.05) m.x = m.y = 0
      else {
        // Framför ett midjestyrt fordon lyser det dit framvagnen pekar
        const { x, z } = grupp.position, h0 = hojd(x, z), v0 = midja ? ror.y : 0, c0 = Math.cos(v0), s0 = Math.sin(v0), dy = (l: number) => { const a = zm + (l - zm) * c0, b = (l - zm) * s0; return hojd(x + _f.x * a + _s.x * b, z + _f.z * a + _s.z * b) - h0 - _f.y * a - _s.y * b }
        m.x = dy(v.framme + 5) - dy(v.framme); m.y = dy(v.framme + 14) - dy(v.framme)
      }
      v.varje?.(lagen, d, k)
      forsta = false
    },
    kasta() {
      if (kastad) return
      kastad = true
      grupp.removeFromParent()
      geo.forEach((g) => g.dispose())
      if (!--mat.lan) { mat.tat.dispose(); mat.glas.dispose(); if (delat === mat) delat = null }
    }
  }
}
