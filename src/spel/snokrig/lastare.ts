/**
 * Johnny och hjullastaren: två gånger per match kommer han längs gatan, svänger in med bladet nere, skjuter upp en driva mitt på fältet,
 * backar ut och kör vidare. Han bromsar för den som står framför bladet, och fysiken knuffar undan den som inte flyttar sig.
 */
import { LASTARMATT, klamp, type Fysik } from './fysik'
import { BAKAXEL } from './lastarvag'
import { STEG, type Falt, type Handelse, type LastarLage, type P2, type Spelare } from './typer'

/** Sekunder in i matchen när han börjar rulla. Drivan ligger på plats ungefär fjorton sekunder senare. */
const KOMMER = [37, 101] as const
const GATFART = 7, SVANG = 3, SKJUTER = 1.9, BACKAR = 2.3, ACC = 2.4, STANNAR = 0.7

/** En väg att köra: längden fram till varje punkt. */
const matt = (p: readonly P2[]) => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, s, langd: s[s.length - 1] } }

export function nyLastare(): LastarLage { return { ute: false, x: 0, z: 0, rikt: 0, fart: 0, blad: 0, besok: -1 } }

export function skapaLastare(falt: Falt, liv: Float32Array, L: LastarLage, ut: (h: Handelse) => void, fro: number) {
  const vagar = falt.lastarvagar.map((v) => {
    // Så långt backar han: till punkten där vägen ut börjar
    const in_ = matt(v.in_), fran = v.ut[0], d = v.in_.map((p) => Math.hypot(p[0] - fran[0], p[1] - fran[1]))
    return { in_, ut: matt(v.ut), vand: in_.s[d.indexOf(Math.min(...d))] }
  }), drivor = falt.murar.map((m, i) => ({ m, bitar: falt.bitar.filter((b) => b.mur === i) })).filter((d) => d.m.besok !== null)
  const sena = (fro % 7) - 3 // några sekunder hit eller dit från match till match
  let skede: 'borta' | 'in' | 'star' | 'bak' | 'ut' = 'borta', besok = 0, s = 0, vila = 0, lagger = false
  /** Ställer bakaxeln s meter in på vägen. Riktningen tas över en meter, så att den svänger mjukt. */
  function stall(v: ReturnType<typeof matt>) {
    const vid = (q: number): P2 => { const u = klamp(q, 0, v.langd); let i = Math.min(v.p.length - 2, Math.floor((u / v.langd) * (v.p.length - 1))); while (i > 0 && v.s[i] > u) i--; while (i < v.p.length - 2 && v.s[i + 1] < u) i++; const t = (u - v.s[i]) / (v.s[i + 1] - v.s[i]); return [v.p[i][0] + (v.p[i + 1][0] - v.p[i][0]) * t, v.p[i][1] + (v.p[i + 1][1] - v.p[i][1]) * t] }
    const a = vid(s - 0.7), b = vid(s + 0.7), q = vid(s)
    L.rikt = Math.atan2(b[0] - a[0], b[1] - a[1]); L.x = q[0] + Math.sin(L.rikt) * BAKAXEL; L.z = q[1] + Math.cos(L.rikt) * BAKAXEL
  }
  const mot = (vill: number) => { L.fart += klamp(vill - L.fart, -ACC * 2 * STEG, ACC * STEG); s += Math.abs(L.fart) * STEG * Math.sign(L.fart) }

  return {
    /** `tid` = sekunder in i matchen. Den som hinner få matchslut under ett besök får se honom köra klart. */
    steg(tid: number, spelare: readonly Spelare[], fysik: Fysik) {
      if (skede === 'borta') {
        if (besok >= vagar.length || tid < KOMMER[besok] + sena) return
        skede = 'in'; s = 0; L.fart = GATFART; L.ute = true; L.besok = besok; L.blad = 0; lagger = false
        ut({ typ: 'lastare', gor: 'kommer', besok })
      }
      const v = vagar[besok]
      if (skede === 'in') {
        const kvar = v.in_.langd - s, S = Math.sin(L.rikt), C = Math.cos(L.rikt)
        let fart = kvar < 4.5 ? SKJUTER : Math.min(GATFART, Math.sqrt(SVANG * SVANG + 2 * 1.6 * Math.max(0, kvar - 11)))
        if (kvar < 1) fart = Math.max(0.35, fart * kvar)
        for (const q of spelare) { const a = (q.x - L.x) * S + (q.z - L.z) * C - LASTARMATT.fram, b = Math.abs((q.x - L.x) * C - (q.z - L.z) * S); if (a > -1 && a < 1.1 && b < LASTARMATT.blad + 0.5) fart = Math.min(fart, 0.45) }
        mot(fart)
        L.blad = klamp((13 - kvar) / 3)
        if (kvar < 1.4) {
          if (!lagger) { lagger = true; ut({ typ: 'lastare', gor: 'lagger', besok }) }
          // Drivan växer upp framför bladet, nerifrån
          for (const d of drivor) if (d.m.besok === besok) for (const b of d.bitar) { const n = klamp((1.4 - kvar) * 1.1 - b.rad * 0.25); if (n > 0.02) liv[b.id] = Math.max(liv[b.id], n) }
        }
        if (kvar < 0.03) { for (const d of drivor) if (d.m.besok === besok) for (const b of d.bitar) if (fysik.harStod(b)) liv[b.id] = 1; skede = 'star'; vila = STANNAR; L.fart = 0 }
        stall(v.in_)
      } else if (skede === 'star') {
        L.blad = klamp(vila / STANNAR)
        if ((vila -= STEG) <= 0) skede = 'bak'
      } else if (skede === 'bak') {
        L.blad = 0
        mot(-Math.min(BACKAR, 0.4 + (s - v.vand) * 1.2)); stall(v.in_)
        if (s <= v.vand + 0.02) { skede = 'ut'; s = 0; L.fart = 0 }
      } else {
        mot(Math.min(GATFART, 1 + s * 0.8)); stall(v.ut)
        if (s > v.ut.langd - 1) { skede = 'borta'; L.ute = false; L.fart = 0; ut({ typ: 'lastare', gor: 'gar', besok }); besok++ }
      }
    },
    /** Är han på väg in över fältet, så att det är klokt att hålla sig undan? */
    get inne() { return L.ute && (skede === 'in' ? vagar[besok].in_.langd - s < 16 : skede === 'star' || skede === 'bak') }
  }
}
