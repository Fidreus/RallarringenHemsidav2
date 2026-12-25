/**
 * Gräsklipparens två material: ett tätt för allt på klipparen, med färg, blankhet och slag i hörnen, och skuggan på marken under den.
 * Hjulen, bygeln, tyget och skakningarna rör sig i hörnshadern. Inga texturer: mönstren räknas.
 */
import { MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, Vector3, Vector4 } from 'three/webgpu'
import { T, type Nod } from '../../mark/brus'
import type { Kvalitet } from '../../typer'
import { LED, SLAG } from './klippareform'

/** Det som ändras varje bild. Finns bara en klippare, så talen ligger direkt i materialet. */
export const nyaLagen = () => ({
  /** Så långt varje hjul har rullat, meter: bak till vänster, bak till höger, fram till vänster, fram till höger. */
  hjul: T.uniform(new Vector4()) as { value: Vector4 },
  /** Motorns skakning i meter, och bygelns vinkel (0 = intryckt). */
  skak: T.uniform(new Vector4()) as { value: Vector4 },
  /** Tyget: så långt det buktar ut i meter, och hur det skakar i sidled och i höjdled. */
  pase: T.uniform(new Vector3()) as { value: Vector3 },
  /** Solens riktning i klipparens ram. */
  sol: T.uniform(new Vector3(0, 1, 0)) as { value: Vector3 },
  /** Marken: solens skugga i meter per meter höjd åt sidan och framåt, hur stark den är, och hur stark skuggan mitt under är. */
  mark: T.uniform(new Vector4(0, 0, 0, 1)) as { value: Vector4 }
})
export type Lagen = ReturnType<typeof nyaLagen>

/** Kartan över solens skuggor ritas bara var tredje bild. Allt som kastar skugga flyttas så här många meter bort från solen, annars skuggar klipparen sig själv i ränder medan den rör sig. Skuggan på marken blir densamma. */
const UNDAN = 0.05

export function klipparmaterial(kval: Kvalitet, L: Lagen) {
  const lag = kval === 'lag', m = lag ? new MeshStandardNodeMaterial() : new MeshPhysicalNodeMaterial({ clearcoat: 1 }), c = T.attribute('farg', 'vec4'), d = T.attribute('data', 'vec4'), led = T.attribute('led', 'vec4'), uv = T.uv()
  const plats = (skugga: boolean): Nod => T.Fn(() => {
    const p = T.positionGeometry.toVar(), n = T.normalGeometry.toVar(), hjul = led.w.sub(LED.hjul).abs().lessThan(0.5)
    const kring = (v: Nod) => {
      const s = T.sin(v).toVar(), k = T.cos(v).toVar(), y = p.y.sub(led.y), z = p.z.sub(led.z), ny = n.y.mul(k).sub(n.z.mul(s)), nz = n.y.mul(s).add(n.z.mul(k))
      p.yz.assign(T.vec2(y.mul(k).sub(z.mul(s)).add(led.y), y.mul(s).add(z.mul(k)).add(led.z))); n.yz.assign(T.vec2(ny, nz))
    }
    T.If(hjul, () => { const H = L.hjul as Nod, par = T.select(led.z.greaterThan(0), H.zw, H.xy); kring(T.select(led.x.greaterThan(0), par.x, par.y).div(led.y)) })
    T.If(led.w.sub(LED.bygel).abs().lessThan(0.5), () => kring((L.skak as Nod).w))
    T.If(led.w.sub(LED.tyg).abs().lessThan(0.5), () => { const P = L.pase as Nod; p.addAssign(n.mul(uv.x).mul(P.x)); p.addAssign(T.vec3(P.y, P.z, 0).mul(uv.x)) })
    // Greppet hålls stilla av händerna, hjulen av marken
    T.If(hjul.not(), () => { p.addAssign((L.skak as Nod).xyz.mul(T.smoothstep(0.5, 0.97, p.y).oneMinus())) })
    if (skugga) return p.sub((L.sol as Nod).mul(UNDAN))
    T.normalLocal.assign(n)
    return p
  })()
  m.positionNode = plats(false)
  m.castShadowPositionNode = plats(true)

  const yta = T.Fn(() => {
    const p = T.positionGeometry, f = c.xyz.mul(c.xyz).toVar(), ra = c.w.toVar(), me = d.x.toVar(), glans = d.w.toVar(), slag = d.z.mul(255), ar = (k: number): Nod => T.step(slag.sub(k).abs(), 0.5), ndv = T.normalView.dot(T.positionViewDirection).clamp(0, 1).toVar()
    const n = T.mx_noise_float(p.mul(T.vec3(17, 23, 17))).toVar(), punkt = T.fwidth(p).length(), plast = ar(SLAG.plast), dack = ar(SLAG.dack), tyg = ar(SLAG.tyg)
    // Däcken: grova klackar i en vinkel. uv.x = varvet, uv.y = tvärs över, 1 på sidan
    const tvars = uv.y.abs(), klack = T.smoothstep(0.30, 0.38, T.fract(uv.x.mul(22 / (Math.PI * 2)).add(tvars.mul(0.5))).sub(0.5).abs()).max(T.smoothstep(0.1, 0.04, uv.y.sub(0.1).abs())).mul(T.step(tvars, 0.97))
    f.mulAssign(T.mix(1, T.mix(1.5, 0.28, klack), dack)); ra.addAssign(klack.mul(dack).mul(0.25))
    // På håll är hjulets hål bara målade
    const eker = T.fract(uv.x.mul(6 / (Math.PI * 2)).add(0.5)).sub(0.5).abs(), hal = T.step(eker, 0.27).mul(T.step(uv.y.sub(0.54).abs(), 0.15)).max(T.smoothstep(0.03, 0.015, uv.y.sub(0.8).abs()).mul(0.7)).mul(ar(SLAG.fals))
    f.mulAssign(hal.mul(0.85).oneMinus()); ra.assign(T.mix(ra, 0.95, hal))
    // Tyget: matt väv i lösa veck, med ludd i kanterna
    f.mulAssign(T.mix(1, n.mul(0.35).add(1).mul(T.sin(p.y.mul(2100)).mul(T.sin(p.z.add(p.x).mul(2100))).mul(T.smoothstep(0.0012, 0.0004, punkt)).mul(0.35).add(1)), tyg)); f.addAssign(ndv.oneMinus().pow(3).mul(0.02).mul(tyg))
    // Plasten är aldrig helt jämn, och matt där händer och gräs har nött
    ra.addAssign(n.mul(0.05).mul(plast))
    if (!lag) {
      // Genom den rökfärgade luckan skymtar batteriet: blicken följs ner till ett plan där det ligger
      const kam = T.cameraPosition.sub(T.modelWorldMatrix.mul(T.vec4(p, 1)).xyz), in_ = T.modelWorldMatrix.transpose().mul(T.vec4(kam, 0)).xyz.normalize().negate(), q = p.add(in_.mul(p.y.sub(0.225).max(0.012).div(in_.y.negate().max(0.35))))
      const i = (v: Nod, a: number, b: number, s = 0.004): Nod => T.smoothstep(a - s, a + s, v).mul(T.smoothstep(b + s, b - s, v)), block = i(q.x, -0.042, 0.042).mul(i(q.z, 0.11, 0.255)), ribb = T.sin(q.z.mul(420)).mul(0.12).add(0.88)
      const inne = T.vec3(0.034, 0.036, 0.046).mul(block).mul(ribb).add(T.vec3(0.09, 0.005, 0.009).mul(i(q.x, -0.02, 0.02)).mul(i(q.z, 0.075, 0.105))).add(T.vec3(0.02, 0.021, 0.028).mul(i(q.z, 0.27, 0.33)))
      f.addAssign(inne.mul(ndv.mul(0.8).add(0.1)).mul(ar(SLAG.lucka)))
    }
    // Damm och gräsklipp längst ner
    const smuts = T.smoothstep(0.17, 0.02, p.y.add(n.mul(0.06))).mul(plast.add(dack).add(tyg).min(1)).mul(n.mul(0.5).add(0.6)).mul(0.2)
    f.assign(T.mix(f, T.mix(T.vec3(0.085, 0.075, 0.05), T.vec3(0.05, 0.085, 0.018), T.smoothstep(-0.1, 0.25, n)), smuts)); ra.assign(T.mix(ra, 0.9, smuts)); glans.mulAssign(smuts.mul(2).oneMinus())
    return T.mat3(f, T.vec3(ra.clamp(0.05, 1), me, glans), T.vec3(0))
  })().toVar()
  m.colorNode = yta.element(0)
  m.roughnessNode = yta.element(1).x
  m.metalnessNode = yta.element(1).y
  m.aoNode = d.y
  if (m instanceof MeshPhysicalNodeMaterial) { m.clearcoatNode = yta.element(1).z; m.clearcoatRoughnessNode = T.mix(0.16, 0.04, yta.element(1).z) }
  return m
}

/** Skuggan på marken: mörkast under kåpan och hjulen. Där solens karta inte räcker till får den också en mjuk skugga bort från solen. */
export function markmaterial(L: Lagen) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), M = L.mark as Nod
  const p = T.positionGeometry.xz, lada = (q: Nod, x: number, z: number, hx: number, hz: number, mjuk: number): Nod => { const e = q.sub(T.vec2(x, z)).abs().sub(T.vec2(hx - mjuk * 0.4, hz - mjuk * 0.4)); return T.smoothstep(mjuk, 0, e.max(0).length()) }
  m.colorNode = T.vec3(0)
  m.opacityNode = T.Fn(() => {
    const under = lada(p, 0, 0.06, 0.2, 0.36, 0.13).mul(0.62).max(lada(p, 0, -0.45, 0.17, 0.2, 0.2).mul(0.34)).mul(M.w)
    const bort = (h: number): Nod => p.sub(M.xy.mul(h)), solen = lada(bort(0.14), 0, 0.02, 0.2, 0.42, 0.1).max(lada(bort(0.34), 0, -0.46, 0.18, 0.19, 0.12)).max(lada(bort(0.98), 0, -0.98, 0.2, 0.03, 0.05).mul(0.6)).mul(0.42).mul(M.z)
    return under.oneMinus().mul(solen.oneMinus()).oneMinus()
  })()
  return m
}
