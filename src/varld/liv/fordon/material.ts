/**
 * Två material för alla fordon: ett tätt med lack, däck, trä och lampor, och ett genomskinligt med rutor, skugga, ljuspölar, rök och snöstänk.
 * Hjul, styrning, blad och trampor rör sig i hörnshadern. Vad varje fordon gör just nu ligger i fyra tal per rad i `mesh.userData`.
 */
import { CustomBlending, DoubleSide, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Vector4, type Object3D } from 'three/webgpu'
import { T, type Nod } from '../../mark/brus'
import { SNOFARG, uNatt, uSno, uTid } from '../../miljo'
import type { Kvalitet } from '../../typer'
import { FRAMFOR, LAMPA, LED, SLAG } from './form'

/** Läget för ett fordon, samma objekt hela tiden. */
export interface Lagen {
  /** Rullad sträcka i meter, framhjulens vinkel eller midjans, redskapets lyft 0..1, vevens vinkel eller hur redskapet lutar i sidled. */
  ror: Vector4
  /** Strålkastare, broms, vänster och höger blinkers. */
  lampor: Vector4
  /** Kroppens nick och krängning i radianer, fjädring i meter, fart. */
  kropp: Vector4
  /** Snö framför bladet 0..1, rök 0..1, varningsljusets vinkel, varningsljuset tänt. */
  extra: Vector4
  /** Förare syns, last (1 gran, 2 paket, 3 kapell), solens skugga per meter höjd i sidled och längs. */
  syns: Vector4
  /** Markens höjd över fordonets plan 5 och 14 meter fram, styraxelns z, lastararmens vinkel när redskapet är lyft. */
  mark: Vector4
  /** Kroppens halva bredd, främre och bakre ände, halva spårvidden. */
  matt: Vector4
  /** Axlarnas z, halva avståndet mellan strålkastarna, hur långt de når. */
  axlar: Vector4
  /** Midjestyrt fordon: plogens vänstra och högra vinge i radianer, midjans z, vingarnas led i z. */
  midja: Vector4
  /** Lastararmens led, z och höjd, och redskapets fäste, z och höjd, med redskapet nere. Höjden 0 = inget midjestyrt fordon. */
  arm: Vector4
  /** Snövallen framför plogen: i mitten, vid vänster och höger spets. Plogens halva bredd. */
  vall: Vector4
  /** Så långt skopan har vridits ner från att vara tippad bakåt, i radianer. Var cylindern till en vinge sitter i fästet, x och z. */
  tipp: Vector4
}
export const nyaLagen = (): Lagen => ({ ror: new Vector4(), lampor: new Vector4(), kropp: new Vector4(), extra: new Vector4(), syns: new Vector4(1, 0, 0, 0), mark: new Vector4(), matt: new Vector4(0.8, 2.2, -2.2, 0.76), axlar: new Vector4(1.4, -1.3, 0.62, 16), midja: new Vector4(), arm: new Vector4(), vall: new Vector4(), tipp: new Vector4() })

const las = (namn: keyof Lagen): Nod => T.uniform(new Vector4()).onObjectUpdate(({ object }: { object: Object3D }) => object.userData[namn])
const vrid = (a: Nod, b: Nod, v: Nod): [Nod, Nod] => { const s = T.sin(v).toVar(), k = T.cos(v).toVar(); return [a.mul(k).sub(b.mul(s)), a.mul(s).add(b.mul(k))] }

/** Flyttar p och n (variabler) dit delen är just nu. */
function rorDel(p: Nod, n: Nod, led: Nod, lampa: Nod, U: { ror: Nod; kropp: Nod; extra: Nod; syns: Nod; mark: Nod; midja: Nod; arm: Nod; vall: Nod; tipp: Nod }) {
  const { ror, kropp, extra, syns, mark, midja, arm, vall, tipp } = U, framfor = T.step(FRAMFOR / 2, led.w).toVar(), slag = led.w.sub(framfor.mul(FRAMFOR)).toVar()
  const kring = (v: Nod) => { const [y, z] = vrid(p.y.sub(led.y), p.z.sub(led.z), v), [ny, nz] = vrid(n.y, n.z, v); p.yz.assign(T.vec2(y.add(led.y), z.add(led.z))); n.yz.assign(T.vec2(ny, nz)) }
  const gir = (x0: Nod, z0: Nod) => { const [z, x] = vrid(p.z.sub(z0), p.x.sub(x0), ror.y), [nz, nx] = vrid(n.z, n.x, ror.y); p.xz.assign(T.vec2(x.add(x0), z.add(z0))); n.xz.assign(T.vec2(nx, nz)) }
  const om = (k: number, gor: () => void) => T.If(slag.sub(k).abs().lessThan(0.5), gor)
  // Snötäcket växer upp ur ytan det ligger på
  T.If(lampa.sub(LAMPA.vinter).abs().lessThan(0.5), () => { p.y.subAssign(uSno.oneMinus().mul(0.09)) })
  om(LED.hjul, () => kring(ror.x.div(led.y)))
  om(LED.styrhjul, () => { kring(ror.x.div(led.y)); gir(led.x, led.z) })
  om(LED.styr, () => gir(led.x, led.z))
  // Lastaren: däcket plattas mot marken, armarna vrids kring sin led, och redskapet följer armens spets utan att luta. led.x = hur mycket fortare en cylinder vrids än armen
  om(LED.tunghjul, () => { kring(ror.x.div(led.y)); p.y.assign(p.y.max(0.004)) })
  om(LED.arm, () => kring(ror.z.mul(mark.w).mul(led.x.abs()).negate()))
  // Snövallen framför plogen växer med farten, olika mycket i mitten och vid spetsarna
  T.If(lampa.sub(LAMPA.rulle).abs().lessThan(0.5), () => {
    const v = uTid.mul(5), q = T.positionGeometry, bula = T.sin(q.x.mul(7).add(v)).mul(T.sin(q.x.mul(3.1).sub(v.mul(0.7)))).add(T.sin(q.x.mul(17).add(v.mul(2.3))).mul(0.4)), h = q.x.abs().div(vall.w.max(0.1)).min(1)
    p.assign(T.mix(T.vec3(p.x, led.y, led.z), p.add(n.mul(bula.mul(0.05))), extra.x.mul(T.mix(vall.x, T.select(q.x.greaterThan(0), vall.y, vall.z), h))))
  })
  T.If(slag.sub(11.5).abs().lessThan(0.75), () => {
    om(LED.vinge, () => {
      const v = T.select(led.x.greaterThan(0), midja.x, midja.y.negate())
      T.If(led.x.abs().greaterThan(0.999), () => { const [x, z] = vrid(p.x, p.z.sub(midja.w), v), [nx, nz] = vrid(n.x, n.z, v); p.xz.assign(T.vec2(x, z.add(midja.w))); n.xz.assign(T.vec2(nx, nz)) }).Else(() => {
        // Cylindern från fästet till vingen (led.yz): |led.x| = hur långt ut på den. Den pekar alltid rakt mot sitt öra, och behåller sin längd så länge det går
        const s = T.sign(led.x), in_ = T.vec2(tipp.y.mul(s), tipp.z), [x, z] = vrid(led.y.mul(s), led.z.sub(midja.w), v), d0 = T.vec2(led.y.mul(s), led.z).sub(in_), d1 = T.vec2(x, z.add(midja.w)).sub(in_)
        p.xz.addAssign(d1.mul(d0.length().div(d1.length()).min(1.5)).sub(d0).mul(led.x.abs()))
      })
    })
    om(LED.redskap, () => { const [y, z] = vrid(p.y.sub(arm.w), p.z.sub(arm.z), tipp.x), [ny, nz] = vrid(n.y, n.z, tipp.x); p.yz.assign(T.vec2(y.add(arm.w), z.add(arm.z))); n.yz.assign(T.vec2(ny, nz)) })
    const f = arm.zw.sub(arm.xy), [y, z] = vrid(f.y, f.x, ror.z.mul(mark.w).negate())
    p.y.addAssign(y.sub(f.y).add(p.x.mul(ror.w))); p.z.addAssign(z.sub(f.x))
  })
  om(LED.vev, () => kring(ror.w))
  om(LED.pedal, () => { const [y, z] = vrid(led.x, T.float(0), ror.w); p.y.addAssign(y.sub(led.x)); p.z.addAssign(z) }) // led.x = vevarmens längd, uppåt på vänster sida
  om(LED.framvagn, () => gir(T.float(0), mark.z))
  om(LED.framhjul, () => { kring(ror.x.div(led.y)); gir(T.float(0), mark.z) })
  T.If(slag.lessThan(0.5).or(slag.sub(4).abs().lessThan(1.5)).or(slag.sub(11.5).abs().lessThan(0.75)), () => {
    p.addAssign(T.vec3(kropp.y.mul(p.y.sub(0.35)).negate(), kropp.x.mul(p.z).negate().add(kropp.y.mul(p.x)).add(kropp.z), kropp.x.mul(p.y.sub(0.35))))
  })
  // Framvagnen med allt som sitter på den viks kring midjan
  T.If(framfor.greaterThan(0.5), () => gir(T.float(0), midja.z))
  // Det som inte finns just nu dras ihop till en punkt
  const finns = (k: number, v: Nod) => T.If(lampa.sub(k).abs().lessThan(0.5).and(v.not()), () => { p.assign(T.vec3(0, 0.6, 0)) })
  finns(LAMPA.vinter, uSno.greaterThan(0.02)); finns(LAMPA.sommar, uSno.lessThan(0.5)); finns(LAMPA.forare, syns.x.greaterThan(0.5)); finns(LAMPA.mossa, syns.x.greaterThan(0.5).and(uSno.greaterThan(0.02)))
  finns(LAMPA.gran, syns.y.sub(1).abs().lessThan(0.5)); finns(LAMPA.paket, syns.y.sub(2).abs().lessThan(0.5)); finns(LAMPA.kapell, syns.y.sub(3).abs().lessThan(0.5))
}

const rader = () => ({ ror: las('ror'), lampor: las('lampor'), kropp: las('kropp'), extra: las('extra'), syns: las('syns'), mark: las('mark'), matt: las('matt'), axlar: las('axlar'), midja: las('midja'), arm: las('arm'), vall: las('vall'), tipp: las('tipp') })
const slagnod = () => { const d = T.attribute('data', 'vec4'), s = d.z.mul(255), l = d.w.mul(255); return { d, s, l, ar: (k: number): Nod => s.sub(k).abs().lessThan(0.5), S: (k: number): Nod => T.step(s.sub(k).abs(), 0.5), L: (k: number): Nod => T.step(l.sub(k).abs(), 0.5) } }

const GUL = T.vec3(1, 0.36, 0.02)
/** Hur starkt varningsljusets svepande stråle träffar åt hållet v (radianer). */
const svep = (v: Nod, fas: Nod, skarpa: number): Nod => T.exp(T.cos(v.sub(fas)).sub(1).mul(skarpa))

/** Allt tätt. `farg` = roten ur färgen + råhet, `data` = metall, skymning, mönster, lampa. */
export function tattMaterial(kval: Kvalitet) {
  const lag = kval === 'lag', m = lag ? new MeshStandardNodeMaterial({ side: DoubleSide }) : new MeshPhysicalNodeMaterial({ side: DoubleSide, clearcoat: 1 }), c = T.attribute('farg', 'vec4'), led = T.attribute('led', 'vec4'), uv = T.uv(), U = rader(), { d, l, ar, S, L } = slagnod()
  m.positionNode = T.Fn(() => {
    const p = T.positionGeometry.toVar(), n = T.normalGeometry.toVar()
    rorDel(p, n, led, l, U)
    T.normalLocal.assign(n)
    return p
  })()
  const lack = S(SLAG.lack), yta = T.Fn(() => {
    const p = T.positionGeometry, farg = c.xyz.mul(c.xyz).toVar(), ra = c.w.toVar(), metall = d.x.toVar(), glod = T.vec3(0).toVar(), upp = T.normalWorldGeometry.y, fram = T.select(T.frontFacing, 1, 0)
    const ndv = T.normalView.dot(T.positionViewDirection).clamp(0, 1).toVar(), dack = S(SLAG.dack), tra = S(SLAG.tra), tyg = S(SLAG.tyg), plat = S(SLAG.plat), gran = S(SLAG.gran), sn = S(SLAG.sno), maskin = S(SLAG.maskin)
    // Ett brus per bildpunkt, med koordinater efter ytans slag
    const q = p.mul(5.5).toVar()
    T.If(ar(SLAG.tra), () => { q.assign(T.vec3(uv.x.mul(3), uv.y.mul(70), led.y.mul(9))) })
    T.If(ar(SLAG.dack), () => { q.assign(T.vec3(uv.x.mul(14), uv.y.mul(9), led.z)) })
    T.If(ar(SLAG.sno), () => { q.assign(p.mul(T.vec3(16, 16, 16)).add(T.vec3(0, U.extra.x.mul(uTid.mul(-9)), 0))) })
    T.If(ar(SLAG.gran), () => { q.assign(p.mul(70)) })
    const n = T.mx_noise_float(q).toVar()
    // Maskinlacken är mattare och djupare gul i solen, annars bleknar den till persika
    farg.mulAssign(T.mix(1, T.mix(T.vec3(0.88, 0.77, 0.38), T.vec3(1), uSno), maskin))
    // Lack: djup kulör som ljusnar rakt på, flingor på nära håll, damm eller saltstänk nertill
    farg.mulAssign(T.mix(1, ndv.pow(1.4).mul(0.75).add(0.45), lack))
    // Utan klarlack blir mörka kulörer för klara
    if (lag) farg.mulAssign(T.mix(1, T.mix(T.mix(0.6, 1.7, uNatt), 1, T.smoothstep(0.02, 0.25, farg.y)), lack)) // i skymningen är det tvärtom: där blir mörkblått svart
    else {
      const cell = T.floor(p.mul(620)), h = T.fract(T.sin(cell.dot(T.vec3(12.99, 78.23, 37.72))).mul(43758.545)), syns = T.smoothstep(0.004, 0.0008, T.fwidth(p).length())
      farg.addAssign(farg.mul(6).add(0.012).mul(h.pow(9)).mul(syns).mul(lack).mul(metall))
    }
    const stank = T.smoothstep(T.mix(0.56, 1.5, maskin), 0.14, p.y.add(n.mul(0.14))).mul(lack.max(plat).max(maskin)).mul(T.mix(0.05, 0.22, uSno)).toVar()
    farg.assign(T.mix(farg, T.mix(T.vec3(0.13, 0.115, 0.095), T.vec3(0.36, 0.37, 0.39), uSno), stank)); ra.assign(T.mix(ra, 0.8, stank)); metall.mulAssign(stank.oneMinus())
    // Sliten plåt: repor ner till metallen
    const nott = T.smoothstep(0.34, 0.52, n.add(T.sin(p.y.mul(41).add(p.x.mul(13))).mul(0.12))).mul(plat)
    farg.assign(T.mix(farg, T.vec3(0.19, 0.17, 0.16), nott.mul(0.75))); ra.addAssign(nott.mul(0.15))
    // Däck: spår med packad snö på vintern, damm på flankerna
    const monster = T.step(0.75, uv.y.abs()).oneMinus().mul(T.max(T.smoothstep(0.30, 0.36, T.fract(uv.x.mul(28 / Math.PI).add(uv.y.abs().mul(1.7))).sub(0.5).abs()), T.smoothstep(0.09, 0.05, uv.y.abs().sub(0.3).abs())))
    farg.assign(T.mix(farg, T.mix(farg.mul(n.mul(0.35).add(1).sub(monster.mul(0.6))), T.vec3(0.62, 0.66, 0.72), T.max(monster.mul(0.2).mul(T.smoothstep(0.016, 0.005, T.fwidth(p).length())), T.smoothstep(0.1, 0.7, n).mul(0.24)).mul(uSno)), dack))
    // Brädor, tyg, barr och kedja
    farg.mulAssign(T.mix(1, n.mul(0.42).add(0.95).mul(T.smoothstep(0.006, 0.016, T.fract(uv.y.div(0.105)).sub(0.5).abs().sub(0.5).abs().mul(0.105)).mul(0.6).add(0.4)), tra))
    farg.mulAssign(n.mul(tyg.mul(0.10).add(gran.mul(0.6))).add(1)); farg.addAssign(farg.mul(ndv.oneMinus().pow(3)).mul(tyg.mul(0.9)))
    farg.mulAssign(T.mix(1, T.step(0.5, T.fract(uv.x.sub(U.ror.w.mul(0.095)).div(0.025))).mul(1.2).add(0.35), S(SLAG.kedja)))
    farg.mulAssign(T.mix(1, T.smoothstep(0.22, 0.34, T.fract(uv.x.mul(42)).sub(0.5).abs()).mul(T.smoothstep(0.22, 0.34, T.fract(uv.y.mul(42)).sub(0.5).abs())).mul(0.8).add(0.2), S(SLAG.galler)))
    // Snö på det som vetter uppåt. uv.x på lacken = hur mycket som får ligga kvar
    const ligger = T.mix(T.mix(0.8, uv.x, lack), uv.x.min(1).mul(T.step(T.mod(led.w, FRAMFOR).sub(LED.tunghjul).abs(), 0.5).oneMinus()), maskin), sno = T.smoothstep(0.72, 0.95, upp.add(n.mul(0.22)).add(ligger.sub(0.8).mul(0.6))).mul(uSno).mul(ligger).mul(dack.add(S(SLAG.reflex)).add(S(SLAG.galler)).oneMinus().max(0)).mul(T.step(0.7, d.y)).toVar()
    const vit = T.max(sno, sn)
    farg.assign(T.mix(farg, T.color(SNOFARG).mul(n.mul(0.07).add(0.97)), vit)); ra.assign(T.mix(ra, 0.86, vit)); metall.mulAssign(vit.oneMinus())
    // Lamporna. Strålkastaren är hetast i mitten, blinkers och bromsljus färgar bara sin egen lins
    const { lampor, extra } = U, mitt = ndv.pow(2).mul(0.8).add(0.35)
    glod.addAssign(T.vec3(1, 0.87, 0.68).mul(L(LAMPA.fram)).mul(lampor.x).mul(d.y).mul(mitt).mul(T.mix(7, 11, uNatt)))
    glod.addAssign(T.vec3(1, 0.022, 0.012).mul(L(LAMPA.bak).mul(lampor.x.mul(0.85).add(lampor.y.mul(1.7))).add(L(LAMPA.stopp).mul(lampor.y).mul(2.6))).mul(T.sin(p.y.mul(118)).mul(0.18).add(0.85)))
    glod.addAssign(GUL.mul(L(LAMPA.vanster).mul(lampor.z).add(L(LAMPA.hoger).mul(lampor.w))).mul(3))
    glod.addAssign(T.vec3(1, 0.93, 0.82).mul(L(LAMPA.back).mul(T.step(U.kropp.w, -0.05).mul(2.5)).add(L(LAMPA.arbete).mul(lampor.x).mul(uNatt).mul(9))).mul(mitt))
    const kam = T.cameraPosition.sub(T.modelWorldMatrix.mul(T.vec4(p, 1)).xyz), lk = T.modelWorldMatrix.transpose().mul(T.vec4(kam, 0)).xyz
    glod.addAssign(GUL.mul(L(LAMPA.varning)).mul(extra.w).mul(svep(T.atan(lk.x, lk.z), extra.z, 7).mul(16).add(0.55)))
    const reflex = S(SLAG.reflex)
    glod.addAssign(farg.mul(reflex).mul(uNatt.mul(0.35).add(0.05)))
    // Lastarens arbetslampor sitter framtill på hytten och lyser ner över armarna, plogen och snön framför
    T.If(led.w.greaterThan(FRAMFOR / 2).or(ar(SLAG.sno)), () => {
      const till = T.vec3(0, 3.3, U.midja.z.add(0.2)).sub(p), d2 = till.dot(till), rulle = L(LAMPA.rulle)
      glod.addAssign(farg.mul(T.vec3(1, 0.84, 0.60)).mul(T.normalGeometry.dot(till.div(d2.sqrt())).add(rulle.mul(0.35)).max(0).div(d2.mul(0.07).add(0.6))).mul(U.lampor.x).mul(uNatt).mul(T.step(0.1, U.arm.y)).mul(0.42))
    })
    // Baksidan av plåten är den mörka insidan, men en hoprullad snövall är vit hela vägen
    farg.assign(T.mix(T.vec3(0.012), farg, T.max(fram, sn))); ra.assign(T.mix(0.95, ra, fram)); metall.mulAssign(fram); glod.mulAssign(fram)
    return T.mat3(farg, T.vec3(ra.clamp(0.04, 1), metall.clamp(0, 1), lack.add(maskin.mul(uSno.mul(0.18).add(0.12))).mul(fram).mul(T.max(vit, stank.mul(0.9)).oneMinus())), glod)
  })().toVar()
  m.colorNode = yta.element(0)
  m.roughnessNode = yta.element(1).x
  m.metalnessNode = yta.element(1).y
  m.emissiveNode = yta.element(2)
  m.aoNode = d.y
  if (m instanceof MeshPhysicalNodeMaterial) { m.clearcoatNode = yta.element(1).z; m.clearcoatRoughnessNode = T.mix(0.03, 0.12, uSno) }
  return m
}

/** Vanligt material, men bara rutor och lampglas (slag 20 och 26) får glans. Annars lägger glansen en blek fyrkant över hela rökkortet. */
class Glasnat extends MeshStandardNodeMaterial {
  setupSpecular() {
    const { ar } = slagnod(), k = T.select(ar(SLAG.glas).or(ar(SLAG.lampglas)), 1, 0)
    T.specularColor.assign(k.mul(0.04)); T.specularColorBlended.assign(k.mul(0.04)); T.specularF90.assign(k)
  }
}

/** Rutor, lampglas, skuggan på marken, ljuspölar, rök och snöstänk i ett ritanrop. Färgen är redan gånger täckningen, så att skugga och sken ryms i samma nät. */
export function glasMaterial() {
  const m = new Glasnat({ transparent: true, depthWrite: false, side: DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), c = T.attribute('farg', 'vec4'), led = T.attribute('led', 'vec4'), uv = T.uv(), U = rader(), { l, ar, s } = slagnod()
  // Från hörnen: hur gammal flingan är (0 till 1), och hur mycket som syns åt kamerans håll
  const vAlder = T.varyingProperty('float', 'vAlder'), vKam = T.varyingProperty('float', 'vKam'), vPlan = T.varyingProperty('vec2', 'vPlan')
  const { ror, lampor, kropp, extra, mark, matt, axlar, syns, midja, arm, vall } = U, midjestyrd = T.step(0.1, arm.y), vik = ror.y.mul(midjestyrd)
  m.positionNode = T.Fn(() => {
    const p = T.positionGeometry.toVar(), n = T.normalGeometry.toVar(), mv = T.modelViewMatrix, sida = T.vec3(mv.element(0).x, mv.element(1).x, mv.element(2).x), upp = T.vec3(mv.element(0).y, mv.element(1).y, mv.element(2).y)
    vAlder.assign(0); vKam.assign(1); vPlan.assign(p.xz)
    const fram = (q: Nod, n: Nod) => { const [z, x] = vrid(q.z.sub(midja.z), q.x, vik), [nz, nx] = vrid(n.z, n.x, vik); q.xz.assign(T.vec2(x, z.add(midja.z))); n.xz.assign(T.vec2(nx, nz)) }
    T.If(s.lessThan(20.5).or(s.greaterThan(25.5)), () => rorDel(p, n, led, l, U))
    // Marken framför följer gatans lutning, och dras lite mot kameran så att spår i snön inte skär igenom
    T.If(ar(SLAG.mark).or(ar(SLAG.varnpol)), () => {
      // Remsan under ett midjestyrt fordon böjs mjukt i en båge, så att den inte veckar sig. Var framvagnen är räknas om per bildpunkt
      T.If(ar(SLAG.mark).and(vik.abs().greaterThan(0.001)), () => {
        const s = p.z.sub(midja.z), k = vik.div(6), t = s.clamp(-3, 3).add(3), v = k.mul(t), rak = s.sub(3).max(0), sv = T.sin(v), kv = T.cos(v)
        p.assign(T.vec3(kv.oneMinus().div(k).add(rak.mul(sv)).add(p.x.mul(kv)), p.y, sv.div(k).add(rak.mul(kv)).sub(p.x.mul(sv)).add(midja.z).sub(3).add(s.add(3).min(0))))
      })
      vPlan.assign(p.xz)
      const z = T.positionGeometry.z.sub(matt.y).max(0), t = z.div(14), k = mark.y.mul(0.357).sub(mark.x).div(0.2296)
      p.y.addAssign(k.mul(t).add(mark.y).sub(k).mul(t))
      // Varningsljusets sken ligger tätt mot marken intill maskinen, annars syns det ovanpå däcken
      const mot = T.cameraPosition.sub(T.modelWorldMatrix.mul(T.vec4(p, 1)).xyz), avst = mot.length(), ut = T.smoothstep(0.24, 0.55, uv.length()), at = T.positionGeometry.x.abs().sub(1.6), lyft = uSno.mul(T.select(ar(SLAG.mark), midjestyrd.mul(T.smoothstep(0.3, 2, at)).mul(0.2).add(0.03), ut.mul(0.075).add(0.02))).add(0.012)
      // Lastarens ljus räcker upp över plogvallen och tomterna: det dras längre mot kameran, men bara där det är fritt från maskinen
      const dras = T.mix(avst.mul(0.03).min(0.3).mul(T.smoothstep(0.6, 2.2, z)), avst.mul(0.06).min(0.8).mul(T.smoothstep(0.5, 2, T.max(T.max(z, matt.z.sub(T.positionGeometry.z)), at))), midjestyrd)
      p.addAssign(T.modelWorldMatrix.transpose().mul(T.vec4(mot.div(avst).mul(T.select(ar(SLAG.mark), dras, avst.mul(0.06).min(0.6).mul(ut))).add(T.vec3(0, lyft, 0)), 0)).xyz)
      n.assign(T.vec3(0, 1, 0))
    })
    // Rök och snö: varje flinga räknar sin egen bana och börjar om
    T.If(ar(SLAG.rok).or(ar(SLAG.stank)), () => {
      const kast = T.float(1).toVar()
      // Snön som kastas av plogen: vingen som pekar bakåt kastar ut den vid spetsen, den som pekar framåt för den inåt
      T.If(l.sub(LAMPA.fram).abs().lessThan(0.5), () => {
        const v = T.select(p.x.greaterThan(0), midja.x, midja.y.negate()), [x, z] = vrid(p.x, p.z.sub(midja.w), v), ut = v.mul(T.sign(p.x)).mul(-2).clamp(-1, 1)
        p.xz.assign(T.vec2(x, z.add(midja.w))); n.x.mulAssign(ut); n.y.mulAssign(ut.max(0).mul(0.65).add(0.35)); kast.assign(ut.max(0).mul(0.75).add(0.25)); fram(p, n)
      })
      const t = T.fract(uTid.div(led.y).add(led.x)), a = t.mul(led.y), g = T.select(ar(SLAG.stank), 3.4, 0), slump = T.fract(led.x.mul(17.31).add(T.floor(uTid.div(led.y).add(led.x)).mul(0.618)))
      const bort = kropp.w.mul(a).mul(T.select(ar(SLAG.stank), T.select(l.sub(LAMPA.fram).abs().lessThan(0.5), 0.12, 0.55), 0.92))
      p.addAssign(n.mul(a).mul(slump.mul(0.5).add(0.75))); p.y.subAssign(a.mul(a).mul(g)); p.z.subAssign(bort)
      p.xz.addAssign(T.vec2(T.sin(slump.mul(40)), T.cos(slump.mul(53))).mul(t).mul(led.w.mul(0.35)))
      p.y.assign(p.y.max(0.03))
      // Dras lite mot kameran, så att snön framför plogen inte skär igenom molnen
      T.If(l.sub(LAMPA.fram).abs().lessThan(0.5), () => { p.addAssign(T.modelWorldMatrix.transpose().mul(T.vec4(T.normalize(T.cameraPosition.sub(T.modelWorldMatrix.mul(T.vec4(p, 1)).xyz)), 0)).xyz.mul(0.4)) })
      const stor = T.mix(led.z, led.w, T.sqrt(t)), v = slump.mul(6.28).add(t.mul(1.2)), kv = T.cos(v), sv = T.sin(v), w = T.vec2(uv.x.mul(kv).sub(uv.y.mul(sv)), uv.x.mul(sv).add(uv.y.mul(kv))).mul(stor)
      const pa = T.select(ar(SLAG.stank), extra.x, extra.y).mul(kast)
      p.addAssign(sida.mul(w.x).add(upp.mul(w.y)).mul(T.step(0.02, pa))); vPlan.assign(p.xy)
      vAlder.assign(t); vKam.assign(pa); n.assign(T.normalize(T.vec3(0, 1, 0).add(upp.mul(0.6))))
    })
    // Gloria runt strålkastare och varningsljus: vänd mot kameran, starkast rakt framifrån
    T.If(ar(SLAG.gloria), () => {
      T.If(l.sub(LAMPA.fram).abs().lessThan(0.5), () => fram(p, n))
      const mot = T.modelWorldMatrix.transpose().mul(T.vec4(T.cameraPosition.sub(T.modelWorldMatrix.mul(T.vec4(p, 1)).xyz), 0)).xyz.toVar(), avst = mot.length().toVar()
      const riktad = T.dot(mot.div(avst), n).max(0).pow(3), runt = svep(T.atan(mot.x, mot.z), extra.z, 7).mul(extra.w)
      vKam.assign(T.select(l.greaterThan(LAMPA.varning - 0.5), runt, riktad.mul(lampor.x).mul(uNatt)))
      p.addAssign(mot.div(avst).mul(0.12)); p.addAssign(sida.mul(uv.x).add(upp.mul(uv.y)).mul(led.z.add(avst.mul(led.w))).mul(T.step(0.01, vKam)))
    })
    T.normalLocal.assign(n)
    return p
  })()
  const ut = T.Fn(() => {
    const farg = T.vec3(0).toVar(), glod = T.vec3(0).toVar(), alfa = T.float(0).toVar(), ra = T.float(1).toVar(), ao = T.float(1).toVar(), p = T.positionGeometry, r2 = uv.dot(uv)
    T.If(ar(SLAG.mark), () => {
      ao.assign(0)
      // bak = bakvagnens plan, fr = framvagnens. På ett fordon utan midja är de samma
      const mj = midjestyrd, bakre = vPlan, fr = T.Fn(() => { const [z, x] = vrid(vPlan.y.sub(midja.z), vPlan.x, vik.negate()); return T.vec2(x, z.add(midja.z)) })().toVar()
      const lada = (q: Nod, hx: Nod, h: Nod, z0: Nod, soft: Nod | number) => T.smoothstep(soft, 0, T.length(T.max(T.vec2(q.x.abs().sub(hx), q.y.sub(z0).abs().sub(h)), 0)))
      const halva = (q: Nod, z0: Nod, z1: Nod) => lada(q, matt.x.sub(0.28), z1.sub(z0).mul(0.5).sub(0.3), z1.add(z0).mul(0.5), 0.62)
      const tung = T.step(0.1, axlar.z), langd = matt.y.sub(matt.z).mul(0.5), mitt = matt.y.add(matt.z).mul(0.5), kropps = T.max(halva(bakre, matt.z, T.mix(matt.y, midja.z.add(0.7), mj)), halva(fr, T.mix(matt.z, midja.z.sub(0.7), mj), T.mix(matt.y, arm.z.add(0.3), mj))).pow(1.5).mul(T.mix(0.45, 0.78, tung)).toVar()
      // Lådcykeln (tung = 0) har sitt enda bakhjul mitt under sig
      const hjul = (q: Nod, z: Nod, spar: Nod) => { const h = T.vec2(q.x.abs().sub(spar), q.y.sub(z)).div(T.mix(T.vec2(0.17, 0.24), T.vec2(0.30, 0.40), mj)); return T.exp(h.dot(h).negate()).mul(T.mix(0.6, 0.8, mj)) }
      const skugga = T.float(1).sub(T.float(1).sub(kropps).mul(T.float(1).sub(hjul(fr, axlar.x, matt.w))).mul(T.float(1).sub(hjul(bakre, axlar.y, matt.w.mul(tung))))).toVar()
      // Solens skugga på dagen: kroppen dragen längs ljuset, som det konvexa höljet av en låda och samma låda flyttad
      const svept = (pl: Nod, sol: Nod, hx: Nod, hz: Nod, z0: Nod, h: number, soft: number) => { const e = sol.mul(h), q = T.vec2(pl.x, pl.y.sub(z0)).sub(e.mul(0.5)), k = e.div(e.length().max(1e-3)); return T.smoothstep(soft, -soft, T.max(T.max(q.x.abs().sub(hx.add(e.x.abs().mul(0.5))), q.y.abs().sub(hz.add(e.y.abs().mul(0.5)))), q.x.mul(k.y).sub(q.y.mul(k.x)).abs().sub(hx.mul(k.y.abs()).add(hz.mul(k.x.abs()))))) }
      T.If(mj.lessThan(0.5), () => {
        skugga.assign(T.max(skugga, T.max(svept(bakre, syns.zw, matt.x.mul(0.96), langd.mul(0.97), mitt, 0.82, 0.10), svept(bakre, syns.zw, matt.x.mul(0.74), langd.mul(0.62), mitt.sub(langd.mul(0.22)), 1.4, 0.16)).mul(T.mix(0.42, 0.62, tung)).mul(uNatt.oneMinus())))
      }).Else(() => {
        // Plogen står tätt mot marken: en skugga längs vingarna. Mot solen: motorhuv och hytt i bakvagnens riktning, hjul, armar och redskap i framvagnens
        const v = T.select(fr.x.greaterThan(0), midja.x, midja.y), d = fr.y.sub(midja.w).add(0.12).mul(T.cos(v)).sub(fr.x.abs().mul(T.sin(v))).abs(), ut = fr.x.abs().mul(T.cos(v)).add(fr.y.sub(midja.w).mul(T.sin(v)))
        skugga.assign(T.max(skugga, T.smoothstep(0.75, 0.05, d).mul(T.smoothstep(vall.w.add(0.25), vall.w.sub(0.15), ut)).mul(ror.z.mul(-0.4).add(0.72))))
        const sf = T.Fn(() => { const [z, x] = vrid(syns.w, syns.z, vik.negate()); return T.vec2(x, z) })().toVar(), z = midja.z, f = T.float, max = (...a: Nod[]) => a.reduce((q, w) => T.max(q, w))
        skugga.assign(T.max(skugga, max(svept(bakre, syns.zw, f(1.15), f(1.68), z.sub(1.82), 1.45, 0.10), svept(bakre, syns.zw, f(0.57), f(1.05), z.sub(2.2), 2.3, 0.12), svept(bakre, syns.zw, f(0.76), f(0.62), z.sub(0.62), 3.3, 0.16), svept(fr, sf, f(1.25), f(0.8), axlar.x, 1.3, 0.12), svept(fr, sf, f(0.56), f(1.05), z.add(1.5), 1.95, 0.14), svept(fr, sf, vall.w.mul(0.98), f(0.5), midja.w, 1.2, 0.12)).mul(0.62).mul(uNatt.oneMinus())))
      })
      // Halvljuset: två överlappande käglor med tydlig övre gräns, lite mer åt höger. Lastarens strålkastare sitter högt och långt bak: käglan är redan bred när den går över plogen
      const fram = fr.y.sub(matt.y).toVar(), stral = (x: Nod) => { const b = fr.x.sub(x).add(fram.max(0).mul(0.05)).div(fram.max(0).mul(0.30).add(T.mix(0.22, 1.15, mj))); return T.exp(b.mul(b).mul(-1.15)) }
      const nar = axlar.w, ljus = stral(axlar.z).add(stral(axlar.z.negate())).mul(T.smoothstep(0.1, 2.6, fram.add(mj.mul(0.7)))).mul(T.exp(fram.max(0).div(nar).mul(-2.6))).mul(T.smoothstep(nar, nar.mul(0.45), fram)).mul(lampor.x).mul(uNatt).mul(T.mix(0.35, 1, tung))
      const b = bakre.sub(T.vec2(0, matt.z.sub(0.5))), bak = T.exp(b.mul(b).dot(T.vec2(0.9, 1.3)).negate()).mul(T.smoothstep(matt.z.add(0.4), matt.z.sub(0.2), bakre.y)).mul(uNatt)
      const sida = (v: Nod, x: number) => { const a = fr.sub(T.vec2(matt.x.add(0.3).mul(x), matt.y.sub(0.3))), e = bakre.sub(T.vec2(matt.x.add(0.3).mul(x), matt.z.add(0.2))); return T.exp(a.dot(a).mul(-1.6)).add(T.exp(e.dot(e).mul(-1.6))).mul(v) }
      // Arbetslamporna i hyttens överkant: ett brett vitt sken bakåt och åt sidorna framtill
      const w0 = bakre.sub(T.vec2(0, matt.z.sub(1.1))).div(T.vec2(2.2, 1.5)), w1 = fr.sub(T.vec2(0, matt.y.sub(0.2))).div(T.vec2(3.4, 2.2)), arbete = T.exp(w0.dot(w0).negate()).mul(T.smoothstep(matt.z.add(0.2), matt.z.sub(1.4), bakre.y)).mul(0.34).add(T.exp(w1.dot(w1).negate()).mul(0.6)).mul(mj).mul(lampor.x).mul(uNatt).toVar()
      const kant = T.smoothstep(1, 0.7, led.x.abs()) // tonar ut i remsans kant
      glod.assign(T.vec3(1, 0.79, 0.48).mul(ljus.mul(0.36)).add(T.vec3(1, 0.88, 0.70).mul(arbete.mul(0.16))).add(T.vec3(1, 0.03, 0.01).mul(bak).mul(lampor.x.mul(0.035).add(lampor.y.mul(0.08)))).add(GUL.mul(sida(lampor.z, 1).add(sida(lampor.w, -1))).mul(uNatt.mul(0.09).add(0.01))).mul(uSno.mul(0.6).add(0.4)).mul(kant))
      alfa.assign(T.max(skugga, ljus.mul(0.22).add(arbete.mul(0.14)).add(bak.mul(lampor.x.mul(0.1).add(lampor.y.mul(0.28)))).min(0.4)).mul(kant))
    }).ElseIf(ar(SLAG.varnpol), () => {
      // Varningsljuset sveper runt över marken
      ao.assign(0)
      const r = uv.length(), v = T.atan(uv.x, uv.y)
      const k = svep(v, extra.z, 10).add(svep(v, extra.z, 1.2).mul(0.08)).mul(extra.w).mul(T.smoothstep(1, 0.15, r).pow(1.4)).mul(T.smoothstep(0.10, 0.30, r)).toVar()
      glod.assign(T.vec3(1, 0.43, 0.03).mul(k).mul(uNatt.mul(0.21).add(0.012)).mul(uSno.mul(0.6).add(0.4))); alfa.assign(k.mul(uNatt).mul(0.42))
    }).ElseIf(ar(SLAG.rok), () => {
      const n = T.mx_noise_float(T.vec3(uv.mul(1.6), led.x.mul(31).add(vAlder.mul(2))))
      farg.assign(c.xyz.mul(c.xyz)); alfa.assign(T.smoothstep(1, 0.05, r2.add(n.mul(0.45))).mul(T.smoothstep(1, 0.4, r2)).mul(c.w).mul(T.smoothstep(0, 0.12, vAlder)).mul(vAlder.oneMinus().pow(1.6)).mul(vKam))
    }).ElseIf(ar(SLAG.stank), () => {
      const plog = T.step(l.sub(LAMPA.fram).abs(), 0.5), n = T.mx_noise_float(T.vec3(uv.mul(c.x.mul(5).add(1.2).add(plog)), led.x.mul(57).add(vAlder.mul(plog)))).add(T.mx_noise_float(T.vec3(uv.mul(3.4), led.x.mul(31))).mul(plog).mul(c.x.oneMinus()).mul(0.6)).add(plog.mul(c.x.oneMinus()).mul(0.10)) // plogens snö är flikigare, tätnar när den slungas ut och tonar bort mot marken
      farg.assign(T.color(SNOFARG)); glod.assign(GUL.mul(extra.w).mul(0.05).mul(uNatt).add(T.vec3(1, 0.90, 0.76).mul(plog).mul(lampor.x).mul(uNatt).mul(0.24))); alfa.assign(T.smoothstep(1, T.mix(0.05, 0.75, c.x), r2.add(n.mul(0.75))).mul(T.smoothstep(1, 0.5, r2)).mul(c.w).mul(T.smoothstep(0, plog.mul(0.22).add(0.06), vAlder)).mul(T.smoothstep(1, plog.mul(-0.35).add(0.55), vAlder)).mul(vKam).mul(T.mix(1, T.smoothstep(0, 0.4, vPlan.y), plog))); glod.mulAssign(alfa)
    }).ElseIf(ar(SLAG.gloria), () => {
      ao.assign(0)
      glod.assign(c.xyz.mul(c.xyz).mul(T.exp(r2.mul(-5.5)).sub(0.004).max(0).mul(T.smoothstep(1, 0.6, r2))).mul(vKam).mul(c.w).mul(2))
    }).ElseIf(ar(SLAG.lampglas), () => {
      ra.assign(0.05); alfa.assign(0.10)
    }).Else(() => {
      // Tonad ruta: speglingen ligger ovanpå, resten dämpas. Rimfrost i kanterna på vintern
      const ndv = T.normalView.dot(T.positionViewDirection).abs().clamp(0, 1), kant = T.min(T.min(uv.x, uv.x.oneMinus()), T.min(uv.y, uv.y.oneMinus())), grov = T.mx_noise_float(p.mul(8))
      const frost = T.smoothstep(0.20, 0, kant.add(grov.mul(0.09))).mul(0.55).add(T.smoothstep(0.35, 0, uv.y).mul(0.12)).mul(uSno).mul(c.x).toVar()
      farg.assign(T.vec3(0.66, 0.70, 0.76).mul(frost)); ra.assign(T.mix(0.03, 0.8, T.smoothstep(0.05, 0.5, frost)))
      alfa.assign(T.max(c.w, frost).add(ndv.oneMinus().pow(5).mul(0.6)).min(0.97)); ao.assign(T.select(T.frontFacing, 1, 0.12))
    })
    return T.mat3(farg.mul(alfa), T.vec3(ra, ao, alfa), glod)
  })().toVar()
  m.colorNode = ut.element(0)
  m.roughnessNode = ut.element(1).x
  m.metalnessNode = T.float(0)
  m.aoNode = ut.element(1).y
  m.opacityNode = ut.element(1).z
  m.emissiveNode = ut.element(2)
  m.blending = CustomBlending
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  m.forceSinglePass = true
  return m
}
