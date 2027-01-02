/** Lagens flaggor. Hemma sitter de högt på sin stång, tappade står de på sned i snön med en ring som pulserar runt sig. Bärs de ritas de av folk.ts. */
import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, RingGeometry, type BufferGeometry, type Material } from 'three/webgpu'
import { T, type Nod } from '../../../varld/mark/brus'
import { uNatt, uTid, uVind } from '../../../varld/miljo'
import type { Sammanhang } from '../../../varld/typer'
import type { Bilddel, Falt, Handelse, Match } from '../typer'
import { LAGFARG } from './bord'
import { medFaltsken } from './faltljus'
import { yta } from './yta'

const B = 1.15, H = 0.74 //        duken
const FOT = 1.55, SKAFT = 1.62 //  den fasta stången i marken, och flaggans eget skaft som står i den

/** Duken: x från stången och ut, y uppåt. Vågorna växer utåt och går med vinden. */
function dukmaterial(sken: ((p: Nod, n: Nod) => Nod) | null) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.7, side: DoubleSide }), g = T.positionGeometry, f = T.attribute('color', 'vec3'), t = uTid as unknown as Nod
  const u = g.x.div(B), a = u.mul(3).min(1).mul((uVind as unknown as Nod).mul(0.16).add(0.045)), k1 = u.mul(7.5).sub(t.mul(5.2)).sub(g.y.mul(1.6)), k2 = u.mul(15).sub(t.mul(8.7)).add(g.y.mul(3)), z = a.mul(k1.sin().add(k2.sin().mul(0.28)))
  m.positionNode = T.vec3(g.x.mul(0.94), g.y.sub(u.mul(u).mul(0.13)).add(u.mul(k1.mul(0.5).cos()).mul(0.02)), z)
  const dx = a.mul(k1.cos().mul(7.5).add(k2.cos().mul(4.2))).div(B), dy = a.mul(k1.cos().mul(-1.6).add(k2.cos().mul(0.84)))
  m.normalNode = T.normalize(T.varying(T.transformNormalToView(T.normalize(T.vec3(dx.negate(), dy.negate(), 1))))).mul(T.faceDirection)
  // En vit boll mitt på, och en vit kant ytterst
  const p = T.varying(g.xy), d = p.sub(T.vec2(B * 0.5, 0)).length(), vit = T.smoothstep(0.205, 0.196, d).max(T.smoothstep(B - 0.06, B - 0.055, p.x)), farg = T.mix(f, T.vec3(0.86, 0.85, 0.81), vit)
  m.colorNode = farg
  // Ljuset går genom tyget. I mörkret lyser den lite mer än den borde: den ska gå att hitta från andra sidan fältet
  m.emissiveNode = farg.mul(T.mix(0.07, 0.085, uNatt))
  return medFaltsken(m, sken, 1.4)
}

export function skapaFlaggor(falt: Falt, ctx: Sammanhang, sken: ((p: Nod, n: Nod) => Nod) | null, mTra: Material): Bilddel & { grupp: Group } {
  const grupp = new Group(), stad: (BufferGeometry | Material)[] = [], n = { lag: 0, mellan: 1, hog: 2 }[ctx.kvalitet], pa = (x: number, z: number) => yta(x, z, falt.arstid), mDuk = dukmaterial(sken), f = new Color()
  stad.push(mDuk)
  const farga = (g: BufferGeometry, farg: number, grov: number) => { const k = g.getAttribute('position').count, c = new Float32Array(k * 3), y = new Float32Array(k * 3); f.set(farg); for (let i = 0; i < k; i++) { f.toArray(c, i * 3); y[i * 3] = grov } g.setAttribute('color', new BufferAttribute(c, 3)); g.setAttribute('yta', new BufferAttribute(y, 3)); stad.push(g); return g }
  const gFot = farga(new CylinderGeometry(0.034, 0.04, FOT + 0.15, 12).translate(0, (FOT - 0.15) / 2, 0), 0x6b4a2e, 0.8), gSkaft = farga(new CylinderGeometry(0.018, 0.021, SKAFT, 8).translate(0, SKAFT / 2, 0), 0xa67c4e, 0.7), gKnopp = farga(new CylinderGeometry(0.046, 0.046, 0.06, 14).translate(0, FOT - 0.03, 0), 0xc9ccd0, 0.35)
  const gRing = new RingGeometry(0.55, 0.72, 40).rotateX(-Math.PI / 2); stad.push(gRing)
  const delar = falt.baser.map((b) => {
    const [x, z] = b.flagga, y = pa(x, z), flagga = new Group(), fot = new Mesh(gFot, mTra), knopp = new Mesh(gKnopp, mTra), g = new PlaneGeometry(B, H, [12, 22, 32][n], [4, 6, 9][n]).translate(B / 2, 0, 0) as BufferGeometry
    fot.position.set(x, y, z); knopp.position.copy(fot.position); fot.castShadow = true
    farga(g, LAGFARG[b.lag], 0.7)
    const duk = new Mesh(g, mDuk), skaft = new Mesh(gSkaft, mTra)
    duk.position.y = SKAFT - H / 2 - 0.03; duk.castShadow = skaft.castShadow = duk.receiveShadow = true; duk.name = 'flagga'
    flagga.add(duk, skaft); flagga.traverse((o) => { o.frustumCulled = false })
    const mRing = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -16 }), c = new Color(LAGFARG[b.lag])
    mRing.colorNode = T.vec3(c.r, c.g, c.b).mul(1.3).add(0.06).mul((uTid as unknown as Nod).mul(4.5).sin().mul(0.35).add(0.65))
    const ring = new Mesh(gRing, mRing); ring.renderOrder = 5; ring.visible = false; stad.push(mRing)
    grupp.add(fot, knopp, flagga, ring)
    return { flagga, duk, ring, x, y, z, hemma: true, sedan: 9, lag: b.lag }
  })
  /** Vinden blåser åt samma håll överallt. */
  const VIND = -0.5
  return {
    grupp,
    uppdatera(m: Match, _h: readonly Handelse[], dt: number) {
      for (const d of delar) {
        const s = m.flaggor[d.lag]
        d.sedan += dt
        if (s.hemma !== d.hemma) { d.hemma = s.hemma; d.sedan = 0 }
        d.flagga.visible = s.bars === null; d.ring.visible = !s.hemma && s.bars === null
        if (s.bars !== null) continue
        if (s.hemma) {
          // Tillbaka på stången: den sjunker ner i fästet
          const t = Math.min(1, d.sedan / 0.45)
          d.flagga.position.set(d.x, d.y + FOT - 0.12 + (1 - t) ** 2 * 0.5, d.z); d.flagga.rotation.set(0, VIND, 0)
        } else {
          const y = pa(s.x, s.z)
          d.flagga.position.set(s.x, y - 0.12, s.z); d.flagga.rotation.set(0, VIND, 0.42, 'YXZ')
          d.ring.position.set(s.x, y + 0.05, s.z); d.ring.scale.setScalar(1 + 0.12 * Math.sin(m.tid * 4.5))
        }
      }
    },
    kasta() { grupp.removeFromParent(); for (const s of stad) s.dispose() }
  }
}
