/** Kattluckan i dörren på 12, där Sigge springer in på nyår när det smäller. Syns bara då. */
import { BoxGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardNodeMaterial, type BufferGeometry } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ur12, UTE12 } from '../vagar'
import { DORR12 } from './fonster'

const B = 0.27, H = 0.31, RAM = 0.028
const lada = (b: number, h: number, d: number, x: number, y: number, z: number, farg: number) => {
  const g: BufferGeometry = new BoxGeometry(b, h, d).translate(x, y, z), c = new Color(farg), n = g.attributes.position.count
  return g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
}

export function skapaLucka() {
  const grupp = new Group(), m = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.55 }), vit = 0xd9d8d2, s = (B + RAM) / 2
  // Ramen och det mörka hålet. Hålet ligger på dörrbladet, så katten försvinner in i det
  const ram = mergeGeometries([lada(B, H, 0.002, 0, H / 2, 0.002, 0x050506), lada(RAM, H + RAM * 2, 0.022, -s, H / 2, 0.011, vit), lada(RAM, H + RAM * 2, 0.022, s, H / 2, 0.011, vit), lada(B, RAM, 0.022, 0, -RAM / 2, 0.011, vit), lada(B, RAM, 0.022, 0, H + RAM / 2, 0.011, vit)])!
  const a = new Mesh(ram, m), b = new Mesh(mergeGeometries([lada(B - 0.012, H - 0.012, 0.006, 0, -H / 2, 0, 0x5d6468), lada(B - 0.012, 0.016, 0.01, 0, -H + 0.016, 0, 0x2a2d30)])!, m)
  b.position.set(0, H, 0.014)
  grupp.add(a, b)
  const [x, z] = ur12(DORR12.X, DORR12.blad)
  grupp.position.set(x, DORR12.golv + 0.05, z); grupp.rotation.y = UTE12
  grupp.name = 'kattluckan'
  a.receiveShadow = b.receiveShadow = true
  let fart = 0, v = 0
  return {
    grupp,
    /** `inne` = hur långt in genom luckan Sigge har kommit, från 0 när nosen når den till 1 när svansen är inne. null = han är inte där. Sedan pendlar den ut. */
    stega(dt: number, inne: number | null) {
      if (inne !== null && inne > 0 && inne < 1) { v += (-1.25 * Math.min(1, inne * 3) - v) * Math.min(1, dt * 18); fart = 0 } else { fart += (-v * 90 - fart * 3.4) * Math.min(dt, 0.03); v += fart * Math.min(dt, 0.03) }
      b.rotation.x = -v
    },
    kasta() { ram.dispose(); b.geometry.dispose(); m.dispose(); grupp.removeFromParent() }
  }
}
export type Lucka = ReturnType<typeof skapaLucka>
