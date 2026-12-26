/**
 * Rådjuren i studion. studio.html?modul=liv/vilt/radjur&ram=66&kam=… (husramen: djuren står på rad längs x med nosen mot +x)
 * nr=0,1   get och bock (standard båda). gor=sta,ga,beta,spana,ligg,spring   en per plats
 * gang=8 ställer samma djur i gångens åtta faser, spring=8 likadant i trav eller språng, efter farten
 * resa=ner, upp eller stamp visar hur det lägger sig, reser sig eller stampar, i åtta steg i tid
 * vrid=grader, avst=meter mellan dem, fart=m/s, svang=rad/s, blick=vänster;upp, sek=så länge har de hållit på, bort=låtsas att kameran är så långt bort
 */
import { Group } from 'three/webgpu'
import { placera66 } from '../../../plats'
import type { Sammanhang, StudioScen } from '../../../typer'
import type { Hallning, Rorelse } from '../../typer'
import type { Viltfigur } from '../matt'
import { skapaRadjur } from './index'

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), tal = (n: string, v: number) => Number(q.get(n) ?? v), nr = (q.get('nr') ?? '0,1').split(',').map(Number), resa = q.get('resa'), faser = resa ? 8 : tal('gang', 0) || tal('spring', 0), gor = (q.get('gor')?.split(',') ?? ['sta']) as Hallning[]
  const antal = faser || Math.max(nr.length, gor.length), grupp = placera66(new Group()), blick = (q.get('blick')?.split(';').map(Number) ?? [0, 0]) as [number, number], avst = tal('avst', 1.7)
  const djur: { d: Viltfigur; r: Rorelse }[] = []
  for (let i = 0; i < antal; i++) {
    const hall: Hallning = resa ? (resa === 'ner' ? 'ligg' : resa === 'upp' ? 'sta' : 'spana') : faser ? (q.has('spring') ? 'spring' : 'ga') : gor[i % gor.length], fart = hall === 'ga' ? tal('fart', 0.9) : hall === 'spring' ? tal('fart', 7) : hall === 'beta' ? tal('fart', 0) : 0
    const t0 = performance.now(), d = skapaRadjur(ctx, nr[i % nr.length]), t1 = performance.now(), r: Rorelse = { fart, svang: tal('svang', 0), hallning: hall, blick }
    if (i < 3) console.warn(`rådjur ${nr[i % nr.length]} byggt på ${Math.round(t1 - t0)} ms`)
    if (resa) { d.hoppa({ ...r, hallning: resa === 'upp' ? 'ligg' : 'sta' }, 5); d.hoppa(r, resa === 'stamp' ? 3 + i * 0.22 : 0.1 + i * 0.36) }
    else d.hoppa(r, tal('sek', 5) + (faser ? (i / faser) * tal('steg', hall === 'ga' ? 0.93 : fart > 3.8 ? 0.62 : 0.68) : i * 0.13))
    d.grupp.position.set((i - (antal - 1) / 2) * avst, 0, 0); d.grupp.rotation.y = Math.PI / 2 + (tal('vrid', 0) * Math.PI) / 180
    grupp.add(d.grupp); djur.push({ d, r })
  }
  return {
    del: {
      grupp,
      uppdatera(dt, _t, kamera) { for (const { d, r } of djur) d.uppdatera(faser ? 0 : dt, r, q.has('bort') ? tal('bort', 0) : d.grupp.getWorldPosition((d.grupp.userData.v ??= d.grupp.position.clone())).distanceTo(kamera.position)) },
      sattLage(lage) { for (const { d } of djur) d.sattLage(lage) },
      kasta() { for (const { d } of djur) d.kasta() }
    },
    kamera: [0, 1, 4, 0, 0.55, 0, 40]
  }
}
