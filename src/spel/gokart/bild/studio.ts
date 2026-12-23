/**
 * Gokartarna i studion. studio.html?modul=<den här>&kam=… (världens mått, kartarna står runt origo med nosen mot -z)
 * forare=rav,alg   vilka som visas, annars alla sex
 * gor=stilla|kor|hoger|vanster|sladd|broms|turbo|fika|vast|traff|kast|mal|bakat|spoke   gäller alla, eller en per förare med komma
 * rulla=1          kartarna rullar framåt medan bilden tas, och kam räknas från den första. Visar om något släpar efter i hög kvalitet
 * bana=40          står på startplatserna och kör så många meter framåt med den riktiga fysiken. Då är kam = från den första karten: höger, upp, bakåt, fov
 */
import { Group, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { Sammanhang, StudioScen } from '../../../varld/typer'
import { skapaBana } from '../bana'
import { nyKart, ratt, skapaFysik, TOM } from '../fysik'
import { type Bana, type ForarId, type Handelse, type Kart, type Lopp, type Styrning } from '../typer'
import { FORARID, skapaKarts } from './kart'

const LAGEN: Record<string, Partial<Kart>> = {
  stilla: {}, kor: { fart: 13 }, hoger: { fart: 12, hjul: 0.8 }, vanster: { fart: 12, hjul: -0.8 }, sladd: { fart: 13, hjul: 1, sladd: 1 }, broms: { fart: 14 }, turbo: { fart: 19, turbo: 1 },
  fika: { fart: 6, fika: 1.5 }, vast: { fart: 13, vast: 4 }, traff: { fart: 4, snurr: 0.6 }, kast: { fart: 12 }, mal: { fart: 5, mal: 60 }, bakat: { fart: 13 }, spoke: { fart: 13 }
}

export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const q = new URLSearchParams(location.search), forare = (q.get('forare')?.split(',') ?? FORARID) as ForarId[], gor = (q.get('gor') ?? 'stilla').split(','), avst = Number(q.get('avst') ?? 1.7), langd = Number(q.get('bana') ?? 0), rulla = q.has('rulla')
  const vad = (i: number) => gor[i % gor.length], bana: Bana = langd ? skapaBana(ctx.lage) : ({ hojd: () => 0 } as unknown as Bana), spoke = gor.includes('spoke')
  const karts = forare.map((f, i): Kart => ({ ...nyKart(i, f, i === 0, langd ? bana.start[i] : { x: (i - (forare.length - 1) / 2) * avst, z: 0, rikt: (Number(q.get('rikt') ?? 0) * Math.PI) / 180 }), ...LAGEN[vad(i)] }))
  const k0 = karts[0], lopp = { karts, bana, tid: 0, val: { spoke: spoke ? { forare: k0.forare } : null }, spokeLage: spoke ? { x: k0.x, y: 0, z: k0.z - 2.6, rikt: k0.rikt } : null }, del = await skapaKarts(forare, ctx, { spoke: spoke ? forare[0] : null })
  karts.forEach((_, i) => { if (vad(i) === 'bakat') del.tittaBakat(i, true) })
  const rita = (h: Handelse[] = []) => { lopp.tid += 1 / 60; del.uppdatera(lopp as unknown as Lopp, h, 1 / 60, 1) }
  if (langd) {
    const fysik = skapaFysik(bana, { arstid: ctx.lage }), h: Handelse[] = [], st: Record<number, Styrning> = {}, p = { x: 0, z: 0, rikt: 0 }
    for (let n = 0, kort = 0; n < 6000 && kort < langd; n++, kort += k0.fart / 120) {
      // siktar en bit fram längs banan, var och en i sitt spår
      for (const k of karts) { bana.punkt(k.s + 3 + k.fart * 0.4, ((k.id % 3) - 1) * 1.1, p); const r = Math.atan2(k.x - p.x, k.z - p.z) - k.rikt; st[k.id] = { ...TOM, gas: 1, styr: ratt(k, Math.max(-2, Math.min(2, Math.atan2(Math.sin(r), Math.cos(r)) * -4)), ctx.lage) } }
      fysik.steg(karts, st, h)
      if (n % 2) { rita(h); h.length = 0 }
    }
  } else {
    rita(karts.filter((_, i) => vad(i) === 'mal').map((k): Handelse => ({ typ: 'mal', kart: k.id, plats: k.plats, tid: 60 })))
    for (let n = 0; n < Number(q.get('fram') ?? 80); n++) {
      karts.forEach((k, i) => { if (vad(i) === 'broms') k.fart = Math.max(2, 14 - n * 0.16) }) // 9,6 m/s²
      rita(n === 70 ? karts.flatMap((k, i): Handelse[] => (vad(i) === 'traff' ? [{ typ: 'traff', kart: k.id, av: 0, med: 'boll' }] : vad(i) === 'kast' ? [{ typ: 'anvande', kart: k.id, sak: 'boll' }] : [])) : [])
    }
  }
  const grupp = new Group(), kam = (q.get('kam') ?? '1.2,2,4,50').split(',').map(Number), upp = new Vector3(0, 1, 0)
  grupp.add(del.grupp)
  return {
    del: {
      grupp, sattLage: del.sattLage, kasta: del.kasta,
      uppdatera(_, __, kamera) {
        if (rulla) for (const k of karts) { k.x -= (Math.sin(k.rikt) * k.fart) / 60; k.z -= (Math.cos(k.rikt) * k.fart) / 60 }
        if (langd || rulla) {
          const linsen = kamera as PerspectiveCamera
          for (const k of karts) k.vx = k.vz = 0
          kamera.position.set(kam[0], kam[1], kam[2]).applyAxisAngle(upp, k0.rikt).add(k0 as unknown as Vector3)
          kamera.lookAt(new Vector3(0, 0.75, kam[2] > 0 ? -3 : 0).applyAxisAngle(upp, k0.rikt).add(k0 as unknown as Vector3))
          linsen.fov = kam[3] ?? 50
          linsen.updateProjectionMatrix()
        }
        rita()
      }
    },
    kamera: [3, 2, 4, 0, 0.6, 0, 40], golv: !langd
  }
}
