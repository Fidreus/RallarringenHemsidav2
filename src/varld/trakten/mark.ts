/**
 * Marken, vägarna, rondellerna och snön utanför det fina området runt gatan, och skogen längst bort. En del av trakten (index.ts). Kartan, nätet, materialen
 * och snön är gatans egna (gata/mark), byggda för ett annat område (omrade.ts). Det grova som gatan ritade här göms när trakten är framme (ersatts.ts),
 * och längs KVAR:s kant har båda näten samma hörn, så att det inte finns någon skarv.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3, type Camera, type Material } from 'three/webgpu'
import { andningspaus } from '../andrum'
import { hojd } from '../gata/hojd'
import { placera66 } from '../plats'
import type { Del, Sammanhang } from '../typer'
import { NARA66, sattRuntom, skapaKarta, slappRuntom } from '../gata/mark/former'
import { skapaFjarrskog } from '../gata/mark/fjarrskog'
import { gatansMark } from '../gata/mark/index'
import { kantstensmaterial } from '../gata/mark/kant'
import { gatumaterial, gronmaterial, kartnoder, stenmaterial } from '../gata/mark/material'
import { byggNat, type Lager, type Ranat } from '../gata/mark/nat'
import { TUNNELHAL, skapaTunnelmark } from '../gata/mark/tunnel'
import { Samnat } from '../gata/samnat'
import { iVarldsklot } from './klipp'
import { skapaOmrade, traktplan, traktram } from './omrade'
import { malmaterial, malning, sprickmaterial, sprickor } from './malning'
import { skapaUpphojt } from './rondell'
import { traktskog } from './skog'

const oga = new Vector3(), INGET: Uint32Array[] = []
let nybyggd: Awaited<ReturnType<typeof skapaKarta>> | undefined
/** Kartan som marken nyss byggdes av, en gång: lyktornas pölar läser snöns tjocklek i den (prylar.ts). */
export const taKartan = () => { const k = nybyggd; nybyggd = undefined; return k }

/** Ett eget nät per del, med bara de hörn den använder. Klotet står i världen, där kameran är. */
function delnat({ pos, nor, sno, ix }: Ranat, lager: number) {
  const plats = new Int32Array(pos.length / 3).fill(-1)
  return [...ix[lager].values()].map((l) => {
    const v: number[] = [], i = l.map((h) => { if (plats[h] < 0) { plats[h] = v.length; v.push(h) } return plats[h] }), g = new BufferGeometry(), P = new Float32Array(v.length * 3), N = new Float32Array(v.length * 3), S = new Float32Array(v.length * 4)
    v.forEach((h, n) => { P.set(pos.subarray(h * 3, h * 3 + 3), n * 3); N.set(nor.subarray(h * 3, h * 3 + 3), n * 3); S.set(sno.subarray(h * 4, h * 4 + 4), n * 4); plats[h] = -1 })
    g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setAttribute('sno', new BufferAttribute(S, 4)); g.setIndex(i)
    return iVarldsklot(g)
  })
}

/** Så stor del av vägen ritas det smala när kameran är nere på gatan. */
const LAGT = 0.5

/** Gatans mark. Byggs hela världen om, som när bildkvaliteten byts, görs den samtidigt som trakten: vänta på den i högst en halv minut. */
async function vantaPaGatan() {
  for (let i = 0; i < 300 && !gatansMark(); i++) await new Promise((r) => setTimeout(r, 100))
  return gatansMark()
}

export async function skapaTraktmark(ctx: Sammanhang): Promise<Del> {
  const kval = ctx.kvalitet, gata = await vantaPaGatan(), grupp = new Group(), paus = andningspaus()
  if (!gata) { console.error('trakten/mark: gatans mark kom aldrig'); return { grupp, kasta() {} } }
  const t = [performance.now()], tid = () => { t.push(performance.now()); return Math.round(t[t.length - 1] - t[t.length - 2]) }
  const karta = await skapaKarta(kval, NARA66, paus, skapaOmrade(kval)), tk = tid()
  nybyggd = karta
  const ra = await byggNat(karta, await traktplan(karta, kval, paus), traktram(gata.skarv, TUNNELHAL), paus), tn = tid()
  const noder = await kartnoder(karta, kval, paus, gata.noder, [0, 0, 9000, 9001]), ram = placera66(new Group()), nat: Samnat[] = [], egna: { dispose(): void }[] = [...noder.texturer]
  const fjarr: { s: Samnat; till: number; allt: Uint32Array[][] }[] = [], bara = (s: Samnat, till: number) => { fjarr.push({ s, till, allt: s.bitar.map((b) => b.ix) }); nat.push(s); ram.add(s.mesh) }
  const asfalt = gatumaterial(noder, kval), gront = gronmaterial(noder, kval), tunnelmark = skapaTunnelmark(karta, kval, asfalt, gront)
  for (const [l, mat] of [['gata', asfalt], ['sten', stenmaterial(noder, kval)], ['gront', gront]] as [Lager, Material][]) {
    await paus()
    // Marken i tunnlarnas hål är delar i samma nät
    const s = new Samnat([...delnat(ra, ['gata', 'sten', 'gront'].indexOf(l)), ...tunnelmark.filter((o) => o.material === mat).map((o) => iVarldsklot(o.geometry))], mat)
    nat.push(s); egna.push(mat); ram.add(s.mesh)
  }
  await paus()
  for (const [geo, mat, till] of [[await sprickor(ra, karta, kval, paus), sprickmaterial(noder, gata.bilder), 90], [await malning(ra, karta, kval, paus), malmaterial(noder), 220]] as const) {
    await paus()
    egna.push(mat)
    if (!geo.length) continue
    const s = new Samnat(geo, mat)
    s.mesh.renderOrder = 1; bara(s, till)
  }
  await paus()
  const upp = skapaUpphojt(karta, kval), kantsten = kantstensmaterial(true), tri = (o: Mesh) => o.geometry.index!.count / 3
  egna.push(kantsten); bara(new Samnat(upp.sten, kantsten), 200)
  ram.add(upp.plattor)
  await paus()
  const tm = tid(), skog = await skapaFjarrskog(karta, kval, paus, traktskog(karta, kval)), ts = tid()
  ram.add(skog.tak)
  grupp.add(ram, skog.trad) // korten räknar i världens koordinater
  if (import.meta.env.DEV) console.warn(`trakten/mark: karta ${tk} ms, nät ${tn} ms, material ${tm} ms, skog ${ts} ms (${skog.antal} träd, ${tri(skog.tak) + skog.antal * 2} trianglar), sprickor, målning och kantsten ${nat.slice(3).map((s) => tri(s.mesh)).join('/')}, trianglar ${ra.ix.map((m) => [...m.values()].reduce((s, i) => s + i.length / 3, 0)).join('/')}`)
  return {
    grupp,
    fram: () => sattRuntom(karta),
    uppdatera: (_dt: number, _tid: number, kamera: Camera) => {
      kamera.getWorldPosition(oga)
      // Det smala syns inte på långt håll, men skulle annars ritas längs hela vägen fram till skogen. Nerifrån gatan är det tunnare än en bildpunkt på halva vägen
      const niva = LAGT + (1 - LAGT) * Math.min(1, Math.max(0, (oga.y - hojd(oga.x, oga.z) - 5) / 15))
      for (const { s, till, allt } of fjarr) s.bitar.forEach((b, i) => { b.ix = b.klot.center.distanceTo(oga) - b.klot.radius < till * niva ? allt[i] : INGET })
      for (const s of nat) s.uppdatera(kamera)
    },
    kasta() {
      slappRuntom(karta)
      grupp.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose() } })
      for (const e of egna) e.dispose()
    }
  }
}
