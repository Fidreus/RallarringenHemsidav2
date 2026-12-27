/** Styr menyerna med piltangenter och handkontroll: fokus går till det närmaste i den riktningen. */
import { useEffect, useRef, type RefObject } from 'react'
import { anmalEnhet } from '../lager'
import { hittaKontroll, KONTROLL } from '../styrning'

type Riktning = 'v' | 'h' | 'u' | 'n'
const PIL: Record<string, Riktning> = { ArrowLeft: 'v', ArrowRight: 'h', ArrowUp: 'u', ArrowDown: 'n' }
const FOKUSBART = 'button:not(:disabled), input:not(:disabled), a[href]'
/** Där man skriver sköter webbläsaren tangenterna själv, utom pil upp och ner, Tab och Esc. */
const skrivs = (e: Event) => e.target instanceof HTMLInputElement && e.target.type === 'text'
const synlig = (e: HTMLElement) => e.getClientRects().length > 0

/** Radioknappens grupp, annars null. */
const radio = (e: Element | null) => (e instanceof HTMLInputElement && e.type === 'radio' ? e.name : null)
/** Bland flera val i en grupp går det att komma in bara via det valda, som i webbläsarens egna radioknappar. */
function mal(ram: HTMLElement, nu: HTMLElement | null) {
  const grupp = radio(nu)
  return [...ram.querySelectorAll<HTMLElement>(FOKUSBART)].filter((e) => e !== nu && synlig(e) && !(e instanceof HTMLInputElement && e.type === 'radio' && e.name !== grupp && !e.checked))
}
const mitten = (e: HTMLElement) => { const r = (e.closest('label') ?? e).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r } }

function flytta(ram: HTMLElement, at: Riktning) {
  const nu = ram.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null
  if (!nu || nu === ram) return void ram.querySelector<HTMLElement>('[data-forst]')?.focus()
  const a = mitten(nu), vagrat = at === 'v' || at === 'h', tecken = at === 'h' || at === 'n' ? 1 : -1
  let bast: HTMLElement | null = null, minst = Infinity
  for (const e of mal(ram, nu)) {
    // En grupp är en vågrät rad: upp och ner lämnar den, och en annan grupp nås på hela sin bredd, inte bara där det valda står
    const grupp = radio(e)
    if (!vagrat && grupp && grupp === radio(nu)) continue
    const b = mitten(e)
    if (!vagrat && grupp) { b.r = e.closest('fieldset')!.getBoundingClientRect(); b.x = Math.min(b.r.right, Math.max(b.r.left, a.x)) }
    const fram = (vagrat ? b.x - a.x : b.y - a.y) * tecken
    if (fram < 4) continue
    // Glappet i sidled räknas bara om ytorna inte ligger mitt för varandra.
    const sida = vagrat ? Math.max(0, b.r.top - a.r.bottom, a.r.top - b.r.bottom) : Math.max(0, b.r.left - a.r.right, a.r.left - b.r.right)
    if (vagrat && sida > 0) continue
    const v = fram + sida * 3 + Math.abs(vagrat ? b.y - a.y : b.x - a.x) * 0.25
    if (v < minst) { minst = v; bast = e }
  }
  if (!bast) return rulla(ram, at)
  bast.focus()
  bast.scrollIntoView({ block: 'nearest' })
  if (bast instanceof HTMLInputElement && bast.type === 'radio' && !bast.checked) bast.click()
}

/** Rullar rutan när det inte finns någon knapp åt det hållet, så att allt går att läsa utan mus. */
function rulla(ram: HTMLElement, at: Riktning) {
  const ark = ram.closest<HTMLElement>('.rr-ark') ?? ram
  if (at === 'u' || at === 'n') ark.scrollBy({ top: (at === 'n' ? 0.4 : -0.4) * ark.clientHeight, behavior: 'smooth' })
}

/**
 * Ge ramen `ref`. `[data-forst]` får fokus från början och trycks av Start. `tillbaka` = Esc och B. `fang` håller tabben inom ramen.
 * `vila` = så länge rutan inte tar emot tryck (ms): den som just kört har fingrarna på knapparna. Det som hålls inne när rutan
 * öppnas räknas aldrig förrän det släppts.
 */
export function useMenystyrning<T extends HTMLElement>(tillbaka?: () => void, fang = false, vila = 0): RefObject<T | null> {
  const ref = useRef<T>(null), bak = useRef(tillbaka)
  bak.current = tillbaka
  useEffect(() => {
    const ram = ref.current!, forr = document.activeElement as HTMLElement | null
    ram.querySelector<HTMLElement>('[data-forst]')?.focus({ preventScroll: true })
    const oppnad = performance.now(), vilar = () => performance.now() - oppnad < vila
    // Mellanslag trycker på knappen när det släpps, Enter när det trycks ner och en gång till för varje upprepning
    let mitt = false
    const tryck = (e: KeyboardEvent) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || skrivs(e)) return
      if (e.type === 'keyup') { if (!mitt) e.preventDefault(); mitt = false } else if (e.repeat || vilar()) e.preventDefault(); else mitt = true
    }
    const klick = (e: MouseEvent) => { if (vilar() && ram.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation() } }
    const tangent = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape' && bak.current) {
        e.preventDefault()
        if (!e.repeat && !vilar()) bak.current()
        return
      }
      // Den som står på en knapp utanför rutan, till exempel Sommar eller Jul i sidans rad, har sina pilar kvar
      const at = PIL[e.key], har = document.activeElement
      if (at && har && !ram.contains(har) && har.matches('a, button, input, select')) return
      if (at && skrivs(e) && (at === 'v' || at === 'h')) return
      if (at) {
        e.preventDefault()
        anmalEnhet('tangentbord')
        flytta(ram, at)
      } else if (e.key === 'Tab') {
        anmalEnhet('tangentbord')
        if (!fang) return
        const alla = mal(ram, null), ytterst = e.shiftKey ? alla[0] : alla[alla.length - 1]
        if (document.activeElement === ytterst || !ram.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? alla[alla.length - 1] : alla[0])?.focus() }
      }
    }
    const pek = (e: PointerEvent) => { if (e.pointerType === 'touch') anmalEnhet('pek') }
    window.addEventListener('keydown', tryck, true)
    window.addEventListener('keyup', tryck, true)
    window.addEventListener('click', klick, true)
    window.addEventListener('keydown', tangent)
    window.addEventListener('pointerdown', pek)

    // Handkontrollen läses en gång per bild. Det som hålls inne när menyn öppnas räknas inte.
    let id = 0, igen = 0, forra: Riktning | null = 'n', a = true, b = true, start = true
    const las = (nu: number) => {
      id = requestAnimationFrame(las)
      const g = hittaKontroll()
      if (!g) return
      const k = (n: number) => !!g.buttons[n]?.pressed, x = g.axes[0] ?? 0, y = g.axes[1] ?? 0
      const at: Riktning | null = k(12) || y < -0.6 ? 'u' : k(13) || y > 0.6 ? 'n' : k(KONTROLL.vanster) || x < -0.6 ? 'v' : k(KONTROLL.hoger) || x > 0.6 ? 'h' : null
      if (at && (at !== forra || nu > igen)) {
        igen = nu + (at === forra ? 130 : 380)
        anmalEnhet('handkontroll')
        flytta(ram, at)
      }
      forra = at
      const a1 = k(0), b1 = k(1), s1 = k(KONTROLL.paus), forst = () => ram.querySelector<HTMLElement>('[data-forst]')
      if (vilar()) { a = b = start = true; return }
      if (a1 && !a) {
        anmalEnhet('handkontroll')
        const e = document.activeElement as HTMLElement | null
        // Ett val är redan gjort när man står på det: gå vidare till huvudknappen.
        if (!e || !ram.contains(e) || (e instanceof HTMLInputElement && e.type === 'radio')) forst()?.focus()
        else e.click()
      }
      if (b1 && !b) bak.current?.()
      if (s1 && !start) { anmalEnhet('handkontroll'); forst()?.click() }
      a = a1; b = b1; start = s1
    }
    id = requestAnimationFrame(las)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', tryck, true)
      window.removeEventListener('keyup', tryck, true)
      window.removeEventListener('click', klick, true)
      window.removeEventListener('keydown', tangent)
      window.removeEventListener('pointerdown', pek)
      if (forr?.isConnected && forr !== document.body) forr.focus({ preventScroll: true })
    }
  }, [fang, vila])
  return ref
}

