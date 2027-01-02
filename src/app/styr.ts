/** Kopplar ihop världen och gränssnittet. Laddas först när sidans ram redan syns. */
import type { Varld } from '../varld/varld'
import { andraVal } from '../spel/gokart/lager'
import type { Kvalitet } from '../varld/typer'
import { mitti, adress, lasHash, nySasong, urVisning, visaNyarsvalet, visningen, skrivAdress, type FoljId, type Kvalitetsval, type SpelId, type Visning } from './adress'
import { gissaNiva, orkarRuntom } from './gissa'
import { las, satt } from './lager'
import { oppet, SPEL } from './spelen'
import type { Knapp, Titta } from './titta/titta'
import { hittaVy, vyerFor, type VyId } from './titta/vyer'

let varld: Varld | null = null
let titta: Titta | null = null
let Titta_: typeof Titta | null = null // laddas tillsammans med världen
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

const nyTitta = () => {
  const { vy, hus } = las()
  satt({ vy: hus ? null : vy ?? 'hela', folj: null, nedtryckt: new Set() })
  return new Titta_!({
    vy: las().vy, hus,
    rord: () => { husstart = null; satt({ vy: null, hus: null }); spara() },
    andrat: (laget) => satt(laget === 'gar' ? { laget, besked: 'Nu går du på gatan' } : { laget }),
    knappar: (nedtryckt) => satt({ nedtryckt }),
    foljer: (folj) => { satt({ folj, besked: folj ? `Följer ${mitti(namnet(folj))}` : '' }); spara() }
  })
}

// Livet på gatan ---------------------------------------------------------------------------------

const namnet = (id: FoljId) => varld?.liv?.foljbara.find((f) => f.id === id)?.namn ?? ''
/** Vad var och en gör just nu, till listan "Följ någon". Syns bara där: när kameran följer någon ska det inte stå något om det. */
export const vadGor = (id: FoljId) => varld?.liv?.foljbara.find((f) => f.id === id)?.gor?.() ?? ''
/** Byter helgen medan sidan är öppen följer den med, så att den som har en flik kvar från i går också får sin nedräkning. Den som själv valt läge får bara valet i växeln. */
function foljSasongen() {
  if (oppet().id || las().byter || las().repris) return // efteråt
  const ny = nySasong()
  if (!ny) return
  if (!adress.lageValt && visningen(las()) !== ny) void bytLage(ny)
  else satt({}) // växeln ritas om
}
/** Vilka som går att följa ändras med årstiden. */
function kollaLivet() {
  if (!varld || las().fas !== 'klar') return
  foljSasongen()
  // Tomten går alltid att ropa på i jul, även när han inte syns. På nyår har han åkt hem
  const liv = (varld.liv?.foljbara ?? []).filter((f) => (f.id === 'tomte' ? visningen(las()) === 'jul' && !!varld!.liv!.tomte : f.finns())).map(({ id, namn }) => ({ id, namn })), nu = las().liv
  if (liv.length !== nu.length || liv.some((f, i) => f.id !== nu[i].id || f.namn !== nu[i].namn)) satt({ liv })
  if (livsstart && Date.now() > livsstart && liv.length) {
    livsstart = 0
    if (las().vy === 'hela' && las().laget === 'tur' && !oppet().id) valjVy('livet')
  }
  // Är tolvslaget nära får huset vänta tills den första minuten på året är över
  if (husstart && Date.now() > husdags && !titta?.nastanTolv) valjHus(husstart)
}
let klocka = 0
/** När den första titten över gatan är slut och kameran letar upp det som händer. 0 = inte alls. Den som vill ha lugnt på skärmen slipper. */
let livsstart = 0
/** Huset i rallarringen.se/40, tills kameran åker ner till det eller besökaren har valt något annat, och när det är dags. */
let husstart = adress.husstart, husdags = 0
/** Så länge visas hela gatan först, i ms. */
const TITT = 5000

/** Den som öppnar guiden under den första titten över gatan får läsa klart. */
export const stannaKvar = () => { livsstart = 0 }

export function folj(id: FoljId) {
  satt({ vy: null, hus: null })
  titta?.folj(id)
  if (titta && !las().folj) valjVy('livet') // en gammal länk till någon som inte är ute den här årstiden
}

export async function starta(el: HTMLElement) {
  hallare = el
  const nr = ++omgang, s = las(), foto = adress.foto
  satt({ fas: 'laddar', andel: 0, vad: 'Startar', byter: false, bygger: false, besked: '' })
  try {
    const [{ Varld, harWebGL2 }, { Titta, stallVy }] = await Promise.all([import('../varld/varld'), import('./titta/titta')])
    Titta_ = Titta
    if (nr !== omgang) return
    if (!harWebGL2()) return satt({ fas: 'saknas' })
    const kvalitet = s.kvalitet !== 'auto' ? s.kvalitet : foto ? 'hog' : gissaKvalitet()
    satt({ niva: kvalitet })
    const v = await Varld.skapa({
      behallare: el, lage: s.lage, nyar: s.nyar, vinter: s.vinter, kvalitet, webgpu: adress.webgpu,
      automatik: s.kvalitet === 'auto' && !foto,
      tathet: foto ? 1 : undefined,
      stallKamera: (k) => stallVy(k, s.vy, s.hus, k.aspect, s.nyar),
      forlopp: (andel, vad) => nr === omgang && satt({ andel, vad }),
      // Adressen får stå kvar på nyår: den som laddar om sidan får ett nytt försök, också när filerna har bytt namn på servern
      // Den som redan valt något annat medan sidan laddades får det (visningen nedan)
      uteblev: (lage, vinter) => {
        if (nr !== omgang || !las().nyar) return
        // I spelets meny sägs det där, annars i en ruta på sidan
        const { id, skede } = oppet(), imenyn = id && skede === 'meny' ? id : null
        satt({ lage, vinter, nyar: false, byter: false, nyarsfel: !imenyn, besked: '' })
        if (imenyn) SPEL[imenyn].lager.sagFel('Nyår gick inte att hämta. Kontrollera att du har internet och försök igen.')
      },
      runtom: () => orkarRuntom({ minne: (navigator as { deviceMemory?: number }).deviceMemory, pekskarm: matchMedia('(pointer: coarse)').matches }),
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
    v.sattUpplevelse((titta = nyTitta()))
    if (foto) return await (await import('./foto')).fotografera(v)
    v.start()
    satt({ fas: 'klar', besked: 'Bilden är klar' })
    // Användaren kan ha bytt läge medan allt laddades.
    if (visningen(las()) !== visningen(v)) void valjLage(visningen(las()))
    if (las().vy !== s.vy || las().hus !== s.hus) titta.gaTill(las().vy, las().hus)
    if (adress.livsstart && nr === 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { livsstart = Date.now() + TITT; window.setTimeout(kollaLivet, TITT + 30) }
    if (husstart) { husdags = Date.now() + TITT; window.setTimeout(kollaLivet, TITT + 30) }
    clearInterval(klocka)
    klocka = window.setInterval(kollaLivet, 700)
    kollaLivet()
    if (adress.folj && nr === 1) folj(adress.folj)
    if (adress.spel && nr === 1) {
      if (adress.bana) andraVal({ bana: adress.bana })
      oppnaSpel(adress.spel)
    }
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
  clearInterval(klocka)
  varld?.kasta()
  varld = titta = null
}

export function forsokIgen() {
  const el = hallare, { id } = oppet()
  if (id) SPEL[id].lager.avsluta()
  spara()
  stoppa()
  if (el) void starta(el).catch(() => {})
}

const NU: Record<Visning, string> = { dag: 'Nu är det sommar', vinter: 'Nu är det vinter', jul: 'Nu är det jul', nyar: 'Nu är det nyår' }
export function valjLage(vad: Visning) {
  adress.lageValt = true
  if (vad === 'nyar') visaNyarsvalet()
  return bytLage(vad)
}
let nyarsforsok = 0
/** Som forsokSpelet: andra gången laddas sidan om, eftersom filerna heter något annat om sidan har bytts ut på servern sedan den öppnades. */
export function forsokNyar() {
  void valjLage('nyar') // skriver nyår i adressen
  if (nyarsforsok++ && navigator.onLine) location.reload()
}
async function bytLage(vad: Visning) {
  const { vy } = las(), { lage, nyar, vinter } = urVisning(vad), finns = !vy || vyerFor(lage).some((v) => v.id === vy)
  satt({ lage, nyar, vinter, vy: finns ? vy : 'hela', byter: !!varld, nyarsfel: false })
  spara()
  if (!varld) return
  if (!finns) titta?.gaTill('hela')
  try { await varld.sattLage(lage, nyar, vinter) } finally { if (visningen(las()) === vad) satt({ byter: false, besked: NU[vad] }) }
}

export function valjVy(vy: VyId) {
  livsstart = 0
  husstart = null
  satt({ vy, hus: null, besked: hittaVy(vy, las().lage).namn })
  spara()
  titta?.gaTill(vy)
}

// Nyår --------------------------------------------------------------------------------------------

/** Där kameran är, så att ljudet hörs därifrån. */
export const kameran = () => varld?.kamera ?? null

/** Den som dubbelklickar menar ett tryck. Utan det här slås det som just börjat av igen. */
const ettTryck = () => { let sist = -1e4; return () => { const nu = performance.now(), nytt = nu - sist > 450; if (nytt) sist = nu; return nytt } }
const tolvtryck = ettTryck(), ljudtryck = ettTryck()

/** Räknar ner och visar tolvslaget nu, eller avbryter det. Himlen syns bäst i en vy som rör sig själv: där vänder sig kameran uppåt när det räknas ner (titta/). */
export async function tolvslaget() {
  if (!tolvtryck()) return
  const { tabla } = await import('../varld/nyar/tabla'), s = las()
  if (!s.nyar || s.fas !== 'klar' || s.byter || s.bygger) return // reprisen går efter klockan, också medan världen byts
  if (tabla.arRepris) { tabla.stoppaRepris(); return satt({ repris: false, besked: 'Tolvslaget är avbrutet' }) }
  if (s.laget !== 'tur' || (s.vy !== 'livet' && s.vy !== 'hela')) valjVy(s.liv.length ? 'livet' : 'hela')
  // Är det riktiga tolvslaget strax här räcker det att titta upp
  const snart = tabla.kvar !== null && tabla.kvar > 0 && tabla.kvar < 62
  if (!snart) tabla.repris()
  satt({ repris: !snart, besked: 'Snart räknas det ner till tolvslaget' })
}

let ljudkalla: AudioContext | null = null
export const ljudkallan = () => ljudkalla
/** Webbläsaren släpper bara fram ljud som börjar i ett tryck. Därför skapas källan redan här, och ljuden hämtas efteråt (nyar/smallar.ts). */
export function vaxlaLjud() {
  if (!ljudtryck()) return
  const pa = !las().ljud
  if (pa) try {
    ljudkalla ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)({ latencyHint: 'playback' })
    void ljudkalla.resume().catch(() => {})
  } catch { return satt({ besked: 'Den här webbläsaren kan inte spela upp ljudet' }) }
  satt({ ljud: pa, besked: pa ? 'Ljudet från fyrverkerierna är på' : 'Ljudet från fyrverkerierna är av' })
}

/** Ner på gatan, eller upp till vyn över hela gatan igen. */
export function gaPaGatan() {
  if (las().fas !== 'klar') return
  if (las().laget === 'gar') return valjVy('hela')
  titta?.gaPaGatan()
}
export const tryck = (knapp: Knapp, pa: boolean) => titta?.tryck(knapp, pa)

export function valjHus(hus: number) {
  husstart = null
  satt({ hus, vy: null, besked: `Nummer ${hus}` })
  spara()
  titta?.gaTill(null, hus)
}

/** Spelets filer hämtas redan när pekaren närmar sig knappen, så att klicket räknas som ett tryck när ljudet startar. */
export const hamtaSpel = (id: SpelId) => { SPEL[id].rutor().catch(() => {}); SPEL[id].motor().catch(() => {}) }

/** Ett spel laddas först när någon vill spela. Rutorna visas av sidan så länge spelet är öppet (Spelram). */
export function oppnaSpel(id: SpelId) {
  const v = varld, nr = omgang
  if (!v || las().fas !== 'klar' || oppet().id) return
  husstart = null
  senaste = id
  satt({ spelfel: false })
  SPEL[id].lager.oppna(las().lage, las().nyar)
  spara()
  SPEL[id].motor().then((nytt) => {
    if (nr !== omgang) return
    if (oppet().id !== id) return spara() // stängt innan det hann laddas
    titta = null
    v.sattUpplevelse(nytt({ lamna: () => void lamnaSpel(v) }))
  }).catch(spelFel)
}
/** Spelet eller dess rutor gick inte att hämta, eller stannade på ett fel. */
export function spelFel(e: unknown) {
  console.error(e)
  const { id } = oppet()
  if (!id) return // redan stängt
  SPEL[id].lager.avsluta()
  spara()
  satt({ spelfel: true })
}
let senaste: SpelId = 'gokart', spelforsok = 0
/** Andra gången laddas sidan om: har den bytts ut på servern sedan den öppnades heter spelets filer något annat. */
export function forsokSpelet() {
  oppnaSpel(senaste)
  if (spelforsok++ && navigator.onLine) location.reload() // adressen säger att spelet ska öppnas
}

/** Världen där gatans kamera redan är på väg tillbaka. */
let pavag: Varld | null = null
function lamnaSpel(v: Varld) {
  spara()
  if (titta || pavag === v) return
  pavag = v
  return v.overtona(() => {
    pavag = null
    if (v !== varld || titta || oppet().id) return // öppnat igen under tiden
    v.sattUpplevelse((titta = nyTitta()))
  }, 0.6).finally(() => { pavag = null })
}
/** Inget spel är öppet längre. Det förra lämnade kanske över till ett som stängdes innan det startat eller inte gick att hämta: då är det ingen annan som ger gatan sin kamera igen. */
export const tillGatan = () => { if (varld && !titta && !oppet().id) void lamnaSpel(varld) }

export async function valjKvalitet(kvalitet: Kvalitetsval) {
  satt({ kvalitet })
  spara()
  await varld?.sattKvalitet(kvalitet === 'auto' ? gissaKvalitet() : kvalitet, kvalitet === 'auto')
}

/** Någon bytte #-delen på en sida som redan är öppen. */
export function foljHash() {
  const { visning, hus, folj: vem, spel: kor } = lasHash()
  if (visning && visning !== visningen(las())) void valjLage(visning)
  if (hus) valjHus(hus)
  else if (vem) folj(vem)
  if (kor) oppnaSpel(kor)
}

export function spara() {
  const { lage, nyar, vinter, vy, hus, folj, kvalitet } = las()
  // Den som laddar om sidan innan kameran har åkt ner till huset i adressen ska också komma dit
  skrivAdress({ lage, nyar, vinter, vy: husstart ? null : vy, hus: husstart ?? hus, folj, kvalitet, spel: oppet().id })
}
