/**
 * Studio: visar en enskild modul i riktigt ljus. Används med verktyg/foto.mjs.
 * studio.html?modul=hus&lage=dag&kvalitet=hog&kam=ref-dronare&bilder=6&bild=1&tid=0
 * modul kan vara flera, åtskilda med komma. sno=0..1 och natt=0..1 åsidosätter läget.
 * kam = namn i data/kameror.json, eller x,y,z,målX,målY,målZ,fov i VÄRLDEN. Med ram=66 tolkas talen i husramen.
 */
import { CircleGeometry, Mesh, MeshStandardNodeMaterial, PerspectiveCamera, Quaternion, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import kameror from '../../data/kameror.json'
import { skapaBild, skapaLjus } from '../varld/ljus'
import { medSno, sattMiljo, uTid } from '../varld/miljo'
import { tillVarld } from '../varld/plats'
import { alltLaddat } from '../varld/texturer'
import type { Kvalitet, Lage, Sammanhang, StudioScen } from '../varld/typer'

const q = new URLSearchParams(location.search)
const foto: { klar: boolean; fel?: string; info?: unknown } = ((window as never as { __foto: object }).__foto = { klar: false }) as never
const moduler = import.meta.glob<{ default: (ctx: Sammanhang) => StudioScen | Promise<StudioScen> }>('../varld/*/studio.ts')

async function start() {
  const ctx: Sammanhang = { lage: (q.get('lage') as Lage) ?? 'dag', kvalitet: (q.get('kvalitet') as Kvalitet) ?? 'hog' }
  const r = new WebGPURenderer({ antialias: q.get('bild') !== '1', forceWebGL: !q.has('webgpu') })
  await r.init()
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
    scener.push(await (await m()).default(ctx))
  }
  const delar = scener.flatMap((s) => s.del)
  delar.forEach((d) => scen.add(d.grupp))
  scener.forEach((s) => s.forbered?.(scen))
  if (scener.every((s) => s.golv !== false)) {
    const g = new Mesh(new CircleGeometry(150, 64), medSno(new MeshStandardNodeMaterial({ color: 0x77786f, roughness: 0.95 })))
    g.rotation.x = -Math.PI / 2
    g.position.copy(tillVarld(4, -0.002, 3))
    g.receiveShadow = true
    scen.add(g)
  }
  const kam = q.get('kam'), ref = kam ? (kameror as Record<string, unknown>)[kam] as { pos: number[]; kvat: number[]; fov: number } | undefined : undefined
  if (ref) {
    kamera.position.fromArray(ref.pos)
    kamera.quaternion.copy(new Quaternion().fromArray(ref.kvat))
    kamera.fov = ref.fov
  } else {
    const k = kam ? kam.split(',').map(Number) : scener[0]?.kamera ?? [9, 3, 14, 4, 2, 0, 45]
    const i66 = !kam || q.get('ram') === '66', p = i66 ? tillVarld(k[0], k[1], k[2]) : new Vector3(k[0], k[1], k[2])
    kamera.position.copy(p)
    kamera.lookAt(i66 ? tillVarld(k[3], k[4], k[5]) : new Vector3(k[3], k[4], k[5]))
    kamera.fov = k[6] ?? 45
  }
  kamera.updateProjectionMatrix()
  // Åsidosätt snö och mörker, t.ex. sno=0&natt=1 för att jämföra med kvällsfotot.
  sattMiljo({ sno: q.has('sno') ? Number(q.get('sno')) : undefined, natt: q.has('natt') ? Number(q.get('natt')) : undefined })
  const kedja = q.get('bild') === '1' ? skapaBild(r, scen, kamera, ctx) : { rendera: () => r.render(scen, kamera) }
  await alltLaddat()
  const antal = Number(q.get('bilder') ?? 3), fryst = q.has('tid') ? Number(q.get('tid')) : null
  let n = 0, forra = performance.now(), t = fryst ?? 0
  const t0 = forra
  r.setAnimationLoop(() => {
    const nu = performance.now(), dt = fryst === null ? Math.min(0.1, (nu - forra) / 1000) : 1 / 60
    forra = nu
    t += dt
    uTid.value = t
    ;[ljus, ...delar].forEach((d) => d.uppdatera?.(dt, t, kamera))
    kedja.rendera()
    if (++n === antal) {
      const i = r.info
      foto.info = { ms: Math.round((performance.now() - t0) / n), trianglar: i.render.triangles, anrop: i.render.drawCalls, geometrier: i.memory.geometries, texturer: i.memory.textures }
      foto.klar = true
      if (q.has('foto')) r.setAnimationLoop(null)
    }
  })
}
start().catch((e) => { console.error(e); foto.fel = String(e?.stack ?? e); foto.klar = true })
