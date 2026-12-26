/**
 * Fåglarna i studion. studio.html?modul=liv/vilt/faglar&ram=66&kam=… visar dem uppställda på rad längs x i husramen, med nosen mot +x.
 * fagel=koltrast,skata …   vilka (standard alla)          gor=sta,vaksam,sned,pick,hopp,flyg,glid,landa   en per plats, eller samma för alla
 * vrid=grader (en per plats), avst=meter mellan dem, slag=0..1 var i vingslaget, lyft=meter över marken, mask=0..1
 * prov=1   mäter sittplatserna i platser.ts mot näten i de andra modulerna och skriver ut skillnaden: modul=hus,grannar,gata/husA,gata/husB,gata/prylar,liv/vilt/faglar
 * lev=1   flocken lever i världen (kam i världens mått, eller med ram=66). t=sekunder att spola fram först. folj=art,skata …[:gor, mark, uppe, nock, plank eller lykta] ställer kameran vid den första av arten när den gör så, och kam räknas då från den: åt vänster, upp, framåt. vid=x,z är var de håller till innan, las=1 låter kameran stå kvar när den hittat fågeln.
 *         modul=gata/mark,gata/husA,gata/vaxter,liv/vilt/faglar visar omgivningen. ut=1 skriver var alla är.
 */
import { Group, Vector3, type Mesh, type MeshStandardNodeMaterial, type Object3D } from 'three/webgpu'
import { HUS66, tillVarld } from '../../../plats'
import type { Sammanhang, StudioScen } from '../../../typer'
import { ARTERNA, MATT, type Art } from './arter'
import { Platser } from './platser'
import { nyPose, type Pose } from './pose'
import { lasSnodjup, snodjup } from '../../../../spel/gokart/bild/snodjup'
import { hojd } from '../../../gata/hojd'
import { skapaFaglar } from './index'
import { skapaRitning } from './rita'

/** Några typiska hållningar att titta på. */
function stall(art: Art, gor: string, slag: number): Pose {
  const m = MATT[art], p = nyPose(), l = m.ben
  p.lut = m.lut[0]; p.stj = m.lut[0] * 0.6; p.vz = l.ta * 0.12; p.hz = -l.ta * 0.12
  if (gor === 'vaksam') { p.lut = m.lut[1]; p.hals = 1; p.hojd = 1.06; p.hp = 0.1; p.stj = -0.1 }
  if (gor === 'sned') { p.hr = 0.55; p.hy = 0.35; p.hp = -0.25; p.lut *= 0.8 }
  if (gor === 'pick') { p.lut = -0.62; p.hp = -1.25; p.hojd = 0.86; p.hals = 0.8; p.stj = 0.35 }
  if (gor === 'hopp') { p.lut = m.lut[0] * 0.7; p.y = l.tars * 0.5; p.vz = p.hz = -l.ta * 0.5; p.ben = 0.75 }
  if (gor === 'flyg' || gor === 'glid' || gor === 'landa') {
    const a = slag * Math.PI * 2, s = Math.cos(a), glid = gor === 'glid'
    p.ben = gor === 'landa' ? 0.8 : 0; p.vik = glid ? 0 : Math.max(0, -Math.sin(a + 0.3)) * -0 + m.slag.vik * Math.max(0, Math.sin(a - Math.PI)) ; p.slag = glid ? 0.12 : (s * (m.slag.upp + m.slag.ner)) / 2 + (m.slag.upp - m.slag.ner) / 2; p.hand = glid ? -0.03 : -Math.sin(a - Math.PI) * 0.3; p.svep = glid ? 0.25 : 0.1
    p.lut = gor === 'landa' ? 0.85 : 0.06; p.spr = gor === 'landa' ? 1 : 0.15; p.stj = gor === 'landa' ? -0.5 : 0; p.vz = p.hz = gor === 'landa' ? 0.4 * l.lar : 0
  }
  return p
}

/** Hur högt det översta nätet når vid varje sittplats, jämfört med vad platser.ts säger. */
function prova(scen: Object3D, sno: number) {
  scen.updateMatrixWorld(true)
  const P = new Platser(sno ? 'jul' : 'dag'), punkter = P.stanger.flatMap((q) => (q.l ? [0.2, 0.5, 0.8] : [0]).map((t) => ({ q, x: q.ax + (q.bx - q.ax) * t, y: q.ay + (q.by - q.ay) * t, z: q.az + (q.bz - q.az) * t, h: -99 }))), rutor = new Map<string, typeof punkter>(), v = [0, 1, 2].map(() => new Vector3())
  for (const p of punkter) { const k = `${Math.floor(p.x)},${Math.floor(p.z)}`; rutor.set(k, [...(rutor.get(k) ?? []), p]) }
  scen.traverse((o) => {
    const m = o as Mesh, g = m.geometry, d = g?.attributes?.data, pos = g?.attributes?.position, i = g?.index, lyft = d && (m.material as MeshStandardNodeMaterial).positionNode ? sno : 0
    if (!m.isMesh || !pos || m.name === 'liv fåglar') return
    for (let k = 0; k < (i ? i.count : pos.count); k += 3) {
      for (let a = 0; a < 3; a++) { const n = i ? i.getX(k + a) : k + a; v[a].fromBufferAttribute(pos, n); if (lyft) v[a].x += d.getX(n), v[a].y += d.getY(n), v[a].z += d.getZ(n); v[a].applyMatrix4(m.matrixWorld) }
      const [a, b, c] = v, x0 = Math.floor(Math.min(a.x, b.x, c.x)), x1 = Math.floor(Math.max(a.x, b.x, c.x)), z0 = Math.floor(Math.min(a.z, b.z, c.z)), z1 = Math.floor(Math.max(a.z, b.z, c.z)), D = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
      if (Math.abs(D) < 1e-9 || (x1 - x0) * (z1 - z0) > 900) continue
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (const p of rutor.get(`${x},${z}`) ?? []) {
        const s = ((p.x - a.x) * (c.z - a.z) - (c.x - a.x) * (p.z - a.z)) / D, t = ((b.x - a.x) * (p.z - a.z) - (p.x - a.x) * (b.z - a.z)) / D
        if (s < 0 || t < 0 || s + t > 1) continue
        const y = a.y + (b.y - a.y) * s + (c.y - a.y) * t
        if (y < p.y + 0.6 && y > p.h) p.h = y
      }
    }
  })
  for (const slag of ['nock', 'lykta', 'plank'] as const) {
    const l = punkter.filter((p) => p.q.slag === slag), fel = l.map((p) => p.y - p.h).sort((a, b) => a - b), t = (k: number) => (fel[Math.floor(k * (fel.length - 1))] * 100).toFixed(1)
    console.warn(`${slag}: ${l.length} punkter, fötterna över nätet i cm: lägst ${t(0)}, 10 % ${t(0.1)}, mitt ${t(0.5)}, 90 % ${t(0.9)}, högst ${t(1)}`)
    console.warn(l.filter((p) => Math.abs(p.y - p.h - fel[fel.length >> 1] / 1) > 0.045).sort((a, b) => Math.abs(b.y - b.h) - Math.abs(a.y - a.h)).slice(0, 24).map((p) => `${p.q.nr} ${p.x.toFixed(1)},${p.z.toFixed(1)}: ${((p.y - p.h) * 100).toFixed(0)}`).join(' | '))
  }
}

export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const q = new URLSearchParams(location.search), arter = (q.get('fagel')?.split(',') ?? ARTERNA) as Art[], gor = q.get('gor')?.split(',') ?? ['sta'], vrid = (q.get('vrid') ?? '0').split(',').map((g) => (Number(g) * Math.PI) / 180), n = Math.max(arter.length, gor.length, vrid.length), alla = Array.from({ length: n }, (_, i) => arter[i % arter.length])
  if (q.has('lev')) {
    const F = skapaFaglar(ctx, (x, z) => hojd(x, z) + (ctx.lage === 'jul' ? snodjup(x, z) : 0)), [art, gor2] = (q.get('folj') ?? '').split(':'), o = { alla: [], bilar: [], buller: null, kamera: { x: 0, y: 0, z: 0, foljd: false } }, start = new Vector3(), sikt = new Vector3(), upp = new Vector3(0, 1, 0)
    let tid = 0, ny = true, stalld = false
    return { del: { grupp: F.grupp, uppdatera(dt, _t, k) {
      if (ny) { ny = false; if (ctx.lage === 'jul') { let rot: Object3D = F.grupp; while (rot.parent) rot = rot.parent; lasSnodjup(rot); F.sim.borja() } start.copy(k.position); k.getWorldDirection(sikt); if (art) { const [vx, vz] = (q.get('vid') ?? '-46,24').split(',').map(Number); Object.assign(o.kamera, { x: vx, y: 3, z: vz, foljd: true }) } else Object.assign(o.kamera, { x: start.x, y: start.y, z: start.z }); const slut = Number(q.get('t') ?? 12), hittad = () => F.sim.alla.find((f) => f.art === art && f.var !== 'borta' && (!gor2 || f.gor === gor2 || (f.var === gor2 && f.p.vik > 0.995) || f.stang?.slag === gor2)); for (; tid < slut || (art && !hittad() && tid < 400); tid += 1 / 30) F.uppdatera(1 / 30, tid, o)
        if (q.has('ut')) console.warn(F.sim.alla.filter((f) => f.var !== 'borta').map((f) => `${f.nr} ${f.art} ${f.gor}/${f.var} ${f.p.x.toFixed(1)},${f.p.y.toFixed(2)},${f.p.z.toFixed(1)}`).join('\n')) }
      const f = art && F.sim.alla.find((g) => g.art === art && g.var !== 'borta' && (!gor2 || g.gor === gor2 || g.var === gor2 || g.stang?.slag === gor2))
      if (f && !(stalld && q.has('las'))) { stalld = true; const kam = (q.get('kam') ?? '0.8,0.4,0.8,0,0.1,0,35').split(',').map(Number), p = new Vector3(f.p.x, f.p.y, f.p.z); k.position.set(kam[0], kam[1], kam[2]).applyAxisAngle(upp, f.p.yaw).add(p); k.lookAt(p.x, p.y + kam[4], p.z); k.updateMatrixWorld(); Object.assign(o.kamera, { x: k.position.x, y: k.position.y, z: k.position.z }) }
      F.uppdatera(q.get('stilla') ? 0 : dt, (tid += dt), o)
    }, forbered: F.forbered, kasta: F.kasta }, golv: q.get('modul')?.includes('mark') ? false : undefined, kamera: [-46, 1.7, 24, -30, 2, 10, 45] }
  }
  const t0 = performance.now(), r = skapaRitning(ctx, alla), avst = Number(q.get('avst') ?? 0.35), lyft = Number(q.get('lyft') ?? 0), slag = Number(q.get('slag') ?? 0), v = new Vector3(), grupp = new Group()
  console.warn(`${n} fåglar byggda på ${Math.round(performance.now() - t0)} ms`)
  grupp.add(r.mesh)
  const poser = alla.map((a, i) => { const p = stall(a, gor[i % gor.length], slag); v.copy(tillVarld((i - (n - 1) / 2) * avst, 0, 0)); p.x = v.x; p.z = v.z; p.y += lyft; p.yaw = HUS66.rotY + Math.PI / 2 + vrid[i % vrid.length]; p.mask = Number(q.get('mask') ?? 0); return p })
  return { del: { grupp, uppdatera(_dt, _t, k) { poser.forEach((p, i) => r.satt(i, p, { y: 0, dx: 0, dz: 0, styrka: 0.6, sx: 0, sz: 0, rackvidd: 0.4 }, false)); r.klar(k.position.x, k.position.y, k.position.z) }, kasta() { r.kasta() } }, forbered: q.get('prov') ? (scen) => prova(scen, ctx.lage === 'jul' ? 1 : 0) : undefined, kamera: [0, 0.35, 1.6, 0, 0.08, 0, 40] }
}
