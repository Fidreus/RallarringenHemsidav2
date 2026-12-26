/**
 * Haren i studion. studio.html?modul=liv/vilt/hare&ram=66&kam=… (husramen: hararna står på rad längs x med nosen mot +x)
 * gor=sta,ga,spring,beta,sitt,ligg,spana,tvatta   en per plats. nr=0,1,2 vilka harar. gang=8 ställer samma hare i stegets åtta faser, i farten fart
 * vid=x,y,z   mitten av raden i husramen, för att ställa dem på gräset (modul=hus,mark,liv/vilt/hare)
 * fran=sitt&steg=0.1   övergången från en hållning till gor, en tiondels sekund senare för varje plats (antal=8)
 * vrid=grader, avst=meter mellan dem, fart=m/s, svang=rad/s, blick=vänster;upp, sek=så länge den hållit på, langt=meter: ritas som på det hållet, drakt=jul: vinterpäls i dagsljus
 */
import { Group, Vector3 } from 'three/webgpu'
import { placera66 } from '../../../plats'
import type { Lage, Sammanhang, StudioScen } from '../../../typer'
import type { Hallning, Rorelse } from '../../typer'
import type { Viltfigur } from '../matt'
import { skapaHare } from './index'

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), tal = (n: string, v: number) => Number(q.get(n) ?? v), gang = tal('gang', 0), gor = (q.get('gor')?.split(',') ?? ['sitt']) as Hallning[], nr = (q.get('nr') ?? '0').split(',').map(Number)
  const antal = gang || tal('antal', Math.max(gor.length, nr.length)), fran = q.get('fran') as Hallning | null, grupp = placera66(new Group()), blick = (q.get('blick')?.split(';').map(Number) ?? [0, 0]) as [number, number], avst = tal('avst', 0.8), langt = q.has('langt') ? tal('langt', 0) : null, w = new Vector3(), vid = (q.get('vid') ?? '0,0,0').split(',').map(Number)
  const harar: { d: Viltfigur; r: Rorelse }[] = []
  for (let i = 0; i < antal; i++) {
    const hallning = gor[i % gor.length], fart = gang || hallning === 'ga' || hallning === 'spring' ? tal('fart', hallning === 'spring' ? 8 : 1) : hallning === 'beta' ? tal('fart', 0) : 0, r: Rorelse = { fart, svang: tal('svang', 0), hallning, blick }
    const t0 = performance.now(), d = skapaHare(ctx, gang || fran ? 0 : nr[i % nr.length]), t1 = performance.now()
    if (i < 2) console.warn(`hare ${i} byggd på ${Math.round(t1 - t0)} ms`)
    const T = fart ? (0.16 + 0.36 * fart ** 0.86) / fart : 1
    if (q.has('drakt')) d.sattLage(q.get('drakt') as Lage)
    if (fran) { d.hoppa({ ...r, hallning: fran, fart: tal('franfart', 0) }, 3); d.hoppa(r, (i + 1) * tal('steg', 0.1)) } else d.hoppa(r, tal('sek', 3) + (gang ? (i / gang) * T : i * 0.37))
    d.grupp.position.set(vid[0] + (i - (antal - 1) / 2) * avst, vid[1], vid[2])
    d.grupp.rotation.y = Math.PI / 2 + (tal('vrid', 0) * Math.PI) / 180
    grupp.add(d.grupp); harar.push({ d, r })
  }
  return {
    del: { grupp, sattLage(l) { for (const { d } of harar) d.sattLage(l) }, uppdatera(dt, _t, kamera) { for (const { d, r } of harar) d.uppdatera(gang || fran ? 0 : dt, r, langt ?? d.grupp.getWorldPosition(w).distanceTo(kamera.position)) }, kasta() { for (const { d } of harar) d.kasta() } },
    kamera: [0.3, 0.45, 1.4, 0, 0.17, 0, 35]
  }
}
