/**
 * Läser tangentbord och mus, handkontroll och pekskärm och ger en `Styrning` per regelsteg.
 *
 *   const styrdon = skapaStyrning(duk)      duk = ytan man spelar på
 *   styrdon.nollstall(rikt)                 ny match: siktet mot `rikt`, annars dit spelaren tittar
 *   styrdon.las(m)                          en gång per STEG. Samma föremål varje gång, läs av det genast
 *   styrdon.skaka(0.6, 180)                 skakar handkontrollen eller telefonen vid en träff
 *   styrdon.kasta()
 *
 * Lyssnar bara medan skedet är 'kor'. Paus trycks härifrån (Esc, P, Start, släppt mus, tappat fokus, gömd flik), via `krig.paus()`.
 */
import { anmalEnhet, krig, lasKrig, useKrig } from './lager'
import type { Match, Styrning } from './typer'

export interface Styrdon {
  las(m: Match): Styrning
  /** Släpper allt och ställer siktet på nytt: mot `rikt`, annars dit spelaren tittar vid nästa `las`. */
  nollstall(rikt?: number): void
  skaka(styrka: number, ms: number): void
  kasta(): void
}

/** Spaken under vänstra tummen, för den som ritar den: mitten i fönstrets bildpunkter och knoppens läge -1..1. */
export const pekspak = { nere: false, x: 0, y: 0, dx: 0, dy: 0 }
/** Musen: fångad, eller nekad av webbläsaren. `rort` = bildpunkter som den rörts över bilden utan att vara fångad: då säger mätarna till att man ska klicka, och nollar. */
export const mus = { fast: false, nekad: false, rort: 0 }
/** Siktets vinkel uppåt. */
export const LUT = { min: -0.25, max: 0.95, start: 0.3 }

type Knapp = 'fram' | 'bak' | 'vanster' | 'hoger' | 'vridv' | 'vridh' | 'upp' | 'ner' | 'kasta' | 'huk' | 'gor'
const TANGENT: Record<string, Knapp> = {
  KeyW: 'fram', KeyS: 'bak', KeyA: 'vanster', KeyD: 'hoger', ArrowLeft: 'vridv', ArrowRight: 'vridh', ArrowUp: 'upp', ArrowDown: 'ner',
  // Inte Ctrl: Ctrl+W stänger fliken
  Space: 'kasta', ShiftLeft: 'huk', ShiftRight: 'huk', KeyC: 'huk', KeyE: 'gor'
}
const KNAPPAR: readonly Knapp[] = ['fram', 'bak', 'vanster', 'hoger', 'vridv', 'vridh', 'upp', 'ner', 'kasta', 'huk', 'gor']

/** Knapparnas nummer i standardlayouten. */
export const KONTROLL = { kasta: [7, 5], huk: [6, 1], gor: [2], paus: 9, upp: 12, ner: 13, vanster: 14, hoger: 15 } as const

const MUS = { rikt: 0.0023, lut: 0.0019 } //  radianer per bildpunkt
const DRAG = { rikt: 0.0068, lut: 0.0048 } // tummen får räcka längre än musen
const SPAK = 58 //                            bildpunkter för tummen till fullt utslag
const KANTDEL = 0.1 //                        så nära kanten fortsätter en ofångad mus att vrida

const klamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** Vinkeln hållen inom ett varv. */
const varv = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2

/** Den första inkopplade handkontrollen. */
export function hittaKontroll(): Gamepad | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null
  try { for (const g of navigator.getGamepads()) if (g?.connected && g.buttons.length > 3) return g } catch { /* spärrad i en ram */ }
  return null
}

export function skapaStyrning(duk: HTMLElement): Styrdon {
  const ut: Styrning = { gaX: 0, gaZ: 0, rikt: 0, lut: LUT.start, kasta: false, huk: false, gor: false }
  const nere = {} as Record<Knapp, number>, koder = new Set<string>()
  let kastPuls = false, gorPuls = false // en snabb tryckning mellan två steg ska också räknas
  let gorForr = false, kramar = -1, gick = false // ett kort tryck på krama räcker till en hel boll: så många hade man när det började, -1 = inte nu
  let rikt = 0, lut = LUT.start, match: Match | null = null, nytt = true, satt = false, forr = performance.now(), vridit = 0, lutat = 0
  const igang = () => lasKrig().skede === 'kor'

  const vrid = (dr: number, dl: number) => {
    rikt = varv(rikt + dr)
    lut = klamp(lut + dl, LUT.min, LUT.max)
  }

  // Musen ------------------------------------------------------------------------------------------------
  let knappar = 0, fangar = false, frag = 0, lyckats = false, inne = false, musX = NaN, musY = NaN
  const nekades = () => { if (!lyckats) mus.nekad = true }
  const fanga = () => {
    if (mus.fast || !duk.requestPointerLock) return nekades()
    frag ||= performance.now()
    try { void (duk.requestPointerLock() as unknown as Promise<void> | undefined)?.catch(nekades) } catch { nekades() }
  }
  const slappMus = () => {
    knappar = 0
    fangar = false
    musX = NaN
  }
  const musTryck = (e: PointerEvent) => {
    const var_ = knappar
    knappar = e.buttons
    if (!e.buttons) fangar = false
    if (knappar & 1 && !(var_ & 1) && !fangar) kastPuls = true
  }
  const musNer = (e: PointerEvent) => {
    anmalEnhet('tangentbord')
    e.preventDefault()
    if (!mus.fast && !mus.nekad) {
      // Kom det aldrig något svar på förra försöket är det lika bra som ett nej
      if (frag && !lyckats && performance.now() - frag > 1200) mus.nekad = true
      else {
        fangar = true // det tryck som fångar musen kastar inget
        fanga()
      }
    }
    musTryck(e)
  }
  const musRor = (e: PointerEvent) => {
    if (knappar || fangar) musTryck(e)
    if (mus.fast) {
      // Vissa webbläsare ger ett jättehopp då och då
      vrid(-klamp(e.movementX, -300, 300) * MUS.rikt, -klamp(e.movementY, -300, 300) * MUS.lut)
      return
    }
    inne = duk.contains(e.target as Node)
    if (!inne) return void (musX = NaN)
    if (!mus.nekad) mus.rort += Math.abs(e.movementX) + Math.abs(e.movementY)
    else if (!Number.isNaN(musX)) vrid(-(e.clientX - musX) * MUS.rikt * 1.4, -(e.clientY - musY) * MUS.lut * 1.2)
    musX = e.clientX
    musY = e.clientY
    if (mus.nekad && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) anmalEnhet('tangentbord')
  }
  const lasAndrat = () => {
    const fast = document.pointerLockElement === duk, var_ = mus.fast
    mus.fast = fast
    if (fast) { lyckats = true; mus.nekad = false; if (!igang()) document.exitPointerLock() } else if (var_ && igang()) lamnar() // Esc släpper musen
  }

  // Pekskärmen -------------------------------------------------------------------------------------------
  type Roll = 'spak' | 'sikt' | 'kasta' | 'huk' | 'gor'
  const fingrar = new Map<number, { roll: Roll; x: number; y: number }>()
  const harRoll = (r: Roll) => { for (const f of fingrar.values()) if (f.roll === r) return true; return false }
  const markera = (vad: string, pa: boolean) => document.querySelector(`[data-pek="${vad}"]`)?.toggleAttribute('data-nere', pa)
  const slappPek = () => {
    fingrar.clear()
    kastPuls = gorPuls = false // vrids skärmen mitt i ett tryck ska inget kastas efteråt
    pekspak.nere = false
    pekspak.dx = pekspak.dy = 0
    for (const el of document.querySelectorAll('[data-pek][data-nere]')) el.removeAttribute('data-nere')
  }
  const pekNer = (e: PointerEvent) => {
    const mal = e.target as Element | null, knapp = mal?.closest?.('[data-pek]')?.getAttribute('data-pek') as Roll | undefined
    if (!knapp && !duk.contains(mal)) return
    e.preventDefault()
    anmalEnhet('pek')
    const yta = duk.getBoundingClientRect(), roll: Roll = knapp ?? (e.clientX - yta.left < yta.width * 0.5 ? 'spak' : 'sikt')
    if (roll === 'spak' && harRoll('spak')) return
    fingrar.set(e.pointerId, { roll, x: e.clientX, y: e.clientY })
    if (roll === 'spak') {
      pekspak.nere = true
      pekspak.x = e.clientX
      pekspak.y = e.clientY
      pekspak.dx = pekspak.dy = 0
    } else if (knapp) {
      markera(knapp, true)
      if (knapp === 'kasta') kastPuls = true
      if (knapp === 'gor') gorPuls = true
    }
  }
  const pekRor = (e: PointerEvent) => {
    const f = fingrar.get(e.pointerId)
    if (!f) return
    if (f.roll === 'spak') {
      let dx = e.clientX - pekspak.x, dy = e.clientY - pekspak.y
      const l = Math.hypot(dx, dy)
      // Spaken följer med när tummen går för långt, så att det svarar direkt åt andra hållet
      if (l > SPAK) {
        pekspak.x += dx * (1 - SPAK / l)
        pekspak.y += dy * (1 - SPAK / l)
        dx *= SPAK / l
        dy *= SPAK / l
      }
      pekspak.dx = dx / SPAK
      pekspak.dy = dy / SPAK
    } else if (f.roll === 'sikt' || f.roll === 'kasta') {
      vrid(-(e.clientX - f.x) * DRAG.rikt, -(e.clientY - f.y) * DRAG.lut)
    }
    f.x = e.clientX
    f.y = e.clientY
  }
  const pekUpp = (e: PointerEvent) => {
    const f = fingrar.get(e.pointerId)
    if (!f) return
    fingrar.delete(e.pointerId)
    if (f.roll === 'spak') {
      pekspak.nere = false
      pekspak.dx = pekspak.dy = 0
    } else if (f.roll !== 'sikt' && !harRoll(f.roll)) markera(f.roll, false)
  }
  /** Ingen förstoring, meny eller textmarkering när man håller in. */
  const hindra = (e: Event) => { if (igang() && (duk.contains(e.target as Node) || (e.target as Element | null)?.closest?.('[data-pek]'))) e.preventDefault() }

  const pekarNer = (e: PointerEvent) => {
    if (!igang()) return
    if (e.pointerType !== 'mouse') return pekNer(e)
    if (mus.fast || duk.contains(e.target as Node)) musNer(e)
  }
  const pekarRor = (e: PointerEvent) => {
    if (!igang()) return
    if (e.pointerType === 'mouse') musRor(e)
    else pekRor(e)
  }
  const pekarUpp = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') musTryck(e)
    else pekUpp(e)
  }

  // Tangentbordet ----------------------------------------------------------------------------------------
  const skriver = (e: Event) => !!(e.target as Element | null)?.closest?.('select, textarea, input:not([type=radio], [type=checkbox])')
  const tangentNer = (e: KeyboardEvent) => {
    if (e.metaKey) return void slapp() // Mac skickar inget släpp för tangenter som hålls ihop med Cmd
    if (e.ctrlKey || e.altKey || !igang() || skriver(e)) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      e.stopPropagation() // annars stänger pausrutan sig själv av samma tryck
      return void krig.paus()
    }
    // Sitter bredvid Skift. Annars hamnar tangenterna utanför sidan mitt i matchen, och det blir paus
    if (e.code === 'Tab') return e.preventDefault()
    const k = TANGENT[e.code]
    if (!k) return
    e.preventDefault() // ingen rullning, och en knapp med fokus trycks inte av mellanslag
    anmalEnhet('tangentbord')
    if (koder.has(e.code)) return
    koder.add(e.code)
    nere[k]++
    if (k === 'kasta' && !e.repeat) kastPuls = true
    if (k === 'gor' && !e.repeat) gorPuls = true
  }
  const tangentUpp = (e: KeyboardEvent) => {
    const k = TANGENT[e.code]
    if (!k || !koder.delete(e.code)) return
    e.preventDefault()
    nere[k] = Math.max(0, nere[k] - 1)
  }

  // Handkontrollen ---------------------------------------------------------------------------------------
  let pad: Gamepad | null = null, padHamtad = -1
  const hallet = { start: true, kasta: true, huk: true, gor: true } // det som hålls inne räknas inte förrän det släppts
  const tryckt = (nr: readonly number[]) => { for (const n of nr) { const k = pad!.buttons[n]; if (k && (k.pressed || k.value > 0.35)) return true } return false }
  let padX = 0, padZ = 0
  const lasKontroll = (dt: number) => {
    padX = padZ = 0
    const nu = performance.now()
    if (nu - padHamtad > 5) { padHamtad = nu; pad = hittaKontroll() }
    if (!pad) return
    const start = !!pad.buttons[KONTROLL.paus]?.pressed
    if (start && !hallet.start) { hallet.start = true; return krig.paus() }
    hallet.start = start
    // Vänster spak går: rund dödzon
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0, l = Math.hypot(x, y)
    if (l > 0.16) {
      const s = Math.min(1, (l - 0.16) / 0.8) / l
      padX = x * s
      padZ = -y * s
    }
    padX += (pad.buttons[KONTROLL.hoger]?.pressed ? 1 : 0) - (pad.buttons[KONTROLL.vanster]?.pressed ? 1 : 0)
    padZ += (pad.buttons[KONTROLL.upp]?.pressed ? 1 : 0) - (pad.buttons[KONTROLL.ner]?.pressed ? 1 : 0)
    // Höger spak siktar: finare kurva nära mitten
    const sx = pad.axes[2] ?? 0, sy = pad.axes[3] ?? 0, sl = Math.hypot(sx, sy)
    if (sl > 0.12) {
      const s = (Math.min(1, (sl - 0.12) / 0.86) ** 2.1 / sl) * dt
      vrid(-sx * s * 3.1, -sy * s * 1.6)
    }
    const kasta = tryckt(KONTROLL.kasta), huk = tryckt(KONTROLL.huk), gor = tryckt(KONTROLL.gor)
    if (!kasta) hallet.kasta = false
    if (!huk) hallet.huk = false
    if (!gor) hallet.gor = false
    if (padX || padZ || sl > 0.3 || kasta || huk || gor) anmalEnhet('handkontroll')
    ut.kasta ||= kasta && !hallet.kasta
    ut.huk ||= huk && !hallet.huk
    ut.gor ||= gor && !hallet.gor
  }

  // Inget får fastna -------------------------------------------------------------------------------------
  const slapp = () => {
    koder.clear()
    for (const k of KNAPPAR) nere[k] = 0
    kastPuls = gorPuls = gorForr = false
    kramar = -1
    hallet.start = hallet.kasta = hallet.huk = hallet.gor = true
    vridit = lutat = 0
    slappMus()
    slappPek()
  }
  slapp()
  function lamnar() { slapp(); krig.paus() }
  const gomd = () => { if (document.hidden) lamnar() }
  const urkopplad = () => { if (lasKrig().enhet === 'handkontroll') lamnar() }

  const slut = new AbortController(), o = { signal: slut.signal, capture: true }, fast = { ...o, passive: false }
  window.addEventListener('keydown', tangentNer, o)
  window.addEventListener('keyup', tangentUpp, o)
  window.addEventListener('blur', lamnar, { signal: slut.signal })
  window.addEventListener('pagehide', lamnar, o)
  document.addEventListener('visibilitychange', gomd, o)
  window.addEventListener('gamepaddisconnected', urkopplad, o)
  // Skärmen vrids: fingrarna är kvar men pekar på något annat
  screen.orientation?.addEventListener?.('change', slappPek, { signal: slut.signal })
  window.addEventListener('resize', slappPek, o)
  window.addEventListener('pointerdown', pekarNer, fast)
  window.addEventListener('pointermove', pekarRor, o)
  window.addEventListener('pointerup', pekarUpp, o)
  window.addEventListener('pointercancel', pekarUpp, o)
  duk.addEventListener('pointerleave', () => { inne = false; musX = NaN }, { signal: slut.signal })
  document.addEventListener('pointerlockchange', lasAndrat, o)
  document.addEventListener('pointerlockerror', nekades, o)
  for (const n of ['contextmenu', 'touchstart', 'touchmove', 'selectstart', 'dblclick']) window.addEventListener(n, hindra, fast)
  const av = useKrig.subscribe((nu, da) => {
    if (nu.skede === da.skede) return
    slapp()
    if (nu.skede !== 'kor') { if (document.pointerLockElement === duk) document.exitPointerLock() }
    // Tillbaka ur pausen med musen: fånga den igen i samma tryck
    else if (da.skede === 'paus' && nu.enhet === 'tangentbord' && lyckats) fanga()
  })

  return {
    las(m) {
      if (nytt || (m !== match && !satt)) {
        const jag = m.spelare[0]
        rikt = jag ? jag.rikt : m.falt.baser[0].rikt
        lut = LUT.start
      }
      match = m
      nytt = satt = false
      const nu = performance.now(), dt = Math.min(0.05, (nu - forr) / 1000)
      forr = nu
      ut.gaX = ut.gaZ = 0
      ut.kasta = ut.huk = ut.gor = false
      if (igang()) {
        // Pilarna vrider sakta i början, så att det går att sikta noga, och sedan fortare
        const v = nere.vridv - nere.vridh, u = nere.upp - nere.ner
        vridit = v ? vridit + dt : 0
        lutat = u ? lutat + dt : 0
        if (v || u) vrid(Math.sign(v) * (0.7 + 1.7 * Math.min(1, vridit / 0.45)) * dt, Math.sign(u) * (0.45 + 0.55 * Math.min(1, lutat / 0.45)) * dt)
        // En mus som inte gick att fånga vrider vidare vid kanten
        if (mus.nekad && inne && !mus.fast && !Number.isNaN(musX) && lasKrig().enhet === 'tangentbord') {
          const y = duk.getBoundingClientRect(), x = (musX - y.left) / y.width, h = (musY - y.top) / y.height
          const sida = Math.max(0, KANTDEL - x) - Math.max(0, x - 1 + KANTDEL), hojd = Math.max(0, KANTDEL - h) - Math.max(0, h - 1 + KANTDEL)
          if (sida || hojd) vrid((sida / KANTDEL) * 2.2 * dt, (hojd / KANTDEL) * 0.7 * dt)
        }
        ut.kasta = nere.kasta > 0 || kastPuls || (!fangar && (knappar & 1) > 0) || harRoll('kasta')
        ut.huk = nere.huk > 0 || harRoll('huk')
        ut.gor = nere.gor > 0 || gorPuls || (!fangar && (knappar & 2) > 0) || harRoll('gor')
        lasKontroll(dt)
        let x = Math.sign(nere.hoger - nere.vanster) + padX, z = Math.sign(nere.fram - nere.bak) + padZ
        if (pekspak.nere && (Math.abs(pekspak.dx) > 0.12 || Math.abs(pekspak.dy) > 0.12)) {
          x += pekspak.dx
          z -= pekspak.dy
        }
        const l = Math.hypot(x, z)
        ut.gaX = l > 1 ? x / l : x
        ut.gaZ = l > 1 ? z / l : z
        // Ett krama som släpps för tidigt ger ändå en boll, om man inte kastar eller börjar gå under tiden
        const jag = m.spelare[0], gar = l > 0.3
        if (ut.gor && !gorForr && m.kanGora(0) === 'boll') { kramar = jag.bollar; gick = gar }
        gorForr = ut.gor
        gick &&= gar
        if (jag.bollar !== kramar || ut.kasta || (gar && !gick) || m.kanGora(0) !== 'boll') kramar = -1
        ut.gor ||= kramar >= 0
        kastPuls = gorPuls = false
      }
      ut.rikt = rikt
      ut.lut = lut
      return ut
    },
    nollstall(r) {
      slapp()
      if (r === undefined) return void (nytt = true)
      rikt = varv(r)
      lut = LUT.start
      nytt = false
      satt = true
    },
    skaka(styrka, ms) {
      const s = klamp(styrka, 0, 1), e = lasKrig().enhet
      try {
        if (e === 'handkontroll') void pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch(() => {})
        else if (e === 'pek' && s > 0.25) navigator.vibrate?.(Math.min(60, ms * s * 0.4))
      } catch { /* bara en krydda */ }
    },
    kasta() {
      av()
      slut.abort()
      slapp()
      // Släppet av låset hörs inte längre: nästa styrning börjar från ett tomt blad
      mus.fast = mus.nekad = false
      if (document.pointerLockElement === duk) document.exitPointerLock()
    }
  }
}
