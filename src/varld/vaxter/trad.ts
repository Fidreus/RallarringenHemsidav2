/** Träden på tomterna 64, 66 och 68: grenverk och kvistar ur trad.bin. Alla andra träd växer i gata/vaxter. Världskoordinater. */
import { BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, MeshStandardNodeMaterial, Object3D, Quaternion, Vector3 } from 'three/webgpu'
import { attribute, color, float, mix as mix0, mx_noise_float, normalWorldGeometry, positionWorld, smoothstep, step, uv, vec3 } from 'three/tsl'
import { nivaVarld } from '../mark/hojd'
import { SNOFARG, uSno } from '../miljo'
import { slump } from '../slump'
import { HALL, Pahall } from '../fjarran'
import type { Kvalitet } from '../typer'
import { bladMaterial, Kortsats, PLAN, uVinter, type N, type V3 } from './kort'
import META from './trad.json'

const mix = mix0 as (...a: N[]) => N
/** s = storlek, v = vridning. */
const TRAD: { x: number; z: number; s: number; v: number }[] = [
  { x: -87.5, z: 22.9, s: 0.46, v: 2.0 }, { x: -92.6, z: 25.6, s: 0.36, v: 4.4 }, { x: -97.6, z: 2.2, s: 0.6, v: 0.7 }, { x: -79.9, z: 47.2, s: 0.47, v: 5.1 }, { x: -66.5, z: 50.5, s: 0.46, v: 3.1 }
]

function vedmaterial() {
  const m = new MeshStandardNodeMaterial(), r: N = attribute('grov', 'float'), p = positionWorld as N, u = uv() as N
  const gren = vec3(0.075, 0.052, 0.042).mul(mx_noise_float(p.mul(vec3(30, 12, 30)) as N).mul(0.3).add(1)), stam = vec3(0.16, 0.135, 0.115).mul(mx_noise_float(vec3(u.x.mul(22), u.y.mul(5), 1) as N).mul(0.5).add(1))
  // Snö på grenarnas ovansida, och lite indriven på stammens ena sida
  const ny = (normalWorldGeometry as N), fl = mx_noise_float(p.mul(3.1) as N), s = smoothstep(0.2, 0.55, ny.y.add(fl.mul(0.25)).add(ny.x.mul(-0.32).sub(0.12).max(0).mul(step(0.03, r)))).mul(uSno as N)
  m.colorNode = mix(mix(gren, stam, smoothstep(0.01, 0.05, r)), color(SNOFARG), s)
  m.roughnessNode = mix(float(0.85), float(0.9), s)
  return m
}

/** Ett nytt försök om nätet hackar till. En felsida räknas inte som svar. */
async function hamta(url: string, forsok = 2): Promise<ArrayBuffer> {
  try {
    const svar = await fetch(url, { cache: 'no-cache' }) // filen och måtten i trad.json hör ihop: fråga alltid efter den nya
    if (!svar.ok) throw new Error(`${svar.status} ${url}`)
    return await svar.arrayBuffer()
  } catch (e) {
    if (forsok <= 1) throw e
    await new Promise((r) => setTimeout(r, 600))
    return hamta(url, forsok - 1)
  }
}

export async function skapaTrad(kvalitet: Kvalitet) {
  const grupp = new Group(), buf = await hamta(`${import.meta.env.BASE_URL}tillgangar/vaxter/trad.bin`), lag = kvalitet === 'lag', m = META.rund, [stam, grenar, kvistar] = m.index
  const o = new Object3D(), q = new Quaternion(), q0 = new Quaternion(), p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), r = slump(3030)
  const matriser = TRAD.map((t) => { o.position.set(t.x, nivaVarld(t.x, t.z), t.z); o.rotation.set(0, t.v, 0); o.scale.setScalar(t.s); o.updateMatrix(); return o.matrix.clone() })
  const g = new BufferGeometry(), pos = new Int16Array(buf, m.p, m.horn * 4), P = new Float32Array(m.horn * 3), R = new Float32Array(m.horn)
  for (let i = 0; i < m.horn; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = (pos[i * 4 + k] / 32767) * m.skala; R[i] = pos[i * 4 + 3] / 32767 }
  g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('grov', new BufferAttribute(R, 1))
  g.setAttribute('normal', new BufferAttribute(new Int8Array(buf, m.n, m.horn * 4), 4, true)); g.setAttribute('uv', new BufferAttribute(new Float32Array(buf, m.uv, m.horn * 2), 2))
  const grovt = stam + grenar
  g.setIndex(new BufferAttribute(new Uint16Array(buf, m.i, lag ? grovt : grovt + kvistar), 1))
  const im = new InstancedMesh(g, vedmaterial(), TRAD.length)
  matriser.forEach((M, i) => im.setMatrixAt(i, M))
  im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); grupp.add(im)
  // De finaste kvistarna syns inte i skuggan, och inte på håll. Från Stora varvet (fjarran.ts) är också grenarna tunnare än en bildpunkt: på sommaren räcker stammen
  const pahall = new Pahall(TRAD.reduce((s, t) => s + t.x, 0) / TRAD.length, TRAD.reduce((s, t) => s + t.z, 0) / TRAD.length, HALL)
  let nu = Infinity
  im.userData.glesa = (oga: Vector3) => { nu = pahall.ny({ position: oga }) && uVinter.value < 0.5 ? stam : TRAD.some((t) => p.set(t.x, Math.min(oga.y, m.skala * t.s), t.z).distanceTo(oga) < 20) ? Infinity : grovt; g.setDrawRange(0, nu) }
  // Under lövverket räcker stam och huvudgrenar, kala träd behöver även mellangrenarna
  im.onBeforeShadow = () => g.setDrawRange(0, lag || uVinter.value < 0.5 ? stam : grovt)
  im.onAfterShadow = () => g.setDrawRange(0, nu)

  const kort = new Kortsats(PLAN, bladMaterial({ ro: 0.8, genom: 0.6, sno: [0.1, 0.62], vinterton: [0.95, 0.95, 0.95], nara: 18, finblad: 1, kvalitet }))
  const kp = new Int16Array(buf, m.kp, m.kort * 4), kq = new Int16Array(buf, m.kq, m.kort * 4), kn = new Int8Array(buf, m.kn, m.kort * 4)
  for (const [n, M] of matriser.entries()) {
    q0.setFromRotationMatrix(new Matrix4().extractRotation(M))
    for (let i = 0; i < m.kort * (lag ? 0.42 : 1); i++) {
      p.set(kp[i * 4], kp[i * 4 + 1], kp[i * 4 + 2]).multiplyScalar(m.skala / 32767).applyMatrix4(M)
      q.set(kq[i * 4], kq[i * 4 + 1], kq[i * 4 + 2], kq[i * 4 + 3]).normalize().premultiply(q0)
      a.set(0, 1, 0).applyQuaternion(q); b.set(0, 0, 1).applyQuaternion(q); c.set(kn[i * 4], kn[i * 4 + 1], kn[i * 4 + 2]).applyQuaternion(q0)
      const s = (kp[i * 4 + 3] / 32767) * (lag ? 8.41 : 5.8) * TRAD[n].s, u = r(), l = 0.75 + r() * 0.5, gul = r() ** 5
      kort.lagg({ p: p.toArray() as V3, y: a.toArray() as V3, z: b.toArray() as V3, s, n: c.toArray() as V3, ao: kn[i * 4 + 3] / 127, cell: u < 0.5 ? 'buske1' : 'buske2', vinter: r() < 0.38 ? null : u < 0.5 ? 'vupp1' : 'vupp2', vinterS: s * 1.3, farg: [(0.95 + gul * 0.9) * l, (0.98 + gul * 0.35) * l, 0.85 * l], vind: 0.5 })
    }
  }
  grupp.add(kort.bygg(true, 40))
  return grupp
}
