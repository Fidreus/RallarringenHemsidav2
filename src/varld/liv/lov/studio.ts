/**
 * Löven på nr 7 med en låtsasblås, i husets ram: studio.html?modul=gata/mark,gata/husA,gata/vaxter,liv/lov&lage=dag&vid=X,Y,Z,målX,målY,målZ,fov
 * vid = kameran i husets ram (X åt höger sett från gatan, Z mot gatan, Y över tomten). stig=uppfart, gras, tak, hog eller av: var blåsen går, eller regi: den riktige mannens varv, utan honom själv. t=sekunder att spola fram innan bilden tas.
 * visa=1 lägger bladen på rad på ett plan i stället, för att se dem på nära håll: studio.html?modul=liv/lov&visa=1
 */
import { Group, Mesh, MeshBasicNodeMaterial, SphereGeometry, type Camera } from 'three/webgpu'
import { hojd } from '../../gata/hojd'
import type { Sammanhang, StudioScen } from '../../typer'
import { munstycke, type Blas } from '../blas'
import { Regi } from '../regi'
import { skapaLov } from './index'
import { ram, urRam, ytorna } from './ytor'

/** Stigarna: [X, Z] fram och tillbaka, meter i sekunden och hur brett han sveper. */
const STIGAR: Record<string, { p: [number, number][]; v: number; svep: number }> = {
  uppfart: { p: [[-5, 0.6], [-5, 5.2], [-3.9, 0.6], [-3.9, 5.2], [-2.8, 0.6], [-2.8, 5.2], [-1.7, 0.6], [-1.7, 5.2], [-0.8, 0.6], [-0.8, 5.2]], v: 1.2, svep: 0.6 },
  gras: { p: [[15, -11], [15.2, 2], [16, -11], [16.2, 2], [17, -11], [17.2, 2]], v: 1.4, svep: 0.7 },
  tak: { p: [[5, -4.6], [5, -0.6], [6.4, -4.6], [6.6, -2], [8, -4.6], [8, -0.4], [9.4, -4.6], [9.4, -0.4]], v: 1, svep: 0.6 },
  hog: { p: [[8, 2.6], [15.4, 3.2], [15.4, -4], [17.4, 1.6], [16.2, -4], [17, 1.8]], v: 1.4, svep: 0.7 }
}
export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), l = skapaLov(ctx), grupp = new Group(), y = ytorna(), stig = STIGAR[q.get('stig') ?? 'uppfart'], lok = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }, blas: Blas = { ...lok, styrka: 0 }, ute = Math.atan2(-ram.s, ram.c)
  grupp.add(l.grupp)
  const munnen = new Mesh(new SphereGeometry(0.05), new MeshBasicNodeMaterial({ color: 0xff3300 })); if (q.has('munstycke')) grupp.add(munnen)
  let tid = 0, spolat = false
  const regi = q.get('stig') === 'regi' ? new Regi('dag', ctx.kvalitet) : null, langt = { x: 0, y: 60, z: 0 }
  const han = (t: number) => {
    if (!stig) { blas.styrka = 0; return }
    const s = stig.p, langder = s.map((p, i) => (i ? Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0)), hela = langder.reduce((a, b) => a + b, 0)
    let u = (t * stig.v) % hela, i = 1
    while (u > langder[i]) u -= langder[i++]
    const a = s[i - 1], b = s[i], k = u / langder[i], X = a[0] + (b[0] - a[0]) * k, Z = a[1] + (b[1] - a[1]) * k
    // Baklänges tillbaka till nästa rad, som man gör
    const fram = b[1] > a[1] || Math.abs(b[0] - a[0]) > 2 ? 1 : -1, r = Math.atan2((b[0] - a[0]) * fram, (b[1] - a[1]) * fram), [x, z] = urRam(X, Z)
    y.golv(X, Z, 99, 0)
    const tak = q.get('stig') === 'tak', h = tak ? y.y : hojd(x, z), fx = tak ? -y.kx : 0, fz = tak ? -y.kz : 0, S0 = Math.sin(r), C0 = Math.cos(r)
    munstycke(Math.sin(t * 5.4) * stig.svep, fx * C0 - fz * S0, fx * S0 + fz * C0, lok)
    const v = r + ute, S = Math.sin(v), C = Math.cos(v)
    Object.assign(blas, { x: x + lok.x * C + lok.z * S, y: h + lok.y, z: z - lok.x * S + lok.z * C, dx: lok.dx * C + lok.dz * S, dy: lok.dy, dz: -lok.dx * S + lok.dz * C, styrka: fram > 0 ? 1 : 0.25 })
  }
  const vid = q.get('vid')?.split(',').map(Number), stall = (kam: Camera) => {
    if (!vid) return
    const [x, z] = urRam(vid[0], vid[2]), [mx, mz] = urRam(vid[3], vid[5]), g = -0.25
    kam.position.set(x, vid[1] + g, z); kam.lookAt(mx, vid[4] + g, mz)
    if (vid[6]) { (kam as { fov?: number }).fov = vid[6]; (kam as unknown as { updateProjectionMatrix(): void }).updateProjectionMatrix() }
    kam.updateMatrixWorld()
  }
  if (q.has('visa')) { // bladen på rad, ovansidan och undersidan
    const D = l.sim.data, S = l.sim.slag, U = l.sim.under
    for (let i = 0; i < l.sim.antal; i++) {
      const o = i * 8, rad = Math.floor(i / 14), v = Math.floor(i / 14) % 2 ? 1 : 0; if (rad > 7) { D[o + 3] = 0; continue }
      const [x, z] = urRam((i % 14) * 0.11, rad * 0.12); D[o] = x; D[o + 1] = 0.02; D[o + 2] = z; D[o + 4] = 0; D[o + 5] = v ? 0 : 0.2; D[o + 6] = v ? 1 : 0; D[o + 7] = v ? 0 : 0.98; U[i * 4] = 0.02; U[i * 4 + 1] = U[i * 4 + 2] = U[i * 4 + 3] = 0; S[i * 3] = ((i * 0.37) % 1)
    }
  }
  return {
    del: {
      grupp,
      uppdatera(dt, _t, kam) {
        stall(kam)
        if (q.has('visa')) { l.uppdatera(0, blas, kam.position); return }
        const steg = (d: number) => { tid += d; if (regi) { regi.stega(d, langt); Object.assign(blas, regi.blas) } else han(tid); l.uppdatera(d, blas, kam.position) }
        if (!spolat) { spolat = true; const slut = Number(q.get('t') ?? 6), d = regi ? 1 / 30 : 1 / 60; while (tid < slut) steg(d) }
        steg(dt); munnen.position.set(blas.x, blas.y, blas.z)
      },
      kasta: () => l.kasta()
    }, golv: q.has('visa'), kamera: [0, 0.5, 1, 0, 0, 0, 45]
  }
}
