/**
 * "Du" med en pil, ovanför den man spelar medan det räknas ner och en liten stund till: då ser man vem man är bland de åtta.
 *
 *   const skylt = skapaSkylt(ctx, v.kamera)
 *   skylt.pa = false                           bakom menyn, där ingen spelar
 *   skylt.uppdatera(m, handelser, dt, alfa)    varje bild, efter kameran
 *
 * Lika stor i bilden hur långt bort man än står, och den syns också genom det som är i vägen.
 */
import { CanvasTexture, Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type PerspectiveCamera } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { lin, mjuk } from '../../../varld/liv/manniska/form'
import { uNatt } from '../../../varld/miljo'
import type { Sammanhang } from '../../../varld/typer'
import { MATT, NEDRAKNING, STEG, type Bilddel } from '../typer'
import { yta } from './yta'

const T = TSL as any // eslint-disable-line -- som i kast.ts

/** Skyltens bredd och höjd i punkter, och hur stor del av bildens höjd den tar. */
const B = 176, H = 148, STOR = 0.072
/** Sekunder in i matchen när den börjar tona bort, och när den är borta. */
const BORTA = [1.2, 1.8] as const

function rita() {
  const duk = document.createElement('canvas'), c = duk.getContext('2d')!
  duk.width = B; duk.height = H
  c.fillStyle = '#fdfeff'; c.strokeStyle = '#131f31'; c.lineWidth = 7; c.lineJoin = 'round'
  // En ruta med pilen nertill, i ett enda drag
  const v = 8, h = B - 8, u = 8, n = 108, r = 26, m = B / 2
  c.beginPath(); c.moveTo(v + r, u); c.arcTo(h, u, h, n, r); c.arcTo(h, n, v, n, r); c.lineTo(m + 24, n); c.lineTo(m, H - 8); c.lineTo(m - 24, n); c.arcTo(v, n, v, u, r); c.arcTo(v, u, h, u, r); c.closePath(); c.fill(); c.stroke()
  c.fillStyle = '#131f31'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = "700 78px 'Familjen Grotesk Variable', system-ui, sans-serif"
  c.fillText('Du', m, 85)
  const t = new CanvasTexture(duk)
  t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  return t
}

export function skapaSkylt(ctx: Sammanhang, kamera: PerspectiveCamera): Bilddel & { grupp: Group; pa: boolean } {
  const bild = rita(), styrka = T.uniform(0), m = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false }), ruta = T.texture(bild)
  m.colorNode = ruta.rgb.mul(T.mix(1.5, 1.15, uNatt)); m.opacityNode = ruta.a.mul(styrka)
  // Tidsfiltret på hög ljusar annars upp tunna mörka streck mot det vita, och bokstäverna blir ihåliga
  if (ctx.kvalitet === 'hog') m.mrtNode = T.mrt({ velocity: T.vec4(9, 9, 0, T.step(0.1, ruta.a.mul(styrka))) })
  const skylt = new Mesh(new PlaneGeometry(B / H, 1).translate(0, 0.5, 0), m), grupp = new Group(), lugn = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null, p = new Vector3()
  skylt.name = 'skylten över spelaren'; skylt.renderOrder = 60; skylt.frustumCulled = false; skylt.visible = false
  grupp.name = 'skylt'; grupp.add(skylt)
  let pa = true
  return {
    grupp,
    get pa() { return pa }, set pa(v) { pa = v },
    uppdatera(match, _, _dt, alfa) {
      const s = match.spelare[0], t = match.tid, syns = pa && match.fas !== 'slut' ? mjuk(-NEDRAKNING, 0.25 - NEDRAKNING, t) * mjuk(BORTA[1], BORTA[0], t) : 0
      skylt.visible = syns > 0.01
      if (!skylt.visible) return
      const bak = (1 - alfa) * STEG, x = s.x - s.vx * bak, z = s.z - s.vz * bak, gung = lugn?.matches ? 0 : 0.03 * (1 + Math.sin(t * 4.2))
      p.set(x, yta(x, z, ctx.lage) + lin(MATT.hojd, MATT.hukad, s.huk) + 0.1 + gung, z)
      skylt.position.copy(p); skylt.quaternion.copy(kamera.quaternion)
      skylt.scale.setScalar(p.applyMatrix4(kamera.matrixWorldInverse).z * -2 * Math.tan((kamera.fov * Math.PI) / 360) * STOR)
      styrka.value = syns
    },
    kasta() { grupp.removeFromParent(); skylt.geometry.dispose(); m.dispose(); bild.dispose() }
  }
}
