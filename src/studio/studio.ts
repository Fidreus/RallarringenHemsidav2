/**
 * Studio: visar en enskild modul i riktigt ljus. Används med verktyg/foto.mjs.
 * studio.html?modul=hus&lage=dag&kvalitet=hog&kam=ref-dronare&bilder=6&bild=1&tid=0
 * lage=nyar är julläget med djup natt och tablån igång; tabla=SEK låter den gå så länge innan bilden tas, och klocka=2026-12-31T23:59:50 ställer klockan.
 * modul kan vara flera, åtskilda med komma, även gata/husA och liv/djur. sno=0..1 och natt=0..1 åsidosätter läget.
 * kam = namn i data/kameror.json, hus40 (från gatan) eller bak40 (från baksidan), eller x,y,z,målX,målY,målZ,fov i VÄRLDEN. Med ram=66 tolkas talen i husramen.
 */
import { CircleGeometry, Mesh, MeshStandardNodeMaterial, PerspectiveCamera, Quaternion, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import { DynamicLighting } from 'three/addons/lighting/DynamicLighting.js'
import kameror from '../../data/kameror.json'
import { HUSA, HUSB, hojd, iVarlden, type P2 } from '../varld/gata/data'
import { skapaBild, skapaLjus } from '../varld/ljus'
import { medSno, sattMiljo, uTid } from '../varld/miljo'
import { klocka } from '../varld/nyar/klocka'
import { tabla } from '../varld/nyar/tabla'
import { tillVarld } from '../varld/plats'
import { alltLaddat } from '../varld/texturer'
import type { Kvalitet, Lage, Sammanhang, StudioScen } from '../varld/typer'

const q = new URLSearchParams(location.search)
const foto: { klar: boolean; fel?: string; info?: unknown; ta?(o: { lage: string; kam: string; bilder?: number; tabla?: number }): Promise<object> } = ((window as never as { __foto: object }).__foto = { klar: false }) as never
const moduler = import.meta.glob<{ default: (ctx: Sammanhang) => StudioScen | Promise<StudioScen> }>(['../varld/*/studio.ts', '../varld/gata/*/studio.ts', '../varld/liv/*/studio.ts', '../varld/liv/vilt/*/studio.ts'])

async function start() {
  const nyar = q.get('lage') === 'nyar', ctx: Sammanhang = { lage: nyar ? 'jul' : ((q.get('lage') as Lage) ?? 'dag'), nyar, kvalitet: (q.get('kvalitet') as Kvalitet) ?? 'hog' }
  const r = new WebGPURenderer({ antialias: q.get('bild') !== '1', forceWebGL: !q.has('webgpu') })
  await r.init()
  r.lighting = new DynamicLighting({ maxPointLights: 8, maxSpotLights: 8 }) // som i varld.ts
  r.setPixelRatio(1)
  r.setSize(innerWidth, innerHeight)
  document.body.append(r.domElement)
  const scen = new Scene(), kamera = new PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 600)
  const ljus = skapaLjus(ctx, scen, r)
  scen.add(ljus.grupp)
  const namn = (q.get('modul') ?? '').split(',').filter(Boolean)
  const scener: StudioScen[] = []
  for (const n of namn) {
    const m = moduler[`../varld/${n}/studio.ts`]
    if (!m) throw new Error(`Ingen modul "${n}". Finns: ${Object.keys(moduler).join(', ')}`)
    const s = await (await m()).default(ctx)
    scener.push(s)
    if (n === 'hus') for (const d of [s.del].flat()) ljus.skuggaLampor(d.grupp)
  }
  const delar = scener.flatMap((s) => s.del)
  delar.forEach((d) => scen.add(d.grupp))
  if (nyar) await ljus.forberedNyar?.()
  scener.forEach((s) => s.forbered?.(scen))
  if (scener.every((s) => s.golv !== false)) {
    const g = new Mesh(new CircleGeometry(150, 64), medSno(new MeshStandardNodeMaterial({ color: 0x77786f, roughness: 0.95 })))
    g.rotation.x = -Math.PI / 2
    g.position.copy(tillVarld(4, -0.002, 3))
    g.receiveShadow = true
    scen.add(g)
  }
  const stall = (kam: string | null) => {
    const ref = kam ? (kameror as Record<string, unknown>)[kam] as { pos: number[]; kvat: number[]; fov: number } | undefined : undefined
    if (ref) {
      kamera.position.fromArray(ref.pos)
      kamera.quaternion.copy(new Quaternion().fromArray(ref.kvat))
      kamera.fov = ref.fov
    } else if (/^(hus|bak)\d+$/.test(kam ?? '')) {
      // Ett hus på gatan i ögonhöjd, eller dess baksida
      const nr = Number(kam!.slice(3)), a = HUSA.find((h) => h.nr === nr), b = HUSB.find((h) => h.nr === nr), fram = kam!.startsWith('hus')
      const [m, p] = a ? [iVarlden(a.plats, 3, -3), iVarlden(a.plats, fram ? 5.5 : 1, fram ? 17 : -29)] : (() => {
        const k = b!.delar[0].poly, c: P2 = [0, 1].map((i) => k.reduce((s, q) => s + q[i], 0) / k.length) as P2, e = b!.entre?.p ?? k[0], l = Math.hypot(e[0] - c[0], e[1] - c[1]), r = fram ? 1 : -1
        return [c, [c[0] + ((e[0] - c[0]) / l) * 21 * r, c[1] + ((e[1] - c[1]) / l) * 21 * r] as P2]
      })()
      kamera.position.set(p[0], hojd(p[0], p[1]) + (fram ? 1.7 : 3), p[1])
      kamera.lookAt(m[0], (a ?? b)!.niva + 2.3, m[1])
      kamera.fov = 50
    } else {
      const k = kam ? kam.split(',').map(Number) : scener[0]?.kamera ?? [9, 3, 14, 4, 2, 0, 45]
      const i66 = !kam || q.get('ram') === '66', p = i66 ? tillVarld(k[0], k[1], k[2]) : new Vector3(k[0], k[1], k[2])
      kamera.position.copy(p)
      kamera.lookAt(i66 ? tillVarld(k[3], k[4], k[5]) : new Vector3(k[3], k[4], k[5]))
      kamera.fov = k[6] ?? 45
    }
    kamera.updateProjectionMatrix()
  }
  stall(q.get('kam'))
  // Åsidosätt snö och mörker, t.ex. sno=0&natt=1 för att jämföra med kvällsfotot.
  sattMiljo({ sno: q.has('sno') ? Number(q.get('sno')) : undefined, natt: q.has('natt') ? Number(q.get('natt')) : undefined })
  const kedja = q.get('bild') === '1' ? skapaBild(r, scen, kamera, ctx) : { rendera: () => r.render(scen, kamera) }
  await alltLaddat()
  const fryst = q.has('tid') ? Number(q.get('tid')) : null
  let forra = performance.now(), t = fryst ?? 0
  /** Ritar `antal` bilder och svarar med mätvärden. */
  const rita = (antal: number) => new Promise<object>((klar) => {
    let n = 0
    const t0 = (forra = performance.now())
    r.setAnimationLoop(() => {
      const nu = performance.now(), dt = fryst === null ? Math.min(0.1, (nu - forra) / 1000) : 1 / 60
      forra = nu
      t += dt
      uTid.value = t
      if (ctx.nyar) tabla.stega(dt)
      ;[ljus, ...delar].forEach((d) => d.uppdatera?.(dt, t, kamera))
      kedja.rendera()
      if (++n !== antal) return
      const i = r.info
      if (q.has('foto')) r.setAnimationLoop(null)
      klar({ ms: Math.round((performance.now() - t0) / n), trianglar: i.render.triangles, anrop: i.render.drawCalls, geometrier: i.memory.geometries, texturer: i.memory.textures })
    })
  })
  // Tablån på nyår går en stund i förväg, riktiga klockan med
  const spola = (sek: number) => { for (let s = 0; ctx.nyar && s < sek; s += 1 / 30) { klocka.skift += 1000 / 30; tabla.stega(1 / 30) } }
  spola(Number(q.get('tabla') ?? 0))
  foto.info = await rita(Number(q.get('bilder') ?? 3))
  // Fler bilder i samma sidladdning, för verktyg/serie.mjs med FOTO_SIDA=studio.html
  foto.ta = async (o) => {
    const vill = o.lage === 'nyar', lage = (vill ? 'jul' : o.lage) as Lage
    sattMiljo({ sno: lage === 'jul' ? 1 : 0, natt: lage === 'jul' ? 1 : 0 })
    ljus.sattLage?.(lage)
    delar.forEach((d) => d.sattLage?.(lage))
    if (vill !== !!ctx.nyar) { ctx.nyar = vill; [ljus, ...delar].forEach((d) => d.sattNyar?.(vill)) }
    spola(o.tabla ?? 0)
    stall(o.kam)
    return rita(Math.max(2, o.bilder ?? 3))
  }
  foto.klar = true
}
start().catch((e) => { console.error(e); foto.fel = String(e?.stack ?? e); foto.klar = true })
