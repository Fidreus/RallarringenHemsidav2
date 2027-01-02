/**
 * Datorspelarna. De ska kännas som en grupp som leker: en håller fortet, ett par springer mellan skydden, någon får för sig att ta flaggan.
 *
 * Tre lager. Laget (`led`, ett par gånger i sekunden) delar ut roller. Huvudet (`tank`, tio gånger i sekunden) väljer plats, mål och vad man gör just nu:
 * gömma sig, titta upp, ladda, krama bollar, laga. Kroppen (`kropp`, varje steg) går dit och vänder sig, och lämnar samma slags styrning som en människa ger.
 * De fuskar inte: de laddar lika länge, siktar med samma båge och ser bara det som inte är gömt. Hur duktiga de är är ett enda tal, 0 till 1.
 */
import { LADDTID, NARA, brost, fartTill, flyg, kastfart, kastvinkel, klamp, laddningFor, lerp, lutMot, traffbar, vinkel, type Fysik, type Punkt } from './fysik'
import { franRod } from './falt'
import { skapaSokvag } from './sokvag'
import { LAGSTORLEK, MATT, MEST_BOLLAR, STEG, type LagId, type Match, type P2, type Spelare, type Styrning, type Svarighet } from './typer'
import { slump } from '../../varld/slump'

/**
 * Hur duktiga kompisarna och motståndarna är. En människa som siktar hyfsat är bättre än en datorspelare, så motståndarna får ta igen det:
 * på lugn räcker kompisarna nästan till själva, på vild måste man bära en stor del. Spelar datorn alla är lagen lika på lagom.
 */
const DUKTIG: Record<Svarighet, readonly [egna: number, andra: number]> = { lugn: [0.36, 0.22], lagom: [0.45, 0.57], vild: [0.45, 1] }, LIKA = 0.5
/** Så gärna väljer motståndarna någon annan än den som spelar. */
const SKONA: Record<Svarighet, number> = { lugn: 1.2, lagom: 0.6, vild: -1.2 }
const TANKTID = 0.1, LEDTID = 0.5

type Roll = 'vakt' | 'fram' | 'flagga' | 'jaga'
type Lage = 'ga' | 'gom' | 'titta' | 'ladda' | 'fyll' | 'laga'
interface Plats { x: number; z: number; mur: number; fram: number; /** Bitarna i muren framför, minst rad 1. */ skydd: number[] }
interface Hjarna {
  roll: Roll; rolltid: number
  plats: Plats | null; kvar: number // kast kvar innan hen byter plats
  lage: Lage; klocka: number
  mal: number; forra: number
  /** Felet i kastet som laddas: sidled i radianer och hur mycket för långt. */
  felV: number; felD: number
  rikt: number; lut: number; spann: number
  dit: P2 | null; vag: P2[] | null; vagtid: number; vagmal: P2
  /** Sekunder kvar som hen duckar, eller kliver undan åt (ux, uz). */
  ducka: number; undan: number; ux: number; uz: number
  fx: number; fz: number; fasttid: number; fast: number; vrid: number
  mod: number; till: number
  /** Så länge har hen stått mitt i bilden för den som spelar. */
  skym: number
}

export function skapaDator(m: Match, o: { fysik: Fysik; johnny: { readonly inne: boolean }; alla: boolean }) {
  const { fysik } = o, { falt, spelare, liv } = m, rnd = slump(m.val.fro + 77), L = falt.langd, vag = skapaSokvag(falt, fysik)
  /** Ungefär normalfördelat, -2 till 2. */
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.732
  const styr: Styrning[] = spelare.map((s) => ({ gaX: 0, gaZ: 0, rikt: s.rikt, lut: 0, kasta: false, huk: false, gor: false }))
  const duktig = spelare.map((s) => klamp((o.alla && m.val.svarighet === 'lagom' ? LIKA : DUKTIG[m.val.svarighet][s.lag]) + (rnd() - 0.5) * 0.12, 0.05, 1))
  const H: Hjarna[] = spelare.map((s) => ({
    roll: 'fram', rolltid: 0, plats: null, kvar: 2, lage: 'gom', klocka: 0.3 + rnd() * 0.8, mal: -1, forra: -1, felV: 0, felD: 0, rikt: s.rikt, lut: 0, spann: 0.5,
    dit: null, vag: null, vagtid: 0, vagmal: [0, 0], ducka: 0, undan: 0, ux: 0, uz: 0, fx: s.x, fz: s.z, fasttid: 0.5, fast: 0, vrid: 0, mod: 0.25 + rnd() * 0.7, till: 0, skym: 0
  }))
  const bedomda = new Set<number>()
  /** Lagets egen klocka för nästa försök på flaggan. */
  const flaggvila: [number, number] = [30 + rnd() * 50, 30 + rnd() * 50]

  // --- Platserna ------------------------------------------------------------------------------------------------------------------
  const skydd = (nr: number, x: number, z: number, bred = 0.42) => falt.bitar.filter((b) => { if (b.mur !== nr || b.rad < 1) return false; const r = falt.murar[nr].lag === null ? falt.murar[nr].rikt : b.rikt; return Math.abs((b.x - x) * Math.cos(r) - (b.z - z) * Math.sin(r)) < bred }).map((b) => b.id)
  /** Hur högt det är framför platsen: 0 = öppet, 1 = en hukande syns inte. */
  const skyddad = (p: Plats) => { let t = 0; for (const i of p.skydd) if (liv[i] > 0) t = Math.max(t, falt.bitar[i].y + falt.bitar[i].h / 2); return klamp((t - 0.45) / 0.5) }
  const framI = (lag: LagId, x: number, z: number) => (lag ? L - vag.fram(x, z) : vag.fram(x, z))
  const platser = falt.baser.map((b): { fort: Plats[]; ute: Plats[] } => {
    const ut: { fort: Plats[]; ute: Plats[] } = { fort: [], ute: [] }
    falt.murar.forEach((q, mur) => {
      if (q.lag === b.lag) for (const a of [-1, -0.5, 0, 0.5, 1]) { const x = b.x + Math.sin(b.rikt + a) * 1.66, z = b.z + Math.cos(b.rikt + a) * 1.66; ut.fort.push({ x, z, mur, fram: framI(b.lag, x, z), skydd: falt.bitar.filter((c) => c.mur === mur && c.rad > 0 && Math.abs(vinkel(Math.atan2(c.x - b.x, c.z - b.z) - b.rikt - a)) < 0.2).map((c) => c.id) }) }
      if (q.lag !== null) return
      // Båda sidorna av varje skydd: den som vetter hemåt
      const S = Math.sin(q.rikt), C = Math.cos(q.rikt), sida = S * Math.sin(b.rikt) + C * Math.cos(b.rikt) > 0 ? -1 : 1, d = q.slag === 'driva' ? 0.92 : 0.68
      for (const t of [-0.45, 0.45]) { const x = q.x + S * d * sida - C * t, z = q.z + C * d * sida + S * t; ut.ute.push({ x, z, mur, fram: framI(b.lag, x, z), skydd: skydd(mur, x, z) }) }
    })
    return ut
  })
  /** Står hen där mitt framför den i laget som spelar, så att ryggen täcker det som siktas på? Bilden ses snett över högra axeln, därför mer åt det hållet. */
  const jag = spelare.find((s) => s.manniska)
  const skymmer = (s: Spelare, x: number, z: number) => {
    if (!jag || s === jag || s.lag !== jag.lag || jag.nersnoad) return false
    const dx = x - jag.x, dz = z - jag.z, S = Math.sin(jag.rikt), C = Math.cos(jag.rikt), fram = dx * S + dz * C, hoger = dz * S - dx * C
    return fram > -2 && fram < 4.5 && Math.abs(hoger - 0.72 + fram * 0.055) < 0.65
  }
  const uppe = (p: Plats) => p.mur < 0 || falt.murar[p.mur].besok === null || p.skydd.some((i) => liv[i] > 0)
  function valjPlats(s: Spelare, h: Hjarna) {
    const p = platser[s.lag], vakt = h.roll === 'vakt', vill = lerp(0.18, 0.62, h.mod) * L
    let bast: Plats | null = null, varde = -1e9
    const prova = (q: Plats, extra = 0) => {
      if (!uppe(q) || !vag.oppet(q.x, q.z)) return
      let v = extra + skyddad(q) * (vakt ? 2 : 3) - Math.hypot(q.x - s.x, q.z - s.z) * 0.16 + rnd() * 1.6
      if (!vakt) v -= Math.abs(q.fram - vill) * 0.45
      if (q === h.plats) v -= 1.2
      if (skymmer(s, q.x, q.z)) v -= 5
      for (const k of spelare) {
        if (k === s || k.nersnoad) continue
        // Inte där en kompis redan står eller är på väg, och inte på andra sidan samma mur som en motståndare
        const egen = k.lag === s.lag, t = egen && !k.manniska ? (H[k.id].plats ?? k) : k, d = Math.hypot(t.x - q.x, t.z - q.z)
        if (egen ? d < 0.8 : d < 5) v -= egen ? 4 : (5 - d) * 1.2
      }
      if (v > varde) { varde = v; bast = q }
    }
    for (const q of p.fort) prova(q, vakt ? 2 : -2)
    if (!vakt) {
      for (const q of p.ute) prova(q)
      // Ibland bara ut på det öppna en stund
      for (let i = 0; i < 2; i++) { const f = vill + (rnd() - 0.5) * 4, [x, z] = franRod(s.lag ? L - f : f, -5 + rnd() * 10); prova({ x, z, mur: -1, fram: f, skydd: [] }, 0.3 + h.mod) }
    }
    h.plats = bast; h.kvar = vakt ? 3 + Math.floor(rnd() * 4) : 1 + Math.floor(rnd() * 3); h.till = vakt ? 9 + rnd() * 8 : 4 + rnd() * 5
    h.dit = bast ? [(bast as Plats).x, (bast as Plats).z] : null; h.lage = 'ga'; h.vag = null
  }

  // --- Laget ----------------------------------------------------------------------------------------------------------------------------
  function roll(h: Hjarna, r: Roll) { if (h.roll === r) return; h.roll = r; h.rolltid = 0; h.plats = null; h.vag = null; h.dit = null; if (h.lage !== 'ladda') h.lage = 'ga' }
  function led(lag: LagId, styrda: (id: number) => boolean) {
    const egna = spelare.filter((s) => s.lag === lag && styrda(s.id)), pigga = egna.filter((s) => !s.nersnoad), var_ = m.flaggor[lag], deras = m.flaggor[1 - lag], b = falt.baser[lag]
    const nara = (l: Spelare[], x: number, z: number) => [...l].sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z))
    for (const s of egna) H[s.id].rolltid += LEDTID
    flaggvila[lag] -= LEDTID
    // Någon har vår flagga, eller så ligger den ute: de närmaste springer
    const jagar = var_.hemma ? [] : nara(pigga.filter((s) => s.bar === null), var_.x, var_.z).slice(0, var_.bars === null ? 1 : 2)
    for (const s of egna) { const h = H[s.id]; if (jagar.includes(s)) roll(h, 'jaga'); else if (h.roll === 'jaga') roll(h, 'fram') }
    // Flaggan: en i taget, den som är utvilad och redan en bit fram
    const springer = egna.find((s) => H[s.id].roll === 'flagga')
    if (springer && (springer.nersnoad || deras.bars !== null || H[springer.id].rolltid > 16)) roll(H[springer.id], 'fram')
    else if (!springer && flaggvila[lag] <= 0 && deras.bars === null) {
      const vakna = spelare.filter((s) => s.lag !== lag && !s.nersnoad && Math.hypot(s.x - deras.x, s.z - deras.z) < 5).length, kan = nara(pigga.filter((s) => s.sno < 2 && !jagar.includes(s)), deras.x, deras.z)
      if (kan.length && pigga.length > 1 && vakna < 1 + Math.floor(rnd() * 3)) { roll(H[kan[0].id], 'flagga'); flaggvila[lag] = 62 + rnd() * 40 }
      else flaggvila[lag] = 1.5 + rnd() * 2
    }
    // Någon håller fortet. Står den som spelar där räcker det med en till ibland
    const lediga = pigga.filter((s) => H[s.id].roll === 'vakt' || H[s.id].roll === 'fram'), vakter = lediga.filter((s) => H[s.id].roll === 'vakt'), vill = Math.min(lediga.length, lediga.length > 2 && m.tid % 60 > 34 ? 2 : 1)
    if (vakter.length < vill) { const n = nara(lediga.filter((s) => H[s.id].roll === 'fram'), b.x, b.z)[0]; if (n) roll(H[n.id], 'vakt') }
    else if (vakter.length > vill || (vakter.length && H[vakter[0].id].rolltid > 30 + H[vakter[0].id].mod * 20)) { const v = vakter[0]; roll(H[v.id], 'fram'); H[v.id].mod = 0.25 + rnd() * 0.7 }
  }

  // --- Sikta --------------------------------------------------------------------------------------------------------------------------------
  const P: Punkt = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }
  const LUTAR = [-0.1, 0.02, 0.15, 0.32, 0.55, 0.8]
  /** Räknar ut riktning, lutning och laddning mot målet. Svarar om bollen kommer fram utan att ta i något. `igen` = följ bara med målet, samma lutning som förut. */
  function sikta(s: Spelare, h: Hjarna, mal: Spelare, hogst = LUTAR.length, igen = false) {
    const sk = duktig[s.id], y = brost(mal.huk > 0.5 ? 1 : 0)
    let d = Math.hypot(mal.x - s.x, mal.z - s.z)
    // Var är målet när bollen är framme? De minst duktiga siktar mest där det är nu
    const t = (d / 13 + Math.max(0, klamp((d - 4) / 14) * LADDTID - s.spann * LADDTID)) * lerp(0.35, 0.95, sk), x = mal.x + mal.vx * t, z = mal.z + mal.vz * t
    d = Math.hypot(x - s.x, z - s.z)
    const r0 = Math.atan2(x - s.x, z - s.z) + Math.asin(klamp(MATT.hand.hoger / Math.max(0.6, d), 0, 0.5)), e = Math.max(0.5, d - MATT.hand.fram)
    let fri = false
    // Alldeles intill: rakt på, annars går det över huvudet
    for (let i = !igen && e < NARA - 1 ? -1 : 0; i < hogst; i++) {
      const rak = i < 0, lut = igen ? h.lut : rak ? lutMot(e, y) : LUTAR[i], v = rak ? 0 : fartTill(e, y, kastvinkel(lut)), sp = rak ? 0 : v > 0 ? laddningFor(v, lut) : 2
      if (igen) { if (sp <= 1) h.spann = Math.max(0, sp); h.rikt = r0; return true }
      if (sp > 1) continue
      h.lut = lut; h.spann = Math.max(0, sp); h.rikt = r0
      if (sp < 0 && i < hogst - 1 && v < kastfart(0, lut) * 0.8) continue
      // Provkasta i huvudet
      const a = kastvinkel(lut), S = Math.sin(r0), C = Math.cos(r0), f = kastfart(h.spann, lut)
      P.x = s.x + S * MATT.hand.fram - C * MATT.hand.hoger; P.z = s.z + C * MATT.hand.fram + S * MATT.hand.hoger; P.y = MATT.hand.upp; P.vx = S * Math.cos(a) * f; P.vz = C * Math.cos(a) * f; P.vy = Math.sin(a) * f
      fri = true
      for (let n = 0; n < 150; n++) {
        const px = P.x, py = P.y, pz = P.z
        flyg(P)
        if (Math.hypot(P.x - x, P.z - z) < 0.5 && P.y < 2) break
        if (fysik.svep(px, py, pz, P.x - px, P.y - py, P.z - pz)) { fri = false; break }
        if (spelare.some((k) => k !== s && k.lag === s.lag && n > 9 && fysik.motSpelare(k, px, py, pz, P.x - px, P.y - py, P.z - pz) < 2)) { fri = false; break }
      }
      if (fri) break
    }
    return fri
  }
  /** Väljer någon att kasta på. Alla ska få vara med: den som redan har flera på sig väljs mindre gärna. */
  function valjMal(s: Spelare, h: Hjarna, langst: number) {
    let bast: Spelare | null = null, varde = -1e9
    for (const q of spelare) {
      if (q.lag === s.lag || q.nersnoad || q.fredad > 0.8) continue
      const d = Math.hypot(q.x - s.x, q.z - s.z)
      if (d > langst) continue
      let v = -d * 0.28 + rnd() * 2.4 + (q.bar !== null ? 9 : 0) + (q.huk < 0.4 ? 1.6 : 0) - (q.id === h.forra ? 0.6 : 0) - (q.manniska ? SKONA[m.val.svarighet] : 0)
      for (const k of spelare) if (k !== s && k.lag === s.lag && H[k.id].mal === q.id && (H[k.id].lage === 'ladda' || H[k.id].lage === 'titta')) v -= 2.2
      // Den som är gömd syns inte
      if (q.huk > 0.6 && H[q.id].plats && !q.manniska && skyddad(H[q.id].plats!) > 0.6) v -= 2
      if (v > varde) { varde = v; bast = q }
    }
    return bast as Spelare | null
  }
  function borja(s: Spelare, h: Hjarna, mal: Spelare) {
    const sk = duktig[s.id], d = Math.hypot(mal.x - s.x, mal.z - s.z)
    h.forra = h.mal = mal.id; h.lage = 'ladda'; h.klocka = 2
    h.felV = gauss() * lerp(0.26, 0.055, sk) * klamp(0.65 + d / 20, 0.8, 1.3); h.felD = gauss() * lerp(0.31, 0.07, sk)
  }

  // --- Huvudet -----------------------------------------------------------------------------------------------------------------------------------
  function tank(s: Spelare) {
    const h = H[s.id], sk = duktig[s.id], b = falt.baser[s.lag]
    h.klocka -= TANKTID; h.vagtid -= TANKTID; h.till -= TANKTID
    if (s.nersnoad) {
      // Hem till bordet, på sidan in mot fortets mitt
      const a = Math.atan2(b.x - b.varm[0], b.z - b.varm[1]) + ((s.id % LAGSTORLEK) - 1.5) * 0.75
      h.lage = 'ga'; h.mal = -1; h.dit = [b.varm[0] + Math.sin(a) * 0.95, b.varm[1] + Math.cos(a) * 0.95]; h.plats = null; h.ducka = 0
      if (h.roll !== 'fram') roll(h, 'fram')
      return gaDit(s, h)
    }
    passa(s, h, sk)
    if (h.lage === 'ladda') {
      const mal = spelare[h.mal]
      // Målet försvann: kasta ändå, det är redan laddat
      if (mal && !mal.nersnoad) sikta(s, h, mal, 1, true)
      return
    }
    if (s.bar !== null) { h.lage = 'ga'; h.dit = [b.x, b.z]; h.plats = null; return gaDit(s, h, true) }
    if (h.roll === 'flagga') { const f = m.flaggor[1 - s.lag]; h.lage = 'ga'; h.dit = [f.x, f.z]; return gaDit(s, h, true) }
    if (h.roll === 'jaga') {
      const f = m.flaggor[s.lag], r = f.bars === null ? null : spelare[f.bars]
      if (s.bollar === 0 && r && s.gor === null) { h.lage = 'fyll'; h.till = 1.6 }
      if (h.lage === 'fyll') { if (s.bollar >= 2 || h.till <= 0 || !r) h.lage = 'ga'; else return }
      h.lage = 'ga'
      if (!r) { h.dit = [f.x, f.z]; return gaDit(s, h) }
      // Skär av vägen hem för den som bär den
      const g = falt.baser[r.lag], d = Math.hypot(r.x - s.x, r.z - s.z), l = Math.hypot(g.x - r.x, g.z - r.z) || 1, fore = Math.min(d * 0.55, l * 0.8)
      h.dit = [r.x + ((g.x - r.x) / l) * fore, r.z + ((g.z - r.z) / l) * fore]
      if (d < 9.5 && s.bollar && h.klocka < 0 && traffbar(r)) { h.klocka = 0.3; if (sikta(s, h, r, 4)) return borja(s, h, r) }
      return gaDit(s, h)
    }
    // Vakt eller på väg fram: från skydd till skydd
    h.skym = skymmer(s, s.x, s.z) && h.lage !== 'ga' ? h.skym + TANKTID : 0
    if (h.skym > 0.8) { h.skym = 0; valjPlats(s, h) }
    if (!h.plats || (h.lage !== 'ga' && h.lage !== 'fyll' && (h.kvar <= 0 || h.till <= 0))) { valjPlats(s, h); if (!h.plats) { h.lage = 'gom'; return } }
    if (h.roll === 'fram' && h.till > 0.6 && h.lage === 'gom' && spelare.some((q) => q.lag !== s.lag && !q.nersnoad && Math.hypot(q.x - s.x, q.z - s.z) < 3.2)) h.till = 0.6 // för nära: kasta en gång till och flytta på sig
    const p = h.plats!, framme = Math.hypot(s.x - p.x, s.z - p.z) < 0.32, bra = skyddad(p)
    if (h.lage === 'ga') {
      if (!framme) {
        // På språng ut i det öppna: ibland ett kast i farten mot någon som inte är gömd
        if (s.bollar > 1 && h.klocka < 0 && p.mur < 0) { h.klocka = 0.8 + rnd(); const q = valjMal(s, h, 11); if (q && q.huk < 0.5 && rnd() < 0.5 && sikta(s, h, q, 4)) return borja(s, h, q) }
        return gaDit(s, h)
      }
      h.lage = s.bollar < 2 ? 'fyll' : 'gom'; h.klocka = 0.2 + rnd() * 0.7; h.dit = [p.x, p.z]
    }
    gaDit(s, h)
    if (h.lage === 'fyll') {
      if (s.bollar >= MEST_BOLLAR || (s.bollar >= 3 && h.klocka < 0 && rnd() < 0.12)) { h.lage = 'gom'; h.klocka = 0.2 + rnd() * 0.5 }
      return
    }
    if (h.lage === 'laga') { if (m.kanGora(s.id) !== 'mur' || h.klocka < 0) { h.lage = 'gom'; h.klocka = 0.3 } return }
    if (h.klocka > 0 || h.ducka > 0) return
    if (h.lage === 'gom') {
      if (s.bollar <= (rnd() < 0.3 ? 2 : 0)) { h.lage = 'fyll'; h.klocka = 1; return }
      if (s.bollar === MEST_BOLLAR && m.kanGora(s.id) === 'mur' && rnd() < (h.roll === 'vakt' ? 0.6 : 0.25)) { h.lage = 'laga'; h.klocka = 1.5 + rnd() * 3; return }
      h.lage = 'titta'; h.klocka = lerp(0.75, 0.3, sk) + rnd() * 0.5
      const q = valjMal(s, h, 18)
      h.mal = q ? q.id : -1
      return
    }
    // Uppe och tittar: kasta, eller ner igen
    const mal = h.mal >= 0 && !spelare[h.mal].nersnoad ? spelare[h.mal] : valjMal(s, h, 18)
    const fri = mal ? sikta(s, h, mal) : false
    if (mal && s.bollar && (fri || (h.spann <= 1 && rnd() < 0.25))) { h.kvar--; return borja(s, h, mal) }
    h.mal = -1; h.lage = 'gom'; h.klocka = (bra > 0.5 ? 0.6 + rnd() * 1.6 : 0.2 + rnd() * 0.5) * lerp(1.3, 0.75, sk)
    if (!mal || rnd() < 0.3) h.kvar--
  }
  /** Ser bollar på väg, och hinner ibland ducka eller ta ett kliv åt sidan. */
  function passa(s: Spelare, h: Hjarna, sk: number) {
    for (const q of m.bollar) {
      if (spelare[q.av].lag === s.lag) continue
      const vx = q.vx - s.vx, vz = q.vz - s.vz, x = s.x - q.x, z = s.z - q.z, v2 = vx * vx + vz * vz, t = (x * vx + z * vz) / v2, n = q.id * 8 + s.id
      if (t < 0.12 || t > 0.7 || Math.abs(x * vz - z * vx) / Math.sqrt(v2) > 0.6 || bedomda.has(n)) continue
      bedomda.add(n)
      if (rnd() > lerp(0.2, 0.9, sk)) continue
      const y = q.y + q.vy * t - 4.9 * t * t
      if (y > 1.1 && h.lage !== 'ladda') h.ducka = t + 0.15
      else if (y > 0) { const v = Math.sqrt(v2), sida = x * vz - z * vx > 0 ? 1 : -1; h.undan = 0.15 + rnd() * 0.2; h.ux = (vz / v) * sida; h.uz = (-vx / v) * sida }
    }
    if (bedomda.size > 4000) bedomda.clear()
    // Någon drar armen bakåt och siktar hitåt: ner bakom muren, eller ett par steg åt sidan
    if (h.ducka > 0 || h.undan > 0 || h.lage === 'ladda' || h.lage === 'fyll') return
    for (const q of spelare) {
      if (q.lag === s.lag || q.spann < 0.25) continue
      const dx = s.x - q.x, dz = s.z - q.z, d = Math.hypot(dx, dz)
      if (d > 17 || Math.abs(vinkel(Math.atan2(dx, dz) - q.rikt)) * d > 0.9 || rnd() > sk * sk * 0.42) continue
      if (h.lage !== 'ga' && h.plats && skyddad(h.plats) > 0.5) h.ducka = 0.5 + rnd() * 0.4
      else { const t = rnd() < 0.5 ? 1 : -1; h.undan = 0.25 + rnd() * 0.25; h.ux = (dz / d) * t; h.uz = (-dx / d) * t }
      return
    }
  }
  /** Ser till att det finns en väg dit hen ska. `smyg` = tar hellre en omväg än springer rakt förbi motståndarna. */
  function gaDit(s: Spelare, h: Hjarna, smyg = false) {
    if (!h.dit) return
    if (h.vag && h.vagtid > 0 && Math.hypot(h.dit[0] - h.vagmal[0], h.dit[1] - h.vagmal[1]) < 0.5) return
    if (Math.hypot(h.dit[0] - s.x, h.dit[1] - s.z) < 0.2) { h.vag = null; return }
    const faror = smyg ? spelare.filter((q) => q.lag !== s.lag && !q.nersnoad) : []
    h.vag = vag.sok(s.x, s.z, h.dit[0], h.dit[1], smyg ? (x, z) => { let f = 0; for (const q of faror) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < 20) f += 2.2 * (1 - d / 20) } return f } : undefined)
    h.vagmal = h.dit; h.vagtid = smyg ? 0.9 : 1.6 + rnd() * 0.5
  }

  // --- Kroppen --------------------------------------------------------------------------------------------------------------------------------------
  function kropp(s: Spelare) {
    const h = H[s.id], q = styr[s.id], sk = duktig[s.id]
    h.ducka -= STEG
    let x = 0, z = 0, fart = 1, kvar = 0
    if (h.vag && h.vag.length) {
      const p = h.vag[0], dx = p[0] - s.x, dz = p[1] - s.z, d = Math.hypot(dx, dz)
      if (d < (h.vag.length > 1 ? 0.3 : 0.08)) h.vag.shift()
      else { x = dx / d; z = dz / d; kvar = h.vag.length > 1 ? 9 : d; fart = h.vag.length > 1 ? 1 : klamp(d * 2.2, 0.15, 1) }
    }
    // Runt kompisar, Sigge och varandra: alltid åt höger om den man möter
    const rund = (ox: number, oz: number, r: number) => {
      const dx = ox - s.x, dz = oz - s.z, d = Math.hypot(dx, dz)
      if (d > r || d < 1e-3 || (x * dx + z * dz) / d < 0.3) return
      const k = 1.3 * (1 - d / r); x += (-dz / d) * k; z += (dx / d) * k
    }
    if (x || z) {
      for (const k of spelare) if (k !== s) rund(k.x, k.z, 1.15)
      if (m.sigge.ute) rund(m.sigge.x, m.sigge.z, 1.3)
      if (h.vrid) { const c = Math.cos(h.vrid), i = Math.sin(h.vrid); [x, z] = [x * c - z * i, x * i + z * c]; h.vrid = Math.abs(h.vrid) < 0.05 ? 0 : h.vrid * 0.985 }
      const l = Math.hypot(x, z) || 1; x /= l; z /= l
    }
    if ((h.undan -= STEG) > 0 && h.lage !== 'fyll') { x = h.ux; z = h.uz; fart = 0.9 }
    // Hjullastaren: ut åt sidan, bort från vägen framför bladet
    if (m.lastare.ute && o.johnny.inne) {
      const S = Math.sin(m.lastare.rikt), C = Math.cos(m.lastare.rikt), dx = s.x - m.lastare.x, dz = s.z - m.lastare.z, a = dx * S + dz * C, b = dx * C - dz * S
      if (a > -5 && a < 8 && Math.abs(b) < 2.9) { const t = b < 0 ? -1 : 1; x = C * t; z = -S * t; fart = 1; h.vag = null }
    }
    const ror = Math.hypot(x, z) > 0.1
    // Blicken: mot målet när hen ska kasta, dit hen springer annars, och mot motståndarna bakom muren
    let vill: number
    if (h.lage === 'ladda') vill = h.rikt + h.felV
    else if (h.lage === 'titta' && h.mal >= 0) vill = Math.atan2(spelare[h.mal].x - s.x, spelare[h.mal].z - s.z)
    else if (ror && kvar > 0.6) vill = Math.atan2(x, z)
    else vill = falt.baser[s.lag].rikt + 0.25 * Math.sin(m.tid * 0.7 + s.id * 2)
    const fel = vinkel(vill - q.rikt), mest = lerp(4.5, 8, sk) * STEG
    q.rikt = vinkel(q.rikt + klamp(fel * 0.25, -mest, mest)); q.lut = h.lage === 'ladda' ? h.lut : 0
    const a = vinkel(Math.atan2(x, z) - q.rikt)
    q.gaZ = ror ? Math.cos(a) * fart : 0; q.gaX = ror ? -Math.sin(a) * fart : 0
    // Händerna
    q.kasta = false
    if (h.lage === 'ladda') {
      const vant = klamp(h.spann + h.felD * Math.max(0.35, h.spann), 0.02, 1)
      if (s.spann > 0 && s.spann >= vant && Math.abs(fel) < 0.06) { h.lage = 'gom'; h.mal = -1; h.klocka = h.plats && skyddad(h.plats) > 0.5 && rnd() < 0.7 ? 0.7 + rnd() * lerp(2.2, 1.1, sk) : 0.15 + rnd() * 0.6 }
      else if ((h.klocka -= STEG) < -1 || s.bollar === 0) h.lage = 'gom'
      else q.kasta = true
    }
    const still = !ror || kvar < 0.35
    q.gor = (h.lage === 'fyll' || h.lage === 'laga') && still
    q.huk = h.ducka > 0 || (still && (h.lage === 'gom' || h.lage === 'fyll' || h.lage === 'laga') && h.plats !== null && h.plats.mur >= 0 && !s.nersnoad)
    // Kommer hen ingen vart? Ta ut svängen och leta upp en ny väg
    if ((h.fasttid -= STEG) <= 0) {
      const d = Math.hypot(s.x - h.fx, s.z - h.fz)
      h.fast = ror && fart > 0.5 && !s.gor && d < 0.28 ? h.fast + 1 : 0
      if (h.fast) { h.vag = null; h.vagtid = 0; h.vrid = (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.9); if (h.fast > 2 && h.plats) { h.plats = null; h.fast = 0 } }
      h.fx = s.x; h.fz = s.z; h.fasttid = 0.5
    }
  }

  let n = 0, ledtid = 0
  return {
    /** En mur har rasat, lagats eller kommit till: vägarna räknas om. */
    murandrad(mur: number) { vag.mur(mur) },
    styrning: (id: number): Styrning | null => styr[id],
    /** Räknar ut vad alla som inte finns i `andra` gör. */
    steg(andra: Partial<Record<number, Styrning>>) {
      n++
      const igang = m.fas === 'match' || m.fas === 'forlangning', styrda = (id: number) => !andra[id]
      if (!igang) { for (const q of styr) { q.gaX = q.gaZ = 0; q.kasta = q.huk = q.gor = false } return }
      if ((ledtid -= STEG) <= 0) { ledtid = LEDTID; led(0, styrda); led(1, styrda) }
      for (const s of spelare) {
        if (!styrda(s.id)) { styr[s.id].rikt = s.rikt; continue }
        if ((n + s.id) % Math.round(TANKTID / STEG) === 0) tank(s)
        kropp(s)
      }
    }
  }
}
