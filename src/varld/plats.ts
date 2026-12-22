import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three/webgpu'

/**
 * Husramen för nr 66. Origo: sydöstra hörnet av huvudkroppens framvägg, i marknivå.
 * X = längs fasaden mot norr (åt höger sett från gatan), Y = upp, Z = ut mot gatan.
 * Världen: x = öst, z = söder, origo enligt data/karta.json.
 */
export const HUS66 = { x: -53.092, z: 29.774, rotY: 1.647 }

export function placera66<T extends Object3D>(o: T): T {
  o.position.set(HUS66.x, 0, HUS66.z)
  o.rotation.set(0, HUS66.rotY, 0)
  return o
}

const M = new Matrix4().compose(new Vector3(HUS66.x, 0, HUS66.z), new Quaternion().setFromEuler(new Euler(0, HUS66.rotY, 0)), new Vector3(1, 1, 1))
const INV = M.clone().invert()
export const tillVarld = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(M)
export const tillHus66 = (v: Vector3) => v.clone().applyMatrix4(INV)

/** Riktning mot solen i världen. azimut i grader medurs från norr, hojd i grader. */
export function solriktning(azimut: number, hojd: number) {
  const a = (azimut * Math.PI) / 180, h = (hojd * Math.PI) / 180
  return new Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h))
}
