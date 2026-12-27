// Snön på gatan: samma former som runt nr 66 (mark/sno.ts), men räknade ur avståndsfälten i stället för ur en färdig karta. Tjockleken lyfter nätet, det tunna (spår, sopade ytor) avgörs i materialet.
import { MeshPhysicalNodeMaterial } from 'three/webgpu'
import { nattdamp, uSno } from '../../miljo'
import { textur } from '../../texturer'
import { T, brus, brusCpu, brusTextur, lut, type Nod } from '../../mark/brus'
import { plogfri } from '../../mark/plogfri'
import { SLITET, snofarg } from '../../mark/sno'
import { F, avstRekt, mjuk, type Karta } from './former'

/** Snöns tjocklek i meter när uSno = 1. */
export function snotjocklek(k: Karta, x: number, z: number): number {
  const utanfor = avstRekt(x, z, k.hal)
  // Täcket runt nr 66 tunnas ut mot sin kant, så det gör det här också
  if (utanfor <= 0) return 0
  const V = -k.prov(F.asfalt, x, z), S = -k.prov(F.skottat, x, z), E = -k.prov(F.tak, x, z), grov = k.grov(x, z)
  const b0 = brusCpu(0, x, z, 21), b1 = brusCpu(1, x, z, 6.3), b2 = brusCpu(2, x, z, 5.2), b3 = brusCpu(3, x, z, 3.1)
  let t = 0.135 + 0.07 * (b0 - 0.5) + 0.022 * (b1 - 0.5) + 0.007 * (b2 - 0.5) + 0.002 * (b3 - 0.5)
  const s = S + 0.16 * (b2 - 0.5) - 0.25 * (grov - 1)
  t *= mjuk(-0.1, 0.12, s)
  // Det som skottats bort ligger i en vall bredvid
  const v0 = (s - 0.27 * grov) / (0.24 * grov)
  let vall = v0 < 3 ? (0.12 + 0.15 * (b2 - 0.4)) * Math.exp(-v0 * v0) * mjuk(-0.1, 0.3, V) * mjuk(-0.05, 0.05, s) : 0
  const kv = 1 - mjuk(-0.35, 0.02, V + 0.12 * (b2 - 0.5))
  if (kv > 0) { t = t * (1 - kv) + Math.min(0.016, 0.01 + 0.012 * b1 * b1) * kv; vall *= 1 - kv }
  // Plogvall, bruten vid infarterna. Längs gångvägarna är den låg. Där spelet kör ligger ingen (mark/plogfri.ts)
  const p = (V + (b1 - 0.5) * 0.25 + 0.02 - 0.3 * (grov - 1)) / (0.27 * grov)
  if (p > -2.6 && p < 2.6) vall += Math.exp(-p * p) * (0.11 + 0.2 * Math.min(1, Math.max(0, b2 * 1.5 - 0.25)) + 0.012 * b3) * mjuk(0.15, 0.75, S) * mjuk(-0.5, -0.12, V) * (k.gatkant(x, z) ? 1 : 0.35)
  t = plogfri(x, z, t, vall)
  if (E < 0.4) t *= 0.03 + 0.97 * mjuk(-0.35, 0.2, E + 0.35 * (b2 - 0.5))
  return t * mjuk(0, 1.4, utanfor)
}
/** Tjocklek och lutning på snöns yta, till ut[n..n+2]. */
export function lutningar(k: Karta, x: number, z: number, ut: Float32Array, n: number) {
  const e = 0.11 * k.grov(x, z)
  ut[n] = snotjocklek(k, x, z)
  // Ett orört täcke långt från väg och hus är så gott som plant
  if (k.prov(F.asfalt, x, z) < -1.2 && k.prov(F.skottat, x, z) < -1.2 && k.prov(F.tak, x, z) < -0.8) return
  ut[n + 1] = (snotjocklek(k, x - e, z) - snotjocklek(k, x + e, z)) / (2 * e)
  ut[n + 2] = (snotjocklek(k, x, z - e) - snotjocklek(k, x, z + e)) / (2 * e)
}

/** Bruset ur texturen på exakt samma ställe som brusCpu. */
const br = (p: Nod, skala: number): Nod => T.texture(brusTextur(), p.div(skala).add(0.5 / 256))
/** Lutningen på ett värde som bara finns i materialet, ur grannpunkterna på skärmen. */
export function skarmlutning(t: Nod, p: Nod): Nod {
  const a = T.dFdx(p).toVar(), b = T.dFdy(p).toVar(), tx = T.dFdx(t), ty = T.dFdy(t), det = a.x.mul(b.y).sub(a.y.mul(b.x)).toVar()
  return T.vec2(tx.mul(b.y).sub(ty.mul(a.y)), ty.mul(a.x).sub(tx.mul(b.x))).div(T.sign(det).mul(T.max(det.abs(), 1e-9))).negate().clamp(-0.7, 0.7).mul(T.smoothstep(0.03, 0.008, T.length(a).add(T.length(b))))
}

/** Spår i sidled från gatans mitt, som i mark/sno.ts: läge, styrka, bredd. */
const SPAR: [number, number, number][] = [[-1.95, 0.6, 0.17], [-0.62, 0.95, 0.24], [0.72, 1, 0.25], [2.15, 0.55, 0.17]]
/** Avstånden med samma tecken som i mark/: negativt på vägen, på det skottade och under taket. `lage` = läge i sidled på gatan och hur mycket spår. */
export interface Falt { V: Nod; S: Nod; E: Nod; lage?: Nod; spar?: Nod }

/** Snön just här: x = hur mycket den täcker, y = smuts, zw = lutning. Hoppas över helt på barmark. */
export function snolager(p: Nod, { V, S, E, lage, spar }: Falt, fin = true): Nod {
  return T.Fn(() => {
    const ut = T.vec4(0).toVar()
    T.If(uSno.greaterThan(0), () => {
      const b1 = br(p, 6.3).y.toVar(), b2 = br(p, 5.2).z.toVar(), b3 = br(p, 3.1).w.toVar(), b = brus(p, 0.9).toVar()
      const s = S.add(b2.sub(0.5).mul(0.16)), kvar = T.smoothstep(-0.1, 0.12, s).toVar()
      const rest = T.max(0, b1.sub(0.36).mul(0.013).add(br(T.vec2(p.x.mul(2.2), p.y.mul(0.6)), 5).z.sub(0.5).mul(0.009)).add(b3.sub(0.4).mul(0.004)))
      const t = T.mix(rest, 0.12, kvar).toVar(), smuts = kvar.oneMinus().mul(0.3).toVar()
      const kv = T.smoothstep(-0.35, 0.02, V.add(b2.sub(0.5).mul(0.12))).oneMinus().toVar()
      if (lage && spar) {
        const vagg = br(T.vec2(p.x.add(p.y.mul(0.6)), 3.3), 34).x.sub(0.5).mul(0.5), sidled = br(p, 13).toVar(), l = lage.add(vagg).toVar()
        let kor: Nod = T.float(0)
        SPAR.forEach(([c, v, bredd], i) => { const n = [sidled.x, sidled.y, sidled.x.oneMinus(), sidled.y.oneMinus()][i], d = l.sub(c).sub(n.sub(0.5).mul(0.16)).div(b1.mul(0.8).add(0.62).mul(bredd)), d2 = d.mul(d); kor = T.max(kor, T.exp(d2.mul(d2).mul(-0.7)).mul(v)) })
        kor = kor.mul(spar).toVar()
        const brott = br(p.add(40), 31).y.mul(0.6).add(br(p, 19).z.mul(0.4))
        const rand = kor.mul(T.smoothstep(0.52, 0.86, brott.add(kor.sub(0.75).mul(0.2)).add(b.x.sub(0.5).mul(0.22)))).mul(0.85).toVar() // tonas ut i längdled: spåren ska inte se avhuggna ut
        // Packad snö med lös modd uppkastad bredvid spåren. I spåren är den brun och tunnsliten hela vägen, och bara här och där är asfalten bar
        const pack = b1.mul(b1).mul(0.022).add(0.012).add(T.max(0, b2.sub(0.42)).mul(0.02)).add(b3.mul(0.004)), modd = kor.mul(3).clamp().mul(kor.oneMinus()).mul(b2).mul(0.014)
        const g = pack.add(modd).mul(kor.mul(0.55).oneMinus()).mul(rand.oneMinus()).sub(kor.mul(kor).mul(SLITET)).sub(rand.mul(0.0012)).add(b3.mul(b2).mul(rand).mul(0.004))
        t.assign(T.mix(t, T.max(0, g), kv))
        smuts.assign(T.mix(smuts, b1.mul(0.4).add(0.22).add(kor.mul(0.7)).clamp(), kv))
      } else t.assign(T.mix(t, 0.02, kv))
      // Vallen är smutsig mot gatan
      const vall = V.add(b1.sub(0.5).mul(0.25)).add(0.02).div(0.27)
      smuts.assign(T.max(smuts, T.exp(vall.mul(vall).negate()).mul(T.smoothstep(0.15, 0.75, S)).mul(b3.add(b2).mul(0.15).mul(vall.negate().add(0.9).clamp()).add(0.12))))
      t.mulAssign(T.smoothstep(-0.35, 0.2, E.add(b2.sub(0.5).mul(0.35))).mul(0.97).add(0.03))
      const m = T.smoothstep(0.0006, 0.0055, t.mul(uSno).add(b.w.sub(0.5).mul(0.005)).add(b.z.sub(0.5).mul(0.003))).mul(T.smoothstep(0, 0.04, uSno))
      let l: Nod = skarmlutning(t.min(0.03), p)
      if (fin) { const tn = textur('mark/sno_n.jpg'); l = l.add(lut(T.texture(tn, p.div(0.9)), 0.22)).add(lut(T.texture(tn, p.yx.div(0.31)), 0.16)) }
      l = l.add(brus(p, 0.7).zw.sub(0.5).mul(0.12))
      ut.assign(T.vec4(m, smuts, l.x, l.y))
    })
    return ut
  })().toVar()
}

/** Lägger snön överst på ett markmaterial och sätter normalen. `l` = ytans egen lutning, `vat` = hur mycket mörkare den blir av väta. */
export function laggSno(mat: Nod, s: Nod, p: Nod, f: Nod, ra: Nod, l: Nod, o: { vat?: number; glans?: number; glitter?: boolean } = {}) {
  const { vat = 0.6, glans = 0.5 } = o, blot = T.smoothstep(0, 0.3, uSno), b = brus(p, 0.9), g = T.attribute('sno', 'vec4')
  mat.colorNode = T.mix(f.mul(T.mix(1, vat, blot)), snofarg(s.y, b), s.x)
  mat.roughnessNode = T.mix(T.mix(ra, glans, blot.mul(0.8)), 0.82, s.x)
  mat.positionNode = T.positionGeometry.add(T.vec3(0, g.x.mul(uSno), 0))
  // Våt mark i flack vinkel ska inte spegla det varma stråket vid horisonten (se snoPaMark i mark/sno.ts)
  if (mat instanceof MeshPhysicalNodeMaterial) mat.specularIntensityNode = T.mix(1, 0.22, blot.mul(s.x.oneMinus()))
  // Markens lutning + ytans egen + snöns form och korn
  const lutn = T.normalGeometry.xz.div(T.normalGeometry.y).add(l.mul(s.x.mul(T.smoothstep(0.02, 0.055, g.x).mul(0.25).add(0.75)).oneMinus())).add(s.zw.mul(s.x)).add(g.yz.mul(uSno))
  mat.normalNode = T.transformNormalToView(T.normalize(T.vec3(lutn.x, 1, lutn.y)))
  if (!o.glitter) return
  // Enstaka korn som blänker i vissa vinklar, som på snön runt nr 66
  const cell = T.floor(p.add(400).mul(260)), r = T.hash(cell.x.mul(1.37).add(cell.y.mul(917.3))), r2 = T.hash(cell.y.mul(3.11).add(cell.x.mul(431.7)))
  const vy = T.cameraPosition.sub(T.positionWorld).normalize(), fas = T.fract(r.mul(37).add(vy.x.mul(9).add(vy.z.mul(7)).add(vy.y.mul(5)).mul(r2.add(0.3))))
  const nara = T.smoothstep(2.4, 0.5, T.fwidth(p.x).add(T.fwidth(p.y)).mul(260))
  mat.emissiveNode = T.vec3(0.75, 0.88, 1).mul(T.smoothstep(0.975, 1, fas).mul(T.step(0.9, r2)).mul(nara).mul(0.5).mul(s.y.oneMinus()).mul(s.x).mul(uSno)).mul(nattdamp)
}
