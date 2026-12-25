/**
 * Gräsklipparen: liten, blågrön och svart, på batteri. Formen står i klippareform.ts och materialen i klippareyta.ts.
 * Här ställs den efter regin, så att varje punkt hamnar där paKlipparen() säger, och hjulen, bygeln och uppsamlaren får sina rörelser.
 */
import { Group, Mesh, PlaneGeometry, Quaternion, Vector3, type Object3D, type OrthographicCamera } from 'three/webgpu'
import { SOL } from '../../ljus'
import { uSno } from '../../miljo'
import { solriktning } from '../../plats'
import type { Kvalitet, Sammanhang } from '../../typer'
import { byggKlippare, SLAPPT, type Niva } from './klippareform'
import { klipparmaterial, markmaterial, nyaLagen } from './klippareyta'
import { KLIPPARE, type Klippning } from './matt'

export interface Klippare { grupp: Object3D; uppdatera(dt: number, k: Readonly<Klippning>, avstand: number): void; kasta(): void }

const NIVA: Record<Kvalitet, Niva> = { lag: 1, mellan: 2, hog: 3 }
/** Meter till kameran: där den enkla formen tar över, och där ingenting ritas. */
const GRANS: Record<Kvalitet, readonly [number, number]> = { lag: [12, 60], mellan: [20, 110], hog: [30, 150] }
/** Klipparen och barnet kommer fram när snön har smält till några millimeter: marken blir grön i samma stund. Tidigare står de i och ovanpå snön. */
export const SNOFRITT = 0.035
/** Så stor halv ruta har bara solens stora skuggkarta. Den ritas så sällan att klipparens skugga skulle ligga kvar där den en gång var. */
const STORRUTA = 40
const sol = solriktning(SOL.dag.azimut, SOL.dag.hojd)
const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt)), mjuk = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Gruppen ligger i världens rot. uppdatera ställer den efter k, snurrar hjulen och gömmer den när den inte syns. */
export function skapaKlippare(ctx: Sammanhang): Klippare {
  const kval = ctx.kvalitet, L = nyaLagen(), mat = klipparmaterial(kval, L), markmat = markmaterial(L), grupp = new Group(), tippad = new Group(), lag = kval === 'lag'
  grupp.name = 'liv gräsklippare'
  grupp.rotation.order = 'YXZ'
  const nat = (n: Niva) => {
    const g = byggKlippare(n), m = new Mesh(g, mat)
    m.name = 'liv gräsklippare'; m.receiveShadow = true; m.castShadow = !lag; m.visible = false
    m.userData.egenSkugga = !lag // världen bygger skuggans shader i förväg när klipparen är gömd i snön
    m.onBeforeShadow = (_r, _o, _k, ljus) => { if ((ljus as OrthographicCamera).right > STORRUTA) g.setDrawRange(0, 0) }
    m.onAfterShadow = () => { g.setDrawRange(0, Infinity) }
    tippad.add(m)
    return m
  }
  const nara = nat(NIVA[kval]), fjarran = nat(0), skugga = new Mesh(new PlaneGeometry(2.6, 3.4).rotateX(-Math.PI / 2).translate(0, 0.012, -0.2), markmat)
  skugga.name = 'liv gräsklippare skugga'; skugga.renderOrder = 3; skugga.visible = false
  grupp.add(tippad, skugga)
  const { hjul, skak, pase, sol: uSol, mark } = L, b = KLIPPARE.bakhjul, q = new Quaternion(), v = new Vector3(), framfart = [0, 0]
  let yaw = NaN, tid = 0, gatt = 0, nu = true, grans = 0

  return {
    grupp,
    uppdatera(dt, k, avstand) {
      const syns = k.syns && (uSno.value as number) < SNOFRITT && avstand < GRANS[kval][1] + grans, d = Math.min(dt, 0.1)
      grans = syns ? 1 : 0
      if (!k.syns) { gatt = 0; yaw = NaN }
      nu = nu ? avstand < GRANS[kval][0] + 1 : avstand < GRANS[kval][0]
      nara.visible = syns && nu; fjarran.visible = syns && !nu; skugga.visible = syns && avstand < 60
      // Hjulen rullar även när ingen ser det, så att takten stämmer när kameran kommer fram
      let gir = dt > 0 && yaw === yaw ? k.yaw - yaw : 0
      gir = Math.abs((gir = Math.atan2(Math.sin(gir), Math.cos(gir)))) > 6 * d + 0.01 ? 0 : gir
      yaw = k.yaw
      const H = hjul.value, varv = 200 * Math.PI * 2, uppe = mjuk(0.01, 0.05, k.tipp)
      for (const i of [0, 1]) {
        const s = i ? -1 : 1, vag = k.fart * dt - s * KLIPPARE.spar * gir, R = 0.1165, F = 0.095
        H.setComponent(i, (H.getComponent(i) + vag) % (varv * R))
        // Lyfta från marken snurrar framhjulen vidare en stund av sig själva
        if (dt > 0) framfart[i] = uppe > 0.5 ? framfart[i] * Math.exp(-1.1 * dt) : vag / dt
        H.setComponent(i + 2, (H.getComponent(i + 2) + framfart[i] * dt) % (varv * F))
      }
      tid = (tid + d) % 1000
      gatt += Math.abs(k.fart) * k.gar * d
      const S = skak.value
      S.w = mot(S.w, k.gar > 0 ? 0 : SLAPPT, k.gar > 0 ? 16 : 9, dt > 0 ? d : 1)
      if (!syns) return

      grupp.position.set(k.x, k.y, k.z); grupp.rotation.set(k.nick, k.yaw, k.rull)
      // Tippen går kring bakhjulens punkt på marken
      const c = Math.cos(k.tipp), t = Math.sin(k.tipp)
      tippad.position.set(0, -b * t, b - b * c); tippad.rotation.x = -k.tipp
      const g = k.gar * 0.0009
      S.x = Math.sin(tid * 211) * g; S.y = Math.sin(tid * 263 + 1) * g * 1.2; S.z = Math.sin(tid * 173 + 2) * g * 0.7
      // Uppsamlaren fylls: tyget buktar allt mer, och fladdrar i luften från kniven
      const full = 1 - Math.exp(-gatt / 45), f = k.gar * (1 - full * 0.6)
      pase.value.set(0.002 + 0.02 * full + f * (0.004 + 0.0022 * Math.sin(tid * 47) + 0.0014 * Math.sin(tid * 71 + 1)), k.gar * 0.0016 * Math.sin(tid * 59), k.gar * 0.0016 * Math.sin(tid * 83 + 2) - 0.004 * full)
      // Solen sedd från klipparen, för skuggkartan och för skuggan på marken
      q.copy(grupp.quaternion).invert(); v.copy(sol).applyQuaternion(q)
      mark.value.set(-v.x / Math.max(0.3, v.y), -v.z / Math.max(0.3, v.y), lag ? 1 : mjuk(30, 44, avstand), 1 - 0.55 * mjuk(0, 0.35, k.tipp))
      uSol.value.copy(v.applyAxisAngle(X, k.tipp))
    },
    kasta() { grupp.removeFromParent(); for (const m of [nara, fjarran, skugga]) m.geometry.dispose(); mat.dispose(); markmat.dispose() }
  }
}
const X = new Vector3(1, 0, 0)
