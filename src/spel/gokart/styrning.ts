/**
 * Läser tangentbord, handkontroll och pekskärm och ger en `Styrning` per regelsteg.
 *
 *   const styrdon = skapaStyrning(element)    element = ytan man kör på (duken)
 *   styrdon.las(lopp.tid)                     en gång per STEG. Samma föremål varje gång, läs av det genast
 *   styrdon.skaka(0.6, 180)                   skakar handkontrollen eller telefonen vid en krock
 *   styrdon.kasta()
 *
 * Lyssnar bara medan skedet är 'kor'. Paus trycks härifrån (Esc, P, Start, tappat fokus, gömd flik), via `spel.paus()`.
 */
import { anmalEnhet, lasSpel, spel, useSpel } from './lager'
import type { Styrning } from './typer'

export interface Styrdon {
  /** `tid` = lopp.tid. Under nedräkningen gasar telefonen bara när man håller i gasknappen, annars skulle alla få hjulspinn. */
  las(tid?: number): Styrning
  /** Släpper allt. */
  nollstall(): void
  skaka(styrka: number, ms: number): void
  kasta(): void
}

/** Ratten under tummen, för den som ritar den. Läget är i fönstrets bildpunkter. */
export const pekratt = { nere: false, x: 0, y: 0, styr: 0, broms: 0 }

type Knapp = 'vanster' | 'hoger' | 'gas' | 'broms' | 'sladd' | 'sak' | 'bakat' | 'tillbaka'
const TANGENT: Record<string, Knapp> = {
  ArrowLeft: 'vanster', KeyA: 'vanster', ArrowRight: 'hoger', KeyD: 'hoger', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'broms', KeyS: 'broms',
  // Z ligger bra till om mellanslag inte går ihop med pilarna på tangentbordet. Inte Ctrl: Ctrl+W stänger fliken
  Space: 'sladd', KeyZ: 'sladd', ShiftLeft: 'sak', ShiftRight: 'sak', KeyX: 'sak', KeyC: 'bakat', KeyR: 'tillbaka'
}
const KNAPPAR: readonly Knapp[] = ['vanster', 'hoger', 'gas', 'broms', 'sladd', 'sak', 'bakat', 'tillbaka']

/** Knapparnas nummer i standardlayouten. Både den som gasar med pekfingret och den som gasar med tummen når allt. */
export const KONTROLL = { gas: [7, 0], broms: [6, 1], sladd: [5, 2], sak: [4, 3], bakat: [13, 11], tillbaka: [8], paus: 9, vanster: 14, hoger: 15 } as const
const DODZON = 0.16
const UTSLAG = 62 // bildpunkter för tummen till fullt utslag
const BROMS_FRAN = 38 // så långt ner man drar innan det bromsar
const RATTYTA = 0.52 // andel av bredden där tummen styr

/** Dödzon, och finare styrning nära mitten. */
const mjuk = (v: number, zon: number, krok: number) => { const a = Math.abs(v); return a <= zon ? 0 : Math.sign(v) * Math.min(1, (a - zon) / (1 - zon)) ** krok }

/** Den första inkopplade handkontrollen. */
export function hittaKontroll(): Gamepad | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null
  try { for (const g of navigator.getGamepads()) if (g?.connected && g.buttons.length > 3) return g } catch { /* spärrad i en ram */ }
  return null
}

export function skapaStyrning(element: HTMLElement): Styrdon {
  const ut: Styrning = { styr: 0, gas: 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false }
  const nere = {} as Record<Knapp, number>, puls = {} as Record<Knapp, boolean> // en snabb tryckning mellan två steg ska också räknas
  const koder = new Set<string>()
  let ratt = -1, mittX = 0, mittY = 0
  const knappPek = new Map<number, 'sladd' | 'sak'>()
  let pad: Gamepad | null = null, padHamtad = -1, startNere = true, padSak = true, padA = true
  const igang = () => lasSpel().skede === 'kor'

  const slappPek = () => {
    ratt = -1
    knappPek.clear()
    pekratt.nere = false
    pekratt.styr = pekratt.broms = 0
    for (const el of document.querySelectorAll('[data-pek][data-nere]')) el.removeAttribute('data-nere')
  }
  const nollstall = () => {
    koder.clear()
    for (const k of KNAPPAR) { nere[k] = 0; puls[k] = false }
    startNere = padSak = padA = true // det som hålls inne räknas inte förrän det släppts
    slappPek()
  }
  nollstall()

  // Tangentbordet ---------------------------------------------------------------------------------------
  const skriver = (e: Event) => !!(e.target as Element | null)?.closest?.('select, textarea, input:not([type=radio], [type=checkbox])')
  const tangentNer = (e: KeyboardEvent) => {
    if (e.metaKey) return void nollstall() // Mac skickar inget släpp för tangenter som hålls ihop med Cmd
    if (e.ctrlKey || e.altKey || !igang() || skriver(e)) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      e.stopPropagation() // annars stänger pausrutan sig själv av samma tryck
      return void spel.paus()
    }
    if (!e.repeat && /^(Space|Enter|KeyX)$/.test(e.code)) spel.hoppaOver() // gör inget när loppet väl är igång
    const k = TANGENT[e.code]
    if (!k) return
    e.preventDefault() // ingen rullning, och en knapp med fokus trycks inte av mellanslag
    anmalEnhet('tangentbord')
    if (koder.has(e.code)) return
    koder.add(e.code)
    nere[k]++
    if (!e.repeat) puls[k] = true
  }
  const tangentUpp = (e: KeyboardEvent) => {
    const k = TANGENT[e.code]
    if (!k || !koder.delete(e.code)) return
    e.preventDefault()
    nere[k] = Math.max(0, nere[k] - 1)
  }

  // Pekskärmen ------------------------------------------------------------------------------------------
  const markera = (vad: string, pa: boolean) => document.querySelector(`[data-pek="${vad}"]`)?.toggleAttribute('data-nere', pa)
  const pekNer = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || !igang()) return
    const mal = e.target as Element | null, knapp = mal?.closest?.('[data-pek]')?.getAttribute('data-pek')
    if (!knapp && !element.contains(mal)) return
    if (knapp !== 'paus') e.preventDefault()
    anmalEnhet('pek')
    const yta = element.getBoundingClientRect(), vad = knapp ?? (e.clientX - yta.left < yta.width * RATTYTA ? 'ratt' : 'sladd')
    if (vad === 'sladd' || vad === 'sak') {
      // Hela högra halvan sladdar, så att tummen inte behöver leta.
      knappPek.set(e.pointerId, vad)
      nere[vad]++
      puls[vad] = true
      markera(vad, true)
      spel.hoppaOver()
    } else if (vad === 'ratt' && ratt < 0) {
      ratt = e.pointerId
      mittX = e.clientX
      mittY = e.clientY
      pekratt.nere = true
      flytta(e)
    }
  }
  const flytta = (e: PointerEvent) => {
    if (e.pointerId !== ratt) return
    const dx = e.clientX - mittX, dy = e.clientY - mittY
    // Ratten följer med när tummen går för långt, så att det alltid svarar direkt åt andra hållet.
    if (Math.abs(dx) > UTSLAG) mittX = e.clientX - Math.sign(dx) * UTSLAG
    if (dy < 0) mittY = e.clientY
    if (dy > 110) mittY = e.clientY - 110
    pekratt.x = mittX
    pekratt.y = mittY
    pekratt.styr = mjuk(Math.max(-1, Math.min(1, dx / UTSLAG)), 0.07, 1.25)
    pekratt.broms = dy > BROMS_FRAN && dy > Math.abs(dx) * 0.8 ? Math.min(1, (dy - BROMS_FRAN) / 30) : 0
  }
  const pekUpp = (e: PointerEvent) => {
    if (e.pointerId === ratt) {
      ratt = -1
      pekratt.nere = false
      pekratt.styr = pekratt.broms = 0
    }
    const vad = knappPek.get(e.pointerId)
    if (!vad) return
    knappPek.delete(e.pointerId)
    nere[vad] = Math.max(0, nere[vad] - 1)
    if (!nere[vad]) markera(vad, false)
  }
  /** Ingen förstoring, meny eller textmarkering när man håller in tummarna. */
  const hindra = (e: Event) => { if (igang() && (element.contains(e.target as Node) || (e.target as Element | null)?.closest?.('[data-pek]'))) e.preventDefault() }

  // Handkontrollen --------------------------------------------------------------------------------------
  const vardet = (nr: readonly number[]) => { let v = 0; for (const n of nr) { const k = pad!.buttons[n]; if (k) v = Math.max(v, k.pressed ? Math.max(k.value, 0.5) : k.value) } return v }
  const lasKontroll = () => {
    const nu = performance.now()
    if (nu - padHamtad > 5) { padHamtad = nu; pad = hittaKontroll() }
    if (!pad) return
    const b = pad.buttons, start = !!b[KONTROLL.paus]?.pressed
    if (start && !startNere) { startNere = true; return spel.paus() }
    startNere = start
    const a = !!b[0]?.pressed
    if (a && !padA) spel.hoppaOver()
    padA = a
    const styr = (b[KONTROLL.hoger]?.pressed ? 1 : 0) - (b[KONTROLL.vanster]?.pressed ? 1 : 0) || mjuk(pad.axes[0] ?? 0, DODZON, 1.35)
    const gas = vardet(KONTROLL.gas), broms = vardet(KONTROLL.broms), sladd = vardet(KONTROLL.sladd) > 0.4, sak = vardet(KONTROLL.sak) > 0.4
    if (styr || gas > 0.1 || broms > 0.1 || sladd || sak) anmalEnhet('handkontroll')
    if (Math.abs(styr) > Math.abs(ut.styr)) ut.styr = styr
    if (gas > 0.06) ut.gas = Math.max(ut.gas, gas > 0.92 ? 1 : gas)
    if (broms > 0.06) ut.broms = Math.max(ut.broms, broms)
    ut.sladd ||= sladd
    if (!sak) padSak = false
    ut.sak ||= sak && !padSak
    ut.bakat ||= vardet(KONTROLL.bakat) > 0.4 || (pad.axes[3] ?? 0) > 0.6
    ut.tillbaka ||= vardet(KONTROLL.tillbaka) > 0.4
  }

  // Inget får fastna ------------------------------------------------------------------------------------
  const lamnar = () => { nollstall(); spel.paus() }
  const gomd = () => { if (document.hidden) lamnar() }
  const urkopplad = () => { if (lasSpel().enhet === 'handkontroll') lamnar() }

  const slut = new AbortController(), o = { signal: slut.signal, capture: true }, fast = { ...o, passive: false }
  window.addEventListener('keydown', tangentNer, o)
  window.addEventListener('keyup', tangentUpp, o)
  window.addEventListener('blur', lamnar, { signal: slut.signal })
  window.addEventListener('pagehide', lamnar, o)
  document.addEventListener('visibilitychange', gomd, o)
  window.addEventListener('gamepaddisconnected', urkopplad, o)
  // Skärmen vrids: fingrarna är kvar men pekar på något annat.
  screen.orientation?.addEventListener?.('change', slappAllaPek, { signal: slut.signal })
  window.addEventListener('resize', slappAllaPek, o)
  window.addEventListener('pointerdown', pekNer, fast)
  window.addEventListener('pointermove', flytta, o)
  window.addEventListener('pointerup', pekUpp, o)
  window.addEventListener('pointercancel', pekUpp, o)
  for (const n of ['contextmenu', 'touchstart', 'touchmove', 'selectstart', 'dblclick']) window.addEventListener(n, hindra, fast)
  const av = useSpel.subscribe((nu, da) => { if (nu.skede !== da.skede) nollstall() })

  function slappAllaPek() {
    for (const vad of knappPek.values()) nere[vad] = Math.max(0, nere[vad] - 1)
    slappPek()
  }

  return {
    las(tid = 0) {
      ut.styr = Math.sign(nere.hoger - nere.vanster)
      ut.gas = nere.gas || puls.gas ? 1 : 0
      ut.broms = nere.broms || puls.broms ? 1 : 0
      ut.sladd = nere.sladd > 0 || puls.sladd
      ut.sak = nere.sak > 0 || puls.sak
      ut.bakat = nere.bakat > 0
      ut.tillbaka = nere.tillbaka > 0 || puls.tillbaka
      for (const k of KNAPPAR) puls[k] = false
      if (!igang()) return Object.assign(ut, STILLA)
      if (lasSpel().enhet === 'pek') {
        if (pekratt.nere) ut.styr = pekratt.styr
        ut.broms = Math.max(ut.broms, pekratt.broms)
        if (tid < 0) { ut.gas = ut.sladd ? 1 : 0; ut.sladd = false } else if (!ut.broms) ut.gas = 1
      }
      lasKontroll()
      // Hjälpratten gasar också, som på telefonen: då räcker det att styra. Pil ner bromsar och backar som vanligt
      if (tid >= 0 && lasSpel().val.hjalpratt && ut.broms < 0.1) ut.gas = 1
      return ut
    },
    nollstall,
    skaka(styrka, ms) {
      const s = Math.max(0, Math.min(1, styrka)), e = lasSpel().enhet
      try {
        if (e === 'handkontroll') void pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch(() => {})
        else if (e === 'pek' && s > 0.25) navigator.vibrate?.(Math.min(60, ms * s * 0.4))
      } catch { /* bara en krydda */ }
    },
    kasta() {
      av()
      slut.abort()
      nollstall()
    }
  }
}

const STILLA: Styrning = { styr: 0, gas: 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false }
