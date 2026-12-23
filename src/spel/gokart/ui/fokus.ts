/** Styr menyerna med piltangenter och handkontroll: fokus går till det närmaste i den riktningen. */
import { useEffect, useRef, type RefObject } from 'react'
import { anmalEnhet } from '../lager'
import { hittaKontroll, KONTROLL } from '../styrning'

type Riktning = 'v' | 'h' | 'u' | 'n'
const PIL: Record<string, Riktning> = { ArrowLeft: 'v', ArrowRight: 'h', ArrowUp: 'u', ArrowDown: 'n' }
const FOKUSBART = 'button:not(:disabled), input:not(:disabled), a[href]'
const synlig = (e: HTMLElement) => e.getClientRects().length > 0

/** Bland flera val i en grupp går det att komma in bara via det valda, som i webbläsarens egna radioknappar. */
function mal(ram: HTMLElement, nu: HTMLElement | null) {
  const grupp = nu instanceof HTMLInputElement && nu.type === 'radio' ? nu.name : null
  return [...ram.querySelectorAll<HTMLElement>(FOKUSBART)].filter((e) => e !== nu && synlig(e) && !(e instanceof HTMLInputElement && e.type === 'radio' && e.name !== grupp && !e.checked))
}
const mitten = (e: HTMLElement) => { const r = (e.closest('label') ?? e).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r } }

function flytta(ram: HTMLElement, at: Riktning) {
  const nu = ram.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null
  if (!nu || nu === ram) return void ram.querySelector<HTMLElement>('[data-forst]')?.focus()
  const a = mitten(nu), vagrat = at === 'v' || at === 'h', tecken = at === 'h' || at === 'n' ? 1 : -1
  let bast: HTMLElement | null = null, minst = Infinity
  for (const e of mal(ram, nu)) {
    const b = mitten(e), fram = (vagrat ? b.x - a.x : b.y - a.y) * tecken
    if (fram < 4) continue
    // Glappet i sidled räknas bara om ytorna inte ligger mitt för varandra.
    const sida = vagrat ? Math.max(0, b.r.top - a.r.bottom, a.r.top - b.r.bottom) : Math.max(0, b.r.left - a.r.right, a.r.left - b.r.right)
    if (vagrat && sida > 0) continue
    const v = fram + sida * 3 + Math.abs(vagrat ? b.y - a.y : b.x - a.x) * 0.25
    if (v < minst) { minst = v; bast = e }
  }
  if (!bast) return
  bast.focus()
  bast.scrollIntoView({ block: 'nearest' })
  if (bast instanceof HTMLInputElement && bast.type === 'radio' && !bast.checked) bast.click()
}

/** Ge ramen `ref`. `[data-forst]` får fokus från början och trycks av Start. `tillbaka` = Esc och B. `fang` håller tabben inom ramen. */
export function useMenystyrning<T extends HTMLElement>(tillbaka?: () => void, fang = false): RefObject<T | null> {
  const ref = useRef<T>(null), bak = useRef(tillbaka)
  bak.current = tillbaka
  useEffect(() => {
    const ram = ref.current!, forr = document.activeElement as HTMLElement | null
    ram.querySelector<HTMLElement>('[data-forst]')?.focus({ preventScroll: true })
    const tangent = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape' && bak.current) {
        e.preventDefault()
        if (!e.repeat) bak.current()
        return
      }
      const at = PIL[e.key]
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
      window.removeEventListener('keydown', tangent)
      window.removeEventListener('pointerdown', pek)
      if (forr?.isConnected && forr !== document.body) forr.focus({ preventScroll: true })
    }
  }, [fang])
  return ref
}

