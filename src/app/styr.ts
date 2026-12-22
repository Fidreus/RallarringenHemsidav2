/** Kopplar ihop världen och gränssnittet. Laddas först när sidans ram redan syns. */
import type { Varld } from '../varld/varld'
import type { Kvalitet, Lage } from '../varld/typer'
import { adress, skrivAdress, type Kvalitetsval } from './adress'
import { las, satt } from './lager'
import type { Titta } from './titta/titta'
import { vyerFor, type VyId } from './titta/vyer'

let varld: Varld | null = null
let titta: Titta | null = null
let hallare: HTMLElement | null = null
let omgang = 0
/** Nivån som automatiken landade på, så att en omladdning börjar rätt. */
const MINNE = 'rallarringen-niva'

/** Gissar en första nivå. Mätningen i världen rättar den nedåt om det behövs. */
function gissaKvalitet(): Kvalitet {
  try {
    const forut = sessionStorage.getItem(MINNE) as Kvalitet | null
    if (forut) return forut
    const gl = document.createElement('canvas').getContext('webgl2'), i = gl?.getExtension('WEBGL_debug_renderer_info')
    const kort = i ? String(gl!.getParameter(i.UNMASKED_RENDERER_WEBGL)) : ''
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    if (/swiftshader|llvmpipe|software|basic render/i.test(kort)) return 'lag'
    const minne = (navigator as { deviceMemory?: number }).deviceMemory ?? 8, karnor = navigator.hardwareConcurrency || 8
    if (minne <= 3 || karnor <= 3) return 'lag'
    if (matchMedia('(pointer: coarse)').matches || minne <= 4 || /intel(?!.*arc)/i.test(kort)) return 'mellan'
  } catch { /* gissningen är bara en hjälp */ }
  return 'hog'
}

export async function starta(el: HTMLElement) {
  hallare = el
  const nr = ++omgang, s = las(), foto = adress.foto
  satt({ fas: 'laddar', andel: 0, vad: 'Startar' })
  try {
    const [{ Varld, harWebGL2 }, { Titta, stallVy }] = await Promise.all([import('../varld/varld'), import('./titta/titta')])
    if (nr !== omgang) return
    if (!harWebGL2()) return satt({ fas: 'saknas' })
    const kvalitet = s.kvalitet !== 'auto' ? s.kvalitet : foto ? 'hog' : gissaKvalitet()
    const v = await Varld.skapa({
      behallare: el, lage: s.lage, kvalitet, webgpu: adress.webgpu,
      automatik: s.kvalitet === 'auto' && !foto,
      tathet: foto ? 1 : undefined,
      stallKamera: (k) => stallVy(k, s.vy, k.aspect),
      forlopp: (andel, vad) => nr === omgang && satt({ andel, vad }),
      forlorad: () => satt({ fas: 'forlorad' }),
      kvalitetAndrad: (nu, klar) => {
        satt({ byter: !klar })
        if (las().kvalitet === 'auto') try { sessionStorage.setItem(MINNE, nu) } catch { /* privat läge */ }
      }
    })
    if (nr !== omgang) return v.kasta()
    varld = v
    if (adress.prov) (window as never as { __varld: Varld }).__varld = v
    titta = new Titta({ vy: s.vy ?? 'gatan', inledning: !foto && nr === 1, rord: () => satt({ vy: null }) })
    v.sattUpplevelse(titta)
    if (foto) return await (await import('./foto')).fotografera(v)
    v.start()
    satt({ fas: 'klar' })
    // Användaren kan ha bytt läge medan allt laddades.
    if (las().lage !== s.lage) void valjLage(las().lage)
    if (las().vy !== s.vy && las().vy) titta.gaTill(las().vy!)
  } catch (e) {
    console.error(e)
    if (nr === omgang) satt({ fas: 'fel' })
    throw e
  }
}

/** Siffror till rutan "Om sidan", så att det går att berätta hur sidan flyter på en viss dator. */
export function matvarden() {
  if (!varld || las().fas !== 'klar') return null
  if (las().byter) return { byter: true as const }
  const { width, height } = varld.duk
  return { takt: Math.round(varld.takt), kvalitet: varld.kvalitet, bredd: width, hojd: height }
}

export function stoppa() {
  omgang++
  varld?.kasta()
  varld = titta = null
}

export function forsokIgen() {
  const el = hallare
  stoppa()
  if (el) void starta(el).catch(() => {})
}

export async function valjLage(lage: Lage) {
  const vy = las().vy, finns = !vy || vyerFor(lage).some((v) => v.id === vy)
  satt({ lage, vy: finns ? vy : 'gatan', byter: !!varld })
  spara()
  if (!varld) return
  if (!finns) titta?.gaTill('gatan')
  await varld.sattLage(lage)
  if (las().lage === lage) satt({ byter: false })
}

export function valjVy(vy: VyId) {
  satt({ vy })
  spara()
  titta?.gaTill(vy)
}

export async function valjKvalitet(kvalitet: Kvalitetsval) {
  satt({ kvalitet, byter: !!varld })
  spara()
  await varld?.sattKvalitet(kvalitet === 'auto' ? gissaKvalitet() : kvalitet, kvalitet === 'auto')
  satt({ byter: false })
}

function spara() {
  const { lage, vy, kvalitet } = las()
  skrivAdress({ lage, vy, kvalitet })
}
