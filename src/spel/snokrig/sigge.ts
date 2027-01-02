/** Sigge går ut från den västra sidan, sätter sig mitt emellan forten, tittar på alla som springer och går hem när han tröttnat. Egen slump: matchen i övrigt märker inte att han drar tal. */
import { klamp, vinkel } from './fysik'
import { franRod } from './falt'
import { STEG, type Falt, type Handelse, type P2, type SiggeLage, type Spelare } from './typer'
import { slump } from '../../varld/slump'

const GAFART = 1.3, VAND = 4.5, SITTER = [15, 25] as const

export const nySigge = (): SiggeLage => ({ x: 0, z: 0, vx: 0, vz: 0, rikt: 0, fart: 0, svang: 0, hallning: 'sta', blick: [0, 0], ute: false })

export function skapaSigge(falt: Falt, S: SiggeLage, ut: (h: Handelse) => void, fro: number) {
  const rnd = slump(fro), L = falt.langd
  /** Han kommer fram bakom bänkbordet i gräset (x -35,4 z -12,3), och går runt det. */
  const HEMMA: P2 = [-36.9, -11.5], RUNT: P2 = [-35.7, -9.2]
  const forst = 14 + rnd() * 16, tider = rnd() < 0.55 ? [forst, 78 + rnd() * 22] : [forst + rnd() * 30]
  let nr = 0, skede: 'hemma' | 'ut' | 'sitter' | 'hem' = 'hemma', vag: P2[] = [], klocka = 0, vantat = 0
  const sta = () => { S.vx = S.vz = S.fart = S.svang = 0 }
  function ga(spelare: readonly Spelare[]) {
    const m = vag[0], dx = m[0] - S.x, dz = m[1] - S.z, d = Math.hypot(dx, dz)
    // Står någon där han ska fram är det nära nog: annars går han runt den tills den flyttar sig
    if (d < (vantat < 1.2 ? 0.15 : 1.3)) { vag.shift(); return !vag.length }
    const fel = vinkel(Math.atan2(dx, dz) - S.rikt), f = Math.min(GAFART * (Math.abs(fel) > 0.9 ? 0.4 : 1), S.fart + 3 * STEG)
    // Den som springer precis framför nosen får komma förbi. Blir den stående går han runt
    const bx = Math.sin(S.rikt), bz = Math.cos(S.rikt)
    let sida = 0
    for (const s of spelare) { const a = s.x - S.x, b = s.z - S.z, e = Math.hypot(a, b); if (e < 1 && (a * bx + b * bz) / (e || 1) > 0.35) { if (vantat < 1.2) { vantat += STEG; sta(); S.hallning = 'sta'; return false } sida = a * bz - b * bx > 0 ? -1 : 1 } }
    if (!sida) vantat = Math.max(0, vantat - STEG * 0.3)
    S.svang = klamp((sida ? sida * 0.9 : fel) * 6, -VAND, VAND); S.rikt = vinkel(S.rikt + S.svang * STEG); S.fart = f
    S.vx = Math.sin(S.rikt) * f; S.vz = Math.cos(S.rikt) * f; S.x += S.vx * STEG; S.z += S.vz * STEG; S.hallning = 'ga'
    return false
  }
  return {
    /** `upptaget` = Johnny är inne på fältet: då väntar han med att gå ut. */
    steg(tid: number, spelare: readonly Spelare[], upptaget: boolean) {
      if (skede === 'hemma') {
        if (nr >= tider.length || tid < tider[nr] || upptaget) return
        nr++; skede = 'ut'; vantat = 0
        vag = [RUNT, franRod(L / 2 - 0.7 + rnd() * 1.4, -4.4 + rnd() * 0.9)]
        ;[S.x, S.z] = HEMMA; S.rikt = Math.atan2(vag[0][0] - S.x, vag[0][1] - S.z); S.ute = true
        ut({ typ: 'sigge', gor: 'kommer' })
      } else if (skede === 'sitter') {
        sta()
        let nara: Spelare | null = null, d = 9
        for (const s of spelare) { const e = Math.hypot(s.x - S.x, s.z - S.z) - Math.hypot(s.vx, s.vz); if (e < d) { d = e; nara = s } }
        const vill = nara ? klamp(vinkel(Math.atan2(nara.x - S.x, nara.z - S.z) - S.rikt), -1.2, 1.2) : 0
        S.blick[0] += (vill - S.blick[0]) * 5 * STEG; S.blick[1] = d < 3 ? 0.3 : 0.12
        if ((klocka -= STEG) <= 0) { skede = 'hem'; vantat = 0; vag = [RUNT, HEMMA]; S.hallning = 'sta'; ut({ typ: 'sigge', gor: 'gar' }) }
      } else if (ga(spelare)) {
        sta()
        if (skede === 'hem') { skede = 'hemma'; S.ute = false } else { skede = 'sitter'; klocka = SITTER[0] + rnd() * (SITTER[1] - SITTER[0]); S.hallning = 'sitt'; ut({ typ: 'sigge', gor: 'satter sig' }) }
      }
    }
  }
}
