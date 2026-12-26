/** Fotoläget för verktyg/foto.mjs: ritar ett bestämt antal bilder, säger till och stannar. Samma parametrar som studion. */
import { Quaternion, Vector3 } from 'three/webgpu'
import kameror from '../../data/kameror.json'
import { sattMiljo } from '../varld/miljo'
import { klocka } from '../varld/nyar/klocka'
import { tabla } from '../varld/nyar/tabla'
import { tillVarld } from '../varld/plats'
import { alltLaddat } from '../varld/texturer'
import type { Varld } from '../varld/varld'
import { adress, urVisning, visningen, type Visning } from './adress'
import { overTaket, type Rakning } from './budget'
import { satt } from './lager'
import { husvy } from './titta/hus'
import { provpunkter, PROVVYER } from './titta/provvyer'

export type Foto = {
  klar: boolean
  fel?: string
  info?: unknown
  /** För verktyg/serie.mjs: tar en bild till utan att ladda om. */
  ta?: (o: { kam?: string; lage?: Visning; tabla?: number; bilder?: number; sno?: number; natt?: number }) => Promise<unknown>
}

const bildruta = () => new Promise((r) => requestAnimationFrame(r))

/** Namn i data/kameror.json, en av kamerorna i provvyer.ts, hus40 (platsen framför ett hus), eller "x,y,z,x,y,z,bildvinkel" (i husramen med ram=66). */
function stall(v: Varld, namn: string) {
  const k = v.kamera
  v.sattUpplevelse(null)
  const ref = (kameror as Record<string, unknown>)[namn] as { pos: number[]; kvat: number[]; fov: number } | undefined
  const vy = PROVVYER.find((y) => y.id === namn), l = vy && (k.aspect < 0.8 ? vy.hog : vy), hus = /^hus\d+$/.test(namn) ? husvy(Number(namn.slice(3)), k.aspect, v.nyar) : null
  if (ref) {
    k.position.fromArray(ref.pos)
    k.quaternion.copy(new Quaternion().fromArray(ref.kvat))
    k.fov = ref.fov
  } else if (hus) {
    k.position.copy(hus.fran)
    k.lookAt(hus.mot)
    k.fov = hus.fov
  } else if (l) {
    const [fran, mot] = provpunkter(l)
    k.position.copy(fran)
    k.lookAt(mot)
    k.fov = l.fov
  } else {
    const t = namn.split(',').map(Number)
    // Annars blir bilden svart utan att något säger ifrån
    if (t.length < 6 || t.some(Number.isNaN)) throw new Error(`Okänd kamera: ${namn}. Välj ${PROVVYER.map((y) => y.id).join(', ')}, hus40, ett namn i data/kameror.json eller x,y,z,x,y,z,bildvinkel`)
    const punkt = (x: number, y: number, z: number) => (adress.ram66 ? tillVarld(x, y, z) : new Vector3(x, y, z))
    k.position.copy(punkt(t[0], t[1], t[2]))
    k.lookAt(punkt(t[3], t[4], t[5]))
    k.fov = t[6] ?? 45
  }
  k.updateProjectionMatrix()
}

let bild: Rakning = {}, skugga: Rakning = {}
/** Räknar per del. Skuggan är den karta som ritades senast. */
function rakna(v: Varld) {
  let ny = false
  v.foljRitning((del, trianglar, iKarta) => {
    if (iKarta && ny) { skugga = {}; ny = false }
    const r = ((iKarta ? skugga : bild)[del] ??= [0, 0])
    r[0] += trianglar
    r[1]++
  })
  return () => { bild = {}; ny = true }
}
let nollstall = () => {}
const kort = (r: Rakning) => Object.entries(r).map(([d, [t, a]]) => `${d} ${Math.round(t / 1000)}k/${a}`).join(', ')

let akning: ((t: number) => void) | null = null
/** "a>b" åker rakt från den ena kameran till den andra medan bilderna ritas, för att se hur bilden klarar rörelse. */
function stallEllerAk(v: Varld, namn: string) {
  const [a, b] = namn.split('>'), k = v.kamera
  akning = null
  stall(v, b ?? a)
  if (!b) return
  const till = { p: k.position.clone(), q: k.quaternion.clone() }
  stall(v, a)
  const fran = { p: k.position.clone(), q: k.quaternion.clone() }
  akning = (t) => { k.position.lerpVectors(fran.p, till.p, t); k.quaternion.slerpQuaternions(fran.q, till.q, t) }
}

/** Låter tablån på nyår gå en stund i förväg, riktiga klockan med, så att det finns något i luften när bilden tas. */
function spola(v: Varld, sek: number | null | undefined) {
  if (!sek || !v.nyar) return
  for (let t = 0; t < sek; t += 1 / 30) { klocka.skift += 1000 / 30; tabla.stega(1 / 30) }
}

async function rita(v: Varld, bilder: number) {
  const t0 = performance.now()
  let forra = t0
  skugga = {}
  for (let n = 0; n < bilder; n++) {
    await bildruta()
    const nu = performance.now()
    nollstall()
    if (akning) akning(bilder > 1 ? n / (bilder - 1) : 1)
    v.steg(adress.tid !== null ? 1 / 60 : Math.min(0.1, (nu - forra) / 1000))
    forra = nu
    if (!n) await alltLaddat() // grannarnas bilar hämtas först när kameran kommer nära
  }
  return { ms: Math.round((performance.now() - t0) / bilder), ...v.info, delar: kort(bild), skugga: kort(skugga), over: overTaket(bild, skugga, v.kvalitet, visningen(v)) }
}

export async function fotografera(v: Varld) {
  const foto = (window as never as { __foto: Foto }).__foto
  if (adress.kam) stallEllerAk(v, adress.kam)
  nollstall = rakna(v)
  sattMiljo({ sno: adress.sno ?? undefined, natt: adress.natt ?? undefined })
  satt({ fas: 'klar' })
  if (adress.tid !== null) v.tid = adress.tid
  spola(v, adress.tabla)
  foto.info = await rita(v, adress.bilder)
  foto.ta = async (o) => {
    if (o.lage && o.lage !== visningen(v)) {
      const { lage, nyar, vinter } = urVisning(o.lage)
      await v.sattLage(lage, nyar, vinter)
      v.steg(4) // förbi den mjuka övergången
      satt({ lage, nyar, vinter })
    }
    if (o.kam) stallEllerAk(v, o.kam)
    sattMiljo({ sno: o.sno, natt: o.natt })
    if (adress.tid !== null) v.tid = adress.tid
    spola(v, o.tabla)
    return rita(v, o.bilder ?? adress.bilder)
  }
  foto.klar = true
}
