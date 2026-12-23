/**
 * Djuren i studion. studio.html?modul=liv/djur&ram=66&kam=… (husramen: djuren står på rad längs x med nosen mot +x)
 * djur=sigge,katt12,vegas   vilka som visas (standard alla tre). Med ett enda djur och flera gor läggs de i rad
 * gor=sta,ga,spring,smyg,sitt,ligg,tvatta,stracka,spana   en per plats. gang=8 ställer samma djur i gångens åtta faser, spring=8 likadant i språng
 * vid=x,y,z   mitten av raden i husramen, för att ställa dem vid huset (modul=hus,jul,mark,liv/djur)
 * vrid=grader, avst=meter mellan dem, fart=m/s, blick=vänster;upp
 */
import { Group } from 'three/webgpu'
import { placera66 } from '../../plats'
import type { Sammanhang, StudioScen } from '../../typer'
import type { Hallning, Rorelse } from '../typer'
import { skapaDjur, type Djur } from './index'
import { KATT12, SIGGE, VEGAS } from './utseende'

const ALLA = { sigge: SIGGE, katt12: KATT12, vegas: VEGAS }

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), namn = (q.get('djur')?.split(',') ?? Object.keys(ALLA)) as (keyof typeof ALLA)[], gang = Number(q.get('gang') ?? q.get('spring') ?? 0), gor = (q.get('gor')?.split(',') ?? ['sta']) as Hallning[]
  const antal = gang || Math.max(namn.length, gor.length), grupp = placera66(new Group()), vrid = (Number(q.get('vrid') ?? 0) * Math.PI) / 180, vid = (q.get('vid') ?? '0,0,0').split(',').map(Number), blick = (q.get('blick')?.split(';').map(Number) ?? [0, 0]) as [number, number]
  const djur: { d: Djur; r: Rorelse }[] = []
  for (let i = 0; i < antal; i++) {
    const n = namn[i % namn.length], hall: Hallning = gang ? (q.has('spring') ? 'spring' : 'ga') : gor[i % gor.length], g = ['ga', 'spring', 'smyg'].includes(hall)
    const fart = g ? Number(q.get('fart') ?? (hall === 'spring' ? 3.2 : hall === 'smyg' ? 0.25 : 0.55)) : 0
    const t0 = performance.now(), d = skapaDjur(ctx, ALLA[n], 140 + (gang ? 1 : i)), t1 = performance.now(), r: Rorelse = { fart, svang: Number(q.get('svang') ?? 0), hallning: hall, blick }
    if (i < 3) console.warn(`${n} byggd på ${Math.round(t1 - t0)} ms`)
    const b = ALLA[n].matt.ben, vh = fart / Math.sqrt(9.81 * b), T = fart ? (b * (0.95 + 1.55 * vh + 0.32 * vh * vh)) / fart : 1
    d.hoppa(r, gang ? 3 + (i / gang) * T : Number(q.get('sek') ?? 3) + i * 0.13)
    const avst = Number(q.get('avst') ?? 0.8)
    d.grupp.position.set(vid[0] + (i - (antal - 1) / 2) * avst, vid[1], vid[2])
    d.grupp.rotation.y = Math.PI / 2 + vrid
    grupp.add(d.grupp)
    djur.push({ d, r })
  }
  return { del: { grupp, uppdatera(dt, _t, kamera) { for (const { d, r } of djur) { const w = d.grupp.getWorldPosition((d.grupp.userData.v ??= d.grupp.position.clone())); d.uppdatera(gang ? 0 : dt, r, w.distanceTo(kamera.position)) } }, kasta() { for (const { d } of djur) d.kasta() } }, kamera: [0, 0.6, 2.4, 0, 0.15, 0, 40] }
}
