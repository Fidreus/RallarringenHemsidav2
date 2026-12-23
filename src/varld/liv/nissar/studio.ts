/**
 * Nissarna och tomten i studion.  studio.html?modul=liv/nissar&…
 * visa=hallningar (standard): alla hållningar i en rad, x = -4,2 till 4,2. visa=steg, ga eller smyg: åtta faser av samma steg. visa=sorter: alla sorter stående. visa=spring: springer förbi på riktigt
 * visa=tomte&bana=0&s=120,200: ekipaget så många meter in på banan, ett tal per bild. Då räknas kam från släden: åt vänster, upp, framåt.
 */
import { Group, Quaternion, Vector3, type Camera } from 'three/webgpu'
import type { Sammanhang, StudioScen } from '../../typer'
import type { Hallning, Rorelse } from '../typer'
import { skapaNissar } from './nissar'
import { skapaTomte } from './tomte'

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), visa = q.get('visa') ?? 'hallningar', grupp = new Group()
  if (visa === 'tomte') {
    const t = skapaTomte(ctx), S = (q.get('s') ?? '200').split(',').map(Number), B = (q.get('bana') ?? '0').split(',').map(Number), plats = new Vector3(), kvat = new Quaternion(), vrid = new Quaternion(), upp = new Vector3(0, 1, 0)
    let n = -1, ny = true, tid = 0
    grupp.add(t.grupp)
    const folj = (k: Camera) => { vrid.setFromAxisAngle(upp, t.plats.yaw); k.position.copy(plats).applyQuaternion(vrid).add(new Vector3(t.plats.x, t.plats.y - 1.2, t.plats.z)); k.quaternion.copy(vrid).multiply(kvat); k.updateMatrixWorld() }
    return {
      del: {
        grupp, sattLage() { n++; ny = true }, kasta: t.kasta,
        uppdatera(dt, _t, k) {
          if (ny) { ny = false; plats.copy(k.position); kvat.copy(k.quaternion); t.till(B[Math.max(0, n) % B.length], S[Math.max(0, n) % S.length], { x: 0, y: 0, z: 0 }) }
          tid += dt; t.uppdatera(Math.min(dt, 0.02), tid, k.position); folj(k)
        }
      }, kamera: [9, 1.5, 3, 0, 1.2, 1.5, 40], golv: false
    }
  }
  const n = 8, f = skapaNissar(ctx, n), H: Hallning[] = ['sta', 'ga', 'spring', 'smyg', 'spana', 'anteckna', 'vinka', 'sitt']
  grupp.add(f.grupp)
  const steg = visa === 'steg' || visa === 'ga' || visa === 'smyg', fart = { steg: 2.6, ga: 0.6, smyg: 0.35 }[visa] ?? 0, r: Rorelse = { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] }
  let t = 0
  const ett = (dt: number) => {
    t += dt
    for (let i = 0; i < n; i++) {
      const h = steg ? (visa === 'steg' ? 'spring' : (visa as Hallning)) : visa === 'sorter' ? 'sta' : visa === 'spring' ? 'spring' : H[i]
      r.hallning = h; r.svang = 0
      r.fart = steg ? fart : visa === 'spring' ? 2.7 : h === 'spring' ? 2.6 : h === 'ga' ? 0.6 : h === 'smyg' ? 0.3 : 0
      const vrid = steg ? Math.PI / 2 : visa === 'spring' ? Math.PI / 2 : Number(q.get('vrid') ?? 0), x = visa === 'spring' ? ((i * 1.1 + t * 2.7 + 4.4) % 8.8) - 4.4 : (i - 3.5) * 1.2
      f.satt(i, x, h === 'sitt' ? 0.25 : 0, visa === 'spring' ? (i % 3) * 0.5 - 0.5 : 0, vrid, r, true)
    }
    f.uppdatera(dt, t)
  }
  // Åtta exemplar av samma steg i olika faser, annars några sekunder av rörelsen innan bilden tas
  if (steg) for (let i = 0; i < n; i++) f.fas(i, i / n); else for (let k = 0; k < 150; k++) ett(1 / 60)
  return { del: { grupp, uppdatera(dt) { ett(steg ? 0.0001 : Math.min(dt, 0.03)) }, kasta: f.kasta }, kamera: [0, 1.1, 4.6, 0, 0.4, 0, 42] }
}
