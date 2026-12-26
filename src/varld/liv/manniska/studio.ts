/**
 * studio.html?modul=liv/manniska&visa=roller&lage=jul   Kameran i världens mått, figurerna står i en rad längs x runt origo.
 * visa = roller (alla fem), ga, spring, skotta, tak, fika, vinka, klattra, cykla, kora, sta: en rad med rörelsens faser bredvid varandra.
 * blas = lövblåsen från höger till vänster i svepet, hälften stående och hälften gående. blastak = på ett tak som faller åt höger, vänster, framåt och bakåt. Bägge med lage=dag, då han på 7 har sina sommarkläder: roll=skottare&visa=ga,sta,klattra&lage=dag.
 * njut = han i stolen framför 66, en bit längre fram i lugnet för var och en. nere= (0 står, 1 sitter) och upp=1 när han ska resa sig. Med stolen: modul=hus,mark,liv/manniska&ram=66&visa=njut&antal=1&pa=7.2,0.98,24&lage=dag
 * Flera åt gången går bra: raderna står 14 m isär, den första vid z = 0, nästa vid z = -14.
 * pa=x,z,grader;x,z,grader ställer raderna i världen i stället, i husramen för nr 66: modul=hus,jul,mark,liv/manniska&ram=66&visa=skotta,ga&antal=2&pa=1,5,0;-1,9,90
 * roll=, antal=, takt=, fart=, svep= (radianer åt vänster, samma för alla), gles=1 (den form som används långt bort), t= (sekunder längre fram), levande=1 (rör sig i stället för att stå i var sin fas).
 */
import { BoxGeometry, Group, Mesh, MeshStandardNodeMaterial } from 'three/webgpu'
import { hojd as markhojd } from '../../gata/hojd'
import { tillVarld } from '../../plats'
import type { Del, Sammanhang, StudioScen } from '../../typer'
import type { Hallning, Rorelse } from '../typer'
import { skapaManniska, skapaStege, type Roll } from './index'

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), allt = new Group(), pa = q.get('pa')?.split(';').map((p) => p.split(',').map(Number)), fler: Del[] = []
  let grupp = allt
  /** En rad figurer med mitten i (0, z). Var och en körs fram till sin fas och fryses där. */
  const rad = (visa: string, z: number, antal: number, avst: number, roll: Roll, vill: Partial<Rorelse> | ((i: number, tid: number) => Partial<Rorelse>), start: number, per: number, gir = 0) => {
    for (let i = 0; i < antal; i++) {
      const t0 = performance.now(), m = skapaManniska(ctx, visa === 'roller' ? (['skottare', 'lastare', 'cyklist', 'granne', 'forare'] as Roll[])[i] : roll), ms = performance.now() - t0, x = (i - (antal - 1) / 2) * avst
      const r = typeof vill === 'function' ? vill : () => vill, ror: Rorelse = { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0], ...r(i, 0) }, sned = ror.tak?.gir
      const y = ror.hallning === 'skottatak' || sned !== undefined ? 2.5 : 0
      m.grupp.position.set(x, y, z); m.grupp.rotation.y = gir
      if (i === 0) console.info(`${visa} ${m.grupp.name}: byggd på ${Math.round(ms)} ms`)
      grupp.add(m.grupp)
      if (ror.hallning === 'klattra') { const s = skapaStege(ctx); s.position.set(x, 0, z + 0.12); s.rotation.x = 0.26; grupp.add(s) }
      if (ror.hallning === 'skottatak') { const l = ror.tak!.lutning, t = new Mesh(new BoxGeometry(avst, 0.1, 6), tak); t.position.set(x, y - 0.055 / Math.cos(l), z); t.rotation.x = l; t.receiveShadow = true; grupp.add(t) }
      if (sned !== undefined) { const l = ror.tak!.lutning, b = 2.4, t = new Mesh(new BoxGeometry(b, 0.1, b / Math.cos(l)), tak); t.rotation.order = 'YXZ'; t.position.set(x, y - 0.05 / Math.cos(l), z); t.rotation.set(l, sned, 0); t.receiveShadow = true; grupp.add(t) }
      if (ror.hallning === 'cykla' || ror.hallning === 'kora') hjalp(ror.hallning, x, z)
      const levande = q.has('levande'), hojd = m.grupp.position.y
      let kord = false, tid = 0
      const fram = (dt: number) => { // fram på plats: flyttas bakåt lika mycket som den går, så att den står kvar i raden
        tid += dt
        if (levande) Object.assign(ror, r(i, tid))
        if (ror.hallning === 'klattra') { const s = tid * ror.fart; m.grupp.position.set(x, hojd + s * Math.cos(0.26), z + s * Math.sin(0.26)) } else if (ror.hallning === 'ga' || ror.hallning === 'spring' || ror.hallning === 'vinka') { m.grupp.position.set(x, hojd, z) }
        m.uppdatera(dt, ror, q.has('gles') ? 60 : 3)
      }
      fler.push({ grupp: m.grupp, uppdatera(dt) { if (levande) fram(dt); else if (!kord) { kord = true; const T = start + i * per + Number(q.get('t') ?? 0); for (let t = 0; t < T; t += 1 / 60) fram(1 / 60) } }, kasta: () => m.kasta() })
    }
  }
  const tak = new MeshStandardNodeMaterial({ color: 0xc8d2e0, roughness: 0.9 }), gra = new MeshStandardNodeMaterial({ color: 0x3a3f46, roughness: 0.5 })
  const lada = (x: number, y: number, z: number, b: number, h: number, d: number) => { const m = new Mesh(new BoxGeometry(b, h, d), gra); m.position.set(x, y, z); grupp.add(m) }
  const hjalp = (h: string, x: number, z: number) => {
    if (h === 'cykla') { lada(x, 0.93, z, 0.16, 0.05, 0.24); lada(x, 0.6, z, 0.03, 0.62, 0.03); lada(x, 0.3, z + 0.18, 0.2, 0.04, 0.04); lada(x, 1.1, z + 0.62, 0.42, 0.03, 0.03); lada(x, 0.7, z + 0.65, 0.04, 0.8, 0.04) } else { lada(x, 0.4, z - 0.02, 0.5, 0.1, 0.46); lada(x, 0.75, z - 0.3, 0.48, 0.6, 0.08) }
  }
  const levande = q.has('levande'), visa = (q.get('visa') ?? 'roller').split(','), takt = Number(q.get('takt') ?? 1), n = Number(q.get('antal') ?? 0)
  visa.forEach((v, k) => {
    if (pa) { // raden står på marken där
      const [x, y, gir] = pa[k % pa.length], p = tillVarld(x, 0, y), f = tillVarld(x, 0, y + 1)
      allt.add((grupp = new Group()))
      grupp.position.set(p.x, markhojd(p.x, p.z), p.z); grupp.rotation.y = Math.atan2(f.x - p.x, f.z - p.z) + (gir * Math.PI) / 180
    }
    const z = pa ? 0 : -k * 14, roll = (q.get('roll') as Roll) ?? null, fart = q.has('fart') ? Number(q.get('fart')) : null
    if (v === 'roller') rad(v, z, 5, 0.95, 'granne', {}, 2.2, 0.7)
    else if (v === 'ga') rad(v, z, n || 8, 0.95, roll ?? 'granne', { hallning: 'ga', fart: fart ?? 1.35 }, 3, 1 / 0.9385 / 8, Math.PI / 2)
    else if (v === 'spring') rad(v, z, n || 8, 1.1, roll ?? 'granne', { hallning: 'spring', fart: fart ?? 3.2 }, 3, 1 / 1.444 / 8, Math.PI / 2)
    else if (v === 'skotta') rad(v, z, n || 8, 1.7, 'skottare', { hallning: 'skotta', takt }, 3 * 1.1 + 0.155, 1.1 / 8, 0)
    else if (v === 'tak') rad(v, z, n || 4, 1.6, 'skottare', { hallning: 'skottatak', takt, tak: { lutning: 0.667, kant: 2.4, fall: 2.5 } }, 3.4, 1.7 / 4, 0)
    else if (v === 'blas') rad(v, z, n || 8, 1.7, 'skottare', (i, t) => { const m = n || 8, h = Math.ceil(m / 2), k = i < h ? i / Math.max(1, h - 1) : (i - h) / Math.max(1, m - h - 1); return { hallning: 'blas', svep: q.has('svep') ? Number(q.get('svep')) : 0.8 * (levande ? Math.sin(t * 5 + i) : m < 2 ? 0 : 1 - 2 * k), fart: fart ?? (i < h ? 0 : 1.3) } }, 2.2, 0.19)
    else if (v === 'blastak') rad(v, z, n || 8, 3, 'skottare', (i, t) => ({ hallning: q.get('ga') ? 'ga' : 'blas', svep: q.has('svep') ? Number(q.get('svep')) : levande ? 0.7 * Math.sin(t * 5 + i) : i < 4 ? 0.5 : -0.5, fart: fart ?? (i < 4 ? 0 : 1.3), tak: { lutning: 0.667, kant: 2.4, fall: 2.5, gir: [-0.5, 0.5, 0, 1][i % 4] * Math.PI } }), 2.2, 0.19)
    else if (v === 'fika') rad(v, z, n || 6, 1.0, roll ?? 'lastare', { hallning: 'fika' }, 1.0, 1.55)
    else if (v === 'vinka') rad(v, z, n || 4, 1.1, roll ?? 'granne', { hallning: 'vinka', fart: fart ?? 0 }, 2, 0.145)
    else if (v === 'klattra') rad(v, z, n || 5, 1.2, 'skottare', { hallning: 'klattra', fart: 0.4 }, 0.8, 1.4 / 5, 0)
    else if (v === 'njut') { const nere = Number(q.get('nere') ?? 1); rad(v, z, n || 8, 1.5, 'njutare', { hallning: 'njut', stol: { nere, upp: q.has('upp'), kopp: [0.63, 0.72, 0.13] } }, 1, 2) }
    else rad(v, z, n || 4, 1.3, roll ?? (v === 'cykla' ? 'cyklist' : 'forare'), { hallning: v as Hallning, fart: v === 'cykla' ? 4 : v === 'kora' ? 8 : 0 }, 1, 0.285)
  })
  return { del: [{ grupp: allt, uppdatera(dt, t, k) { for (const d of fler) d.uppdatera!(dt, t, k) }, kasta() { for (const d of fler) d.kasta() } }], kamera: [0, 1.5, 5.5, 0, 0.95, 0, 40] }
}
