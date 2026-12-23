/** Kopplar ihop världen och gränssnittet. Laddas först när sidans ram redan syns. */
import type { Varld } from '../varld/varld'
import type { Kvalitet, Lage } from '../varld/typer'
import { adress, skrivAdress, type Kvalitetsval } from './adress'
import { gissaNiva } from './gissa'
import { las, satt } from './lager'
import type { Titta } from './titta/titta'
import { hittaVy, vyerFor, type VyId } from './titta/vyer'

let varld: Varld | null = null
let titta: Titta | null = null
let hallare: HTMLElement | null = null
let omgang = 0
/** Nivån som automatiken landade på, så att en omladdning börjar rätt. Lagringen kan vara spärrad, då räcker minnet sidan ut. */
const MINNE = 'rallarringen-niva'
let landad: Kvalitet | null = null
function minns(k: Kvalitet) {
  landad = k
  try { sessionStorage.setItem(MINNE, k) } catch { /* spärrad lagring */ }
}
function forut() {
  if (landad) return landad
  try {
    const k = sessionStorage.getItem(MINNE) as Kvalitet
    return ['lag', 'mellan', 'hog'].includes(k) ? k : null
  } catch { return null }
}

function grafikkort() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), i = gl?.getExtension('WEBGL_debug_renderer_info')
    const kort = gl ? String(gl.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : ''
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return kort
  } catch { return '' }
}

const gissaKvalitet = (): Kvalitet => forut() ?? gissaNiva({
  kort: grafikkort(), minne: (navigator as { deviceMemory?: number }).deviceMemory ?? 8, karnor: navigator.hardwareConcurrency || 8,
  pekskarm: matchMedia('(pointer: coarse)').matches
})

export async function starta(el: HTMLElement) {
  hallare = el
  const nr = ++omgang, s = las(), foto = adress.foto
  satt({ fas: 'laddar', andel: 0, vad: 'Startar', byter: false, bygger: false, besked: '' })
  try {
    const [{ Varld, harWebGL2 }, { Titta, stallVy }] = await Promise.all([import('../varld/varld'), import('./titta/titta')])
    if (nr !== omgang) return
    if (!harWebGL2()) return satt({ fas: 'saknas' })
    const kvalitet = s.kvalitet !== 'auto' ? s.kvalitet : foto ? 'hog' : gissaKvalitet()
    satt({ niva: kvalitet })
    const v = await Varld.skapa({
      behallare: el, lage: s.lage, kvalitet, webgpu: adress.webgpu,
      automatik: s.kvalitet === 'auto' && !foto,
      tathet: foto ? 1 : undefined,
      stallKamera: (k) => stallVy(k, s.vy, k.aspect),
      forlopp: (andel, vad) => nr === omgang && satt({ andel, vad }),
      forlorad: () => {
        if (nr !== omgang) return
        // Orkade inte grafiken är det bättre att börja lägre nästa gång.
        if (las().kvalitet === 'auto' && las().niva !== 'lag') minns(las().niva === 'hog' ? 'mellan' : 'lag')
        satt({ fas: 'forlorad' })
      },
      misslyckad: () => nr === omgang && satt({ fas: 'fel' }),
      kvalitetAndrad: (nu, klar) => {
        if (nr !== omgang) return
        satt(klar ? { bygger: false, niva: nu } : { bygger: true, niva: nu, andel: 0, besked: 'Anpassar bilden till din dator' })
        if (klar && las().fas === 'klar') satt({ besked: 'Bilden är klar' })
        if (las().kvalitet === 'auto') minns(nu)
      }
    })
    if (nr !== omgang) return v.kasta()
    varld = v
    if (adress.prov) (window as never as { __varld: Varld }).__varld = v
    titta = new Titta({ vy: s.vy ?? 'gatan', inledning: !foto && nr === 1, rord: () => satt({ vy: null }) })
    v.sattUpplevelse(titta)
    if (foto) return await (await import('./foto')).fotografera(v)
    v.start()
    satt({ fas: 'klar', besked: 'Bilden är klar' })
    // Användaren kan ha bytt läge medan allt laddades.
    if (las().lage !== s.lage) void valjLage(las().lage)
    if (las().vy !== s.vy && las().vy) titta.gaTill(las().vy!)
  } catch (e) {
    console.error(e)
    if (nr === omgang && las().fas !== 'forlorad') satt({ fas: 'fel' })
    throw e
  }
}

/** Siffror till rutan "Om sidan", så att det går att berätta hur sidan flyter på en viss dator. */
export function matvarden() {
  if (!varld || las().fas !== 'klar') return null
  if (las().byter || las().bygger) return { byter: true as const }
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
  try { await varld.sattLage(lage) } finally { if (las().lage === lage) satt({ byter: false, besked: lage === 'jul' ? 'Nu är det jul' : 'Nu är det dag' }) }
}

export function valjVy(vy: VyId) {
  satt({ vy, besked: hittaVy(vy, las().lage).namn })
  spara()
  titta?.gaTill(vy)
}

export async function valjKvalitet(kvalitet: Kvalitetsval) {
  satt({ kvalitet })
  spara()
  await varld?.sattKvalitet(kvalitet === 'auto' ? gissaKvalitet() : kvalitet, kvalitet === 'auto')
}

function spara() {
  const { lage, vy, kvalitet } = las()
  skrivAdress({ lage, vy, kvalitet })
}
