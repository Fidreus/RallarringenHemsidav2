/**
 * Fordonen i studion, uppställda runt origo med nosen mot +z. kam i världens mått.
 * visa=v70,lastare,cykel,bil0..bil3   vilka, bredvid varandra med avst=3.2 meter emellan
 * fart=8 styr=0.2 broms blink=1 ljus=1 blad=1 vingar=0.5,-0.5   vad de gör. fas=1: samma fordon i åtta lägen i rad
 * gira=35   vrider alla så många grader. folk=1 sätter en människa i sätet på lastaren och cykeln. last=paket byter det som ligger i lådan
 * prov=1,0.5,-0.5,0,3|0,-0.5,-0.5,0.4,0   ett fordon för varje del: blad, vinge v, vinge h, styr, fart. Allt på en gång i samma sidladdning
 */
import { Group, Object3D } from 'three/webgpu'
import type { Sammanhang, StudioScen } from '../../typer'
import { skapaManniska } from '../manniska'
import type { Figur, Fordon, Korning, Rorelse } from '../typer'
import { mark, skapaBesoksbil, skapaLadcykel, skapaLastare, skapaV70, type Ladcykel, type Last } from './index'

const SKAPA: Record<string, (c: Sammanhang) => Fordon> = { v70: skapaV70, lastare: skapaLastare, cykel: skapaLadcykel, bil0: (c) => skapaBesoksbil(c, 0), bil1: (c) => skapaBesoksbil(c, 1), bil2: (c) => skapaBesoksbil(c, 2), bil3: (c) => skapaBesoksbil(c, 3) }

export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const q = new URLSearchParams(location.search), tal = (n: string, f: number) => (q.has(n) ? Number(q.get(n)) : f), visa = (q.get('visa') ?? 'v70').split(','), grupp = new Group(), avst = tal('avst', 3.2), prov = q.get('prov')?.split('|').map((r) => r.split(',').map(Number)), antal = prov?.length ?? (q.has('fas') ? 8 : visa.length)
  mark.platt = true
  const alla = Array.from({ length: antal }, (_, i) => {
    const f = SKAPA[visa[i % visa.length]](ctx), hallare = new Object3D()
    hallare.position.set((i - (antal - 1) / 2) * avst, 0, 0)
    f.grupp.rotation.y = (tal('gira', 0) * Math.PI) / 180
    hallare.add(f.grupp); grupp.add(hallare)
    console.warn(visa[i % visa.length], 'byggd på', Math.round(f.grupp.userData.byggtid), 'ms', f.grupp.children.slice(0, 2).map((d) => d.children.map((m) => (m as unknown as { geometry: { index: { count: number } } }).geometry.index.count / 3).join('+')).join(' / '))
    return f
  })
  const folk: { f: Figur; r: Rorelse }[] = []
  if (q.has('folk')) for (const [i, f] of alla.entries()) if (f.sate) {
    const cykel = visa[i % visa.length] === 'cykel', m = await skapaManniska(ctx, cykel ? 'cyklist' : 'lastare')
    f.sate.add(m.grupp); folk.push({ f: m, r: { fart: tal('fart', 0), svang: 0, hallning: cykel ? 'cykla' : 'kora', blick: [0, 0] } })
  }
  if (q.has('last')) for (const f of alla) (f as Ladcykel).lasta?.(q.get('last') as Last)
  const k: Korning = { fart: tal('fart', 0), styr: tal('styr', 0), broms: q.has('broms'), blinkers: tal('blink', 0) as -1 | 0 | 1, ljus: tal('ljus', 1), blad: tal('blad', 0), vingar: (q.get('vingar') ?? '0,0').split(',').map(Number) as [number, number] }
  const kor = alla.map((_, i): Korning => { const p = prov?.[i]; return p ? { ...k, blad: p[0], vingar: [p[1], p[2]], styr: p[3], fart: p[4] } : k })
  alla.forEach((f, i) => { for (let n = 0; n < 40; n++) f.uppdatera(0.05, kor[i], 5); f.uppdatera(q.has('fas') ? (i * 0.25) / Math.max(0.1, k.fart) : 0.001, kor[i], 5) })
  return { del: { grupp, uppdatera(dt, _t, kam) { alla.forEach((f, i) => f.uppdatera(q.has('fas') ? 1e-4 : dt, kor[i], tal('lod', 0) || Math.hypot(kam.position.x - f.grupp.parent!.position.x, kam.position.z))); folk.forEach((m) => m.f.uppdatera(dt, m.r, 4)) }, kasta() { folk.forEach((m) => m.f.kasta()); alla.forEach((f) => f.kasta()) } }, kamera: [5, 2, 6, 0, 0.7, 0, 40] }
}
