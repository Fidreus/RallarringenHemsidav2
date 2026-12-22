// Provbänk för ljuset: klot i kända material, färgkarta, stolpar på olika avstånd, tunna trådar och lampor.
import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, SphereGeometry, Vector3, type Camera } from 'three/webgpu'
import { uniform } from 'three/tsl'
import { medSno, uNatt } from '../miljo'
import { placera66 } from '../plats'
import { slump } from '../slump'
import type { StudioScen } from '../typer'

export default (): StudioScen => {
  const g = placera66(new Group()), r = slump(4)
  const lagg = (geo: ConstructorParameters<typeof Mesh>[0], m: MeshStandardNodeMaterial, x: number, y: number, z: number) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o }
  const mat = (color: number | Color, roughness = 0.9, metalness = 0) => new MeshStandardNodeMaterial({ color, roughness, metalness })
  const gra = (a: number) => new Color(a, a, a), klot = new SphereGeometry(0.35, 48, 32)
  const lack = new MeshPhysicalNodeMaterial({ color: 0x0b1a33, roughness: 0.5, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 })
  ;[mat(gra(0.8)), mat(gra(0.18)), mat(gra(0.03)), mat(gra(0.95), 0.03, 1), mat(gra(0.9), 0.35, 1), lack].forEach((m, i) => lagg(klot, m, 2 + i * 0.95, 0.35, 10.5))
  ;[0xb5ac9b, 0xf4f3ef, 0x9b3f2c, 0x7d1f1a, 0x3c4a2a, 0x3b4650, 0x77786f, 0xe0a63a].forEach((c, i) => lagg(new BoxGeometry(0.6, 0.6, 0.05), mat(c), 2 + i * 0.65, 1.3, 9.7))
  // Vit vägg och tak med utsprång, för halvskuggor.
  lagg(new BoxGeometry(5, 3, 0.2), mat(0xf4f3ef), -4, 1.5, 9)
  lagg(new BoxGeometry(5.6, 0.1, 1.4), medSno(mat(0x9b3f2c)), -4, 3.05, 9.5)
  for (let i = 0; i < 30; i++) lagg(new BoxGeometry(0.1, 1, 0.03), mat(0xf4f3ef), 8 + i * 0.16, 0.5, 9.5)
  for (let i = 0; i < 9; i++) lagg(new CylinderGeometry(0.06, 0.08, 6, 12), mat(0x8a8f92), -40 + i * 12, 3, 14)
  // "Träd": stam och många små skivor.
  const blad = new InstancedMesh(new IcosahedronGeometry(0.14, 0).scale(1, 0.25, 1), mat(0x4c6a2c), 1500), m = new Matrix4(), v = new Vector3()
  for (let i = 0; i < blad.count; i++) { v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(1.6 + r() * 0.7); m.makeRotationFromEuler({ isEuler: true, x: r() * 6, y: r() * 6, z: r() * 6, order: 'XYZ', _x: 0 } as never).setPosition(11.5 + v.x, 6 + v.y * 1.3, 12 + v.z); blad.setMatrixAt(i, m) }
  blad.castShadow = blad.receiveShadow = true
  g.add(blad)
  lagg(new CylinderGeometry(0.1, 0.16, 4.5, 10), mat(0x6b5a48), 11.5, 2.25, 12)
  lagg(new ConeGeometry(1.4, 4, 24), medSno(mat(0x24381f)), 15, 2.2, 8)
  // Ljusslinga och lampglas.
  const uStark = uniform(1), slinga = mat(0x111111), varm = new Color(1, 0.62, 0.28)
  slinga.emissiveNode = uniform(varm).mul(15).mul(uNatt).mul(uStark) as never
  for (let i = 0; i < 40; i++) lagg(new SphereGeometry(0.018, 8, 6), slinga, -6.7 + i * 0.14, 3.0 - 0.05 * Math.abs(Math.sin(i * 0.5)), 10.22)
  const glas = mat(0xffffff, 0.3)
  glas.emissiveNode = uniform(new Color(1, 0.7, 0.4)).mul(9).mul(uNatt) as never
  lagg(new SphereGeometry(0.09, 16, 12), glas, -2.4, 1.9, 9.2)
  const ruta = mat(0x222222, 0.2)
  ruta.emissiveNode = uniform(new Color(1, 0.62, 0.32)).mul(1.5).mul(uNatt) as never
  lagg(new BoxGeometry(1.4, 1.2, 0.02), ruta, -4.6, 1.6, 9.12)
  // ror=1: kameran går framåt och panorerar, för att se hur bilden klarar rörelse.
  const ror = new URLSearchParams(location.search).get('ror')
  const uppdatera = (_d: number, _t: number, k: Camera) => { if (ror) { k.translateX(0.02 * +ror); k.translateZ(-0.03 * +ror); k.rotateY(0.002 * +ror) } }
  return { del: { grupp: g, uppdatera, kasta() {} }, kamera: [4.5, 1.7, 17, 3, 1.6, 9, 55] }
}
