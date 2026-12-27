/**
 * Sigge på banan. Han går över hela gatan och sätter sig gärna mitt på vägen, även när någon kommer, och han viker inte undan.
 * Ren räkning i fasta steg med egen slump: samma frö ger samma promenad, och resten av loppet märker inte att han drar tal.
 *
 *   const katt = skapaSiggerunda(bana, 'lopp', varv, rnd)
 *   katt.steg(karts, igang)      en gång per STEG, före fysiken
 *   fysik.fredad = katt.lage          fysiken håller kartarna ifrån honom, se stegFredad i fysik.ts
 *
 * I loppet kommer han ut ett par gånger, aldrig på samma varv två gånger: när den främsta är en bit bort går han ut, sitter tills alla
 * i närheten är förbi och går sedan över till andra sidan. I tidskörning sitter han vid vägkanten och tittar på, så att alla varv är
 * lika mycket värda. I fri körning strosar han längs gatan och slår sig ner där det passar.
 */
import { AXEL, vinkel } from './fysik'
import { bit, hoppVid, olikaPlan } from './vaning'
import { STEG, type Bana, type Kart, type SiggeLage, type Spellage } from './typer'

const GAFART = 1.25, STROSFART = 0.85 // m/s
const VAND = 4.5 //              rad/s
const PAUS = 190 //              meter mellan två besök i loppet, minst
const HINNER = 45 //             är den främsta närmare än så när han skulle gå ut får det vara den gången
const SITTER = [5, 30] as const // sekunder, minst och mest
const LUCKA = 56 //              så lång lucka vill han ha innan han reser sig
const VANTAR = 170 //            på spelaren väntar han lite längre
const OSEDD = 45 //              han byter plats när ingen är så här nära
export const NARA = 1.45 //      närmare en kart än så går han aldrig själv, mätt till axeln

export interface Siggerunda {
  readonly lage: SiggeLage
  steg(karts: readonly Kart[], igang: boolean): void
}

export function skapaSiggerunda(bana: Bana, lage: Spellage, varvAntal: number, rnd: () => number): Siggerunda {
  const L = bana.langd, P = { x: 0, z: 0, rikt: 0 }, Q = { s: 0, sida: 0, i: -1 }, fri = lage === 'fri'
  const varv = (d: number) => { d %= L; return d > L / 2 ? d - L : d < -L / 2 ? d + L : d }
  const S: SiggeLage = { x: 0, z: 0, vx: 0, vz: 0, rikt: 0, s: 0, sida: 0, fart: 0, svang: 0, hallning: 'sitt', blick: [0, 0], ute: false, mal: 0, besok: 0 }
  let skede: 'hemma' | 'ut' | 'sitter' | 'hem' = 'hemma', klocka = 0, tvatt = 2, still = 0, brador = false
  /** Punkterna han går genom, i sträcka och sida. */
  let vag: [number, number][] = []

  const stall = (s: number, sida: number, rikt: number) => { bana.punkt(s, sida, P); S.x = P.x; S.z = P.z; S.rikt = vinkel(rikt); S.vx = S.vz = S.fart = S.svang = 0; Q.i = bana.korsar ? bit(bana, s) : -1; var_() }
  const var_ = () => { bana.narmast(S.x, S.z, Q.i < 0 ? undefined : Q.i, Q); S.s = Q.s; S.sida = Q.sida; if (bana.korsar) S.y = bana.hojd(S.x, S.z, bana.profil(S.s)) }
  /** Vänd mot dem som kommer, lite snett. */
  const motDem = (s: number, sida: number) => bana.punkt(s, 0, P).rikt + Math.PI + 0.7 * Math.sign(sida)

  // --- Gå och se sig om ------------------------------------------------------------------------------------------------
  /** Hur nära är den närmaste karten, mätt till axlarna, om han stod i (x, z)? */
  const till = (k: Kart, x: number, z: number) => { const fx = -Math.sin(k.rikt) * AXEL, fz = -Math.cos(k.rikt) * AXEL; return Math.min(Math.hypot(k.x + fx - x, k.z + fz - z), Math.hypot(k.x - fx - x, k.z - fz - z)) }
  function stopp(karts: readonly Kart[], x: number, z: number) {
    for (const k of karts) {
      const nu = till(k, S.x, S.z), sen = till(k, x, z)
      if (nu > 9 || olikaPlan(bana, k.s, S.s, 40)) continue
      // Den som är på väg förbi får komma förbi först. En som står still går han runt, men inte in i
      const v = Math.hypot(k.vx, k.vz), kommer = v > 1 && (k.vx * (S.x - k.x) + k.vz * (S.z - k.z)) / v > -0.5
      if ((sen < NARA + 0.15 && sen < nu) || (kommer && nu < NARA + 0.4 + v * 0.35)) return true
    }
    return false
  }
  /** Ett steg mot nästa punkt. Ger true när han är framme vid den sista. */
  function ga(karts: readonly Kart[], fart: number) {
    if (!vag.length) return true
    bana.punkt(vag[0][0], vag[0][1], P)
    const dx = P.x - S.x, dz = P.z - S.z, d = Math.hypot(dx, dz), fel = vinkel(Math.atan2(-dx, -dz) - S.rikt)
    if (d < 0.22) { vag.shift(); return !vag.length }
    const vill = fart * (Math.abs(fel) > 0.9 ? 0.45 : 1), f = Math.min(vill, S.fart + 4 * STEG), x = S.x - Math.sin(S.rikt) * f * STEG, z = S.z - Math.cos(S.rikt) * f * STEG
    if (stopp(karts, x, z)) { still += STEG; sta(); S.hallning = 'sta'; return false }
    still = 0
    S.svang = Math.max(-VAND, Math.min(VAND, fel * 6))
    S.rikt = vinkel(S.rikt + S.svang * STEG)
    S.fart = f
    S.vx = -Math.sin(S.rikt) * f; S.vz = -Math.cos(S.rikt) * f
    S.x += S.vx * STEG; S.z += S.vz * STEG
    S.hallning = 'ga'
    var_()
    return false
  }
  const sta = () => { S.fart = S.svang = S.vx = S.vz = 0 }
  /** Sitter: tvättar tassen, och tittar på den som är nära. Mer än så blir det inte. */
  function sitt(karts: readonly Kart[]) {
    sta()
    let nara: Kart | null = null, d = 16
    for (const k of karts) { const e = olikaPlan(bana, k.s, S.s, 40) ? 99 : Math.hypot(k.x - S.x, k.z - S.z); if (e < d) { d = e; nara = k } if (e < 4.5 && k.snurr > 0) tvatt = 0.7 } // den som sladdar runt honom får en blick, sedan är tassen viktigare
    if ((tvatt -= STEG) < -4.5) tvatt = 2.5 + rnd() * 4
    if (nara && !(tvatt < 0 && nara.fart < 9)) {
      const fel = vinkel(Math.atan2(S.x - nara.x, S.z - nara.z) - S.rikt)
      S.blick[0] = Math.max(-1.2, Math.min(1.2, fel)); S.blick[1] = d < 6 ? 0.25 : 0.08
      S.hallning = 'sitt'
    } else { S.blick[0] = S.blick[1] = 0; S.hallning = tvatt < 0 ? 'tvatta' : 'sitt' }
  }

  // --- Loppet ----------------------------------------------------------------------------------------------------------------
  /** Nästa besök: vilken plats och hur långt från start. En av de två närmaste som ligger tillräckligt långt fram. */
  let nasta: { plats: number; strack: number; sida: number } | null = null, hemsida = rnd() < 0.5 ? 0 : 1, vid = -1
  function planera(efter: number) {
    const ut: { plats: number; strack: number }[] = []
    for (let n = Math.max(0, Math.floor(efter / L)); n < varvAntal && ut.length < 2; n++) bana.sigge.forEach((p, plats) => { const strack = n * L + p.s; if (ut.length < 2 && n >= p.fran && strack >= efter) ut.push({ plats, strack }) })
    const v = ut[Math.floor(rnd() * ut.length)]
    // Lite olika från gång till gång, men alltid så att det är lika lätt att komma förbi på båda sidor
    nasta = v ? { ...v, sida: -0.4 + rnd() * 0.5 } : null
  }
  /** Sätter honom vid vägkanten där han går ut nästa gång. */
  function hem() {
    if (!nasta || nasta.plats === vid) return
    vid = nasta.plats
    const p = bana.sigge[vid]
    stall(p.s + 1.5, p.hem[hemsida], motDem(p.s, p.hem[hemsida]))
  }
  function stegLopp(karts: readonly Kart[], igang: boolean) {
    // Avståndet till den främsta som har honom framför sig, och till den närmaste åt båda håll
    let framst = Infinity, bakom = Infinity, nara = Infinity, jag = Infinity
    for (const k of karts) {
      const d = varv(S.s - k.s), e = d < -1.5 ? d + L : d
      nara = Math.min(nara, Math.abs(d))
      bakom = Math.min(bakom, e)
      if (nasta && k.mal === null) { framst = Math.min(framst, nasta.strack - k.strack); if (k.manniska) jag = nasta.strack - k.strack }
    }
    if (skede === 'hemma') {
      sitt(karts)
      if (!nasta || !igang) return
      const p = bana.sigge[nasta.plats]
      if (vid !== nasta.plats) {
        let dar = Infinity
        for (const k of karts) dar = Math.min(dar, Math.abs(varv(p.s - k.s)))
        if (nara > OSEDD && dar > OSEDD) hem()
      } else if (framst <= p.varning && framst >= HINNER && bakom >= HINNER - 8) {
        const mot = Math.sign(S.sida)
        skede = 'ut'; klocka = 0; still = 0
        S.ute = true; S.mal = nasta.sida; S.besok++
        // Ut lite bortom platsen, och de sista stegen mot dem som kommer: då sitter han med ansiktet mot dem
        vag = [[nasta.strack + 1.3, nasta.sida + mot * 0.7], [nasta.strack + 0.8, nasta.sida], [nasta.strack, nasta.sida]]
      }
      if (framst < HINNER && skede === 'hemma') planera(nasta.strack + 1)
    } else if (skede === 'ut') {
      if (ga(karts, GAFART) || still > 2.5) { skede = 'sitter'; klocka = 0; tvatt = 1.5; S.mal = S.sida; S.blick[0] = S.blick[1] = 0 }
    } else if (skede === 'sitter') {
      sitt(karts)
      klocka += STEG
      const vantar = jag > -3 && jag < VANTAR && klocka < SITTER[1]
      if (klocka > SITTER[0] && !vantar && bakom > LUCKA - Math.max(0, klocka - SITTER[1]) * 0.6) {
        skede = 'hem'
        hemsida = 1 - hemsida
        S.mal = bana.sigge[vid].hem[hemsida]
        vag = [[S.s + 1.5, S.mal]]
        planera((nasta?.strack ?? 0) + PAUS)
      }
    } else if (ga(karts, GAFART)) { skede = 'hemma'; S.ute = false; tvatt = 1 } else if (Math.abs(S.sida) > 3.2) S.ute = false
  }

  // --- Fri körning --------------------------------------------------------------------------------------------------------------
  /** Är det fritt för en katt hela vägen dit? */
  function fritt(s: number, sida: number) {
    if (hoppVid(bana, s)) return false
    const a = bana.punkt(s, sida), n = Math.ceil(Math.hypot(a.x - S.x, a.z - S.z) / 0.5)
    for (let i = 1; i <= n; i++) {
      const x = S.x + ((a.x - S.x) * i) / n, z = S.z + ((a.z - S.z) * i) / n, { vaggar, stolpar } = bana.nara(x, z, 1)
      for (const o of stolpar) if (Math.hypot(o.x - x, o.z - z) < o.r + 0.5) return false
      for (const w of vaggar) { const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(x - w.a[0] - ex * t, z - w.a[1] - ez * t) < 0.9) return false }
      for (const r of bana.ramper) if (Math.hypot(r.x - x, r.z - z) < (r.slag === 'stor' ? r.langd : 2.6)) return false
      for (const p of bana.paket) if (Math.hypot(p.x - x, p.z - z) < 0.9) return false
      for (const l of bana.losa) if (Math.hypot(l.x - x, l.z - z) < 0.7) return false
    }
    return true
  }
  function strosa() {
    for (let i = 0; i < 14; i++) {
      // Mest framåt längs slingan, mest på asfalten, och ibland en sväng ut till kanten
      const s = S.s + (rnd() < 0.8 ? 1 : -1) * (4 + rnd() * 8), sida = (rnd() * 2 - 1) * (rnd() < 0.2 ? 3.6 : 1.8)
      if (fritt(s, sida)) { vag = [[s, sida]]; return true }
    }
    return false
  }
  function stegFri(karts: readonly Kart[]) {
    S.ute = Math.abs(S.sida) < 3.2
    klocka -= STEG
    const k = karts[0], d = Math.hypot(k.x - S.x, k.z - S.z), kommer = k.fart > 3 && d < 32 && Math.abs(varv(S.s - k.s)) < 32 && varv(S.s - k.s) > 0
    // Kommer det någon när han är mitt på vägen sätter han sig hellre än skyndar på
    if (kommer && !brador) { brador = true; if (skede === 'ut' && Math.abs(S.sida) < 2 && rnd() < 0.7) { skede = 'sitter'; klocka = 7 + rnd() * 8; tvatt = 2 } } else if (!kommer && d > 40) brador = false
    if (skede === 'sitter') { sitt(karts); if (klocka <= 0 && d > 6) { if (strosa()) { skede = 'ut'; S.besok++ } else klocka = 3 } } else if (ga(karts, STROSFART) || still > 3) { skede = 'sitter'; klocka = 6 + rnd() * 12; tvatt = 1 + rnd() * 2; still = 0 }
    S.mal = S.sida
  }

  if (fri) {
    // En bit upp på gatan, så att man hinner se honom innan man är framme
    const s = bana.siggefri ?? 34
    stall(s, 0, motDem(s, 1))
    skede = 'sitter'; klocka = 9; S.ute = true; S.besok = 1
  } else {
    planera(0)
    if (lage === 'tid') { nasta = null; const p = bana.sigge[0]; if (p) stall(p.s, p.hem[0], motDem(p.s, p.hem[0])) } else hem()
  }

  return {
    lage: S,
    steg(karts, igang) { if (fri) stegFri(karts); else stegLopp(karts, igang) }
  }
}
