/**
 * Matchen: knyter ihop fältet, rörelserna, bollarna, muren, flaggorna och datorspelarna. Ren räkning i fasta steg, all slump ur fröet.
 *
 *   const m = skapaMatch(val, skapaFalt(val.arstid, val.nyar))
 *   m.steg({ 0: styrdon.las(m) })          en gång per STEG. Den som inte finns med styrs av datorn
 *   for (const h of m.handelser()) ...     en gång per bild. Listan återanvänds, spara den inte
 *
 * Ordningen i ett steg: styrningen, spelarna, bollarna, flaggorna och värmen, gästerna, klockan. Samma frö och samma styrningar ger samma match.
 */
import { skapaDator } from './dator'
import { LADDTID, NARA, brost, flyg, kastfart, kastvinkel, klamp, lerp, lutMot, skapaFysik, traffbar, vinkel, type Punkt } from './fysik'
import { nyLastare, skapaLastare } from './lastare'
import { nySigge, skapaSigge } from './sigge'
import { FIGURER, FLAGGPOANG, FORLANGNING, LAGSTORLEK, MATCHTID, MATT, MEST_BOLLAR, MEST_SNO, NEDRAKNING, STEG, STILLA, TRAFFPOANG, type Boll, type Falt, type FigurId, type Flagga, type Handelse, type LagId, type Match, type Matchval, type Siktbana, type Spelare, type Styrning } from './typer'

/** Reglernas egna tal. Provet räknar den högsta möjliga poängen ur dem. */
export const REGLER = {
  gang: 3.4, bak: 0.7, sida: 0.86, huk: 0.36, drar: 0.72, medFlagga: 0.86, nersnoad: 0.82, acc: 15,
  /** Sekunder: krama en boll, laga en hel bit, mellan två kast, bli varm. */
  krama: 0.7, laga: 1, vila: 0.32, varma: 3.2,
  /** Efter en träff går det inte att träffas igen på en stund, och inte heller i början eller när man just blivit varm. */
  skonad: 0.6, fredadStart: 1.5, fredadVarm: 2.5,
  /** Så mycket av en bits liv en boll tar, och hur långt bort man når när man lagar. */
  skada: 0.34, rackvidd: 1.35,
  flaggnara: 0.75, hemma: 1, ligger: 12,
  /** Siktstödet: hur nära siktlinjen någon ska vara, och hur mycket det drar som mest, radianer. */
  stodsikt: 0.16, stoddrag: 0.07
} as const

/** Det reglerna minns om en spelare utöver det som syns. */
interface Minne {
  /** Håller i ett kast. `slapp` = knappen släpptes innan armen hann bak, `vant` = den trycktes strax efter förra kastet: då går nästa så fort det kan. */
  haller: boolean; slapp: boolean; nere: boolean; vant: boolean
  skonad: number; gortid: number; bit: number
}

export function skapaMatch(val: Matchval, falt: Falt, o: { dator?: boolean } = {}): Match {
  const liv = Float32Array.from(falt.bitar, (b) => (falt.murar[b.mur].besok === null ? 1 : 0))
  let ut: Handelse[] = [], gamla: Handelse[] = []
  const hand = (h: Handelse) => { ut.push(h) }
  const sigge = nySigge(), lastare = nyLastare(), fysik = skapaFysik(falt, liv, lastare)
  const katt = skapaSigge(falt, sigge, hand, val.fro + 1414), johnny = skapaLastare(falt, liv, lastare, hand, val.fro)

  // --- Spelarna ------------------------------------------------------------------------------------------------------
  const andra = (Object.keys(FIGURER) as FigurId[]).filter((f) => f !== val.figur)
  const spelare: Spelare[] = Array.from({ length: LAGSTORLEK * 2 }, (_, id) => {
    const lag: LagId = id < LAGSTORLEK ? 0 : 1, nr = id % LAGSTORLEK, b = falt.baser[lag], [x, z] = b.platser[nr]
    return {
      id, lag, manniska: id === 0 && !o.dator, figur: id === 0 ? val.figur : lag ? (Object.keys(FIGURER) as FigurId[])[(nr + val.fro) % 4] : andra[nr - 1],
      x, z, vx: 0, vz: 0, rikt: b.rikt, lut: 0, huk: 0, bollar: MEST_BOLLAR, sno: 0, nersnoad: false, varm: 0, spann: 0, gor: null, gorAndel: 0, bar: null,
      fredad: REGLER.fredadStart, kastade: -99, traffades: -99, traffVinkel: 0, kast: 0, traffar: 0, flaggor: 0, lagat: 0, poang: 0
    }
  })
  const minnen: Minne[] = spelare.map(() => ({ haller: false, slapp: false, nere: false, vant: false, skonad: 0, gortid: 0, bit: -1 }))
  const flaggor = falt.baser.map((b): Flagga => ({ lag: b.lag, x: b.flagga[0], z: b.flagga[1], hemma: true, bars: null, ligger: 0 })) as [Flagga, Flagga]
  const bollar: Boll[] = []
  let nu = -Math.round(NEDRAKNING / STEG), bollnr = 0, slutvid = Math.round(MATCHTID / STEG)

  const M: Match = {
    val, falt, fas: 'nedrakning', tid: nu * STEG, kvar: MATCHTID, poang: [0, 0], vinnare: null, spelare, bollar, flaggor, liv, sigge, lastare,
    steg, siktbana,
    handelser() { const h = ut; ut = gamla; gamla = h; ut.length = 0; return h },
    kanGora: (id) => gorbart(spelare[id])
  }
  const spelas = () => M.fas === 'match' || M.fas === 'forlangning'
  const dator = skapaDator(M, { fysik, johnny, alla: o.dator === true })

  // --- Poäng och slut ---------------------------------------------------------------------------------------------------
  function ge(s: Spelare, p: number) {
    s.poang += p; M.poang[s.lag] += p
    if (M.fas === 'forlangning') slut(s.lag)
  }
  function slut(vinnare: LagId | null) {
    M.fas = 'slut'; M.vinnare = vinnare; M.kvar = 0
    for (const s of spelare) { s.spann = 0; s.gor = null; s.gorAndel = 0; minnen[s.id].haller = false }
    hand({ typ: 'slut', vinnare })
  }

  // --- Kastet --------------------------------------------------------------------------------------------------------------
  const P: Punkt = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }
  /** Siktstödet: vrider lite mot den motståndare som är närmast siktlinjen. */
  function stod(s: Spelare) {
    if (!s.manniska || !val.siktstod) return 0
    let bast = 0, d = 0
    for (const q of spelare) {
      if (q.lag === s.lag || !traffbar(q)) continue
      const dx = q.x - s.x, dz = q.z - s.z, e = Math.hypot(dx, dz)
      if (e > 21 || e < 0.5) continue
      // Handen sitter en bit ut åt höger, så bollen måste gå lite åt vänster för att träffa mitt på. Nära är det mycket, och då får stödet dra så långt, men mjukt: annars rycker bågen när siktet sveper förbi
      const hand = Math.asin(MATT.hand.hoger / e), mest = Math.max(REGLER.stoddrag, hand), sikt = Math.max(REGLER.stodsikt, hand + 0.1), v = vinkel(Math.atan2(dx, dz) + hand - s.rikt), k = klamp((sikt - Math.abs(v)) / Math.max(0.05, hand))
      if (k * (1 - Math.abs(v) / sikt) > bast) { bast = k * (1 - Math.abs(v) / sikt); d = klamp(v, -mest, mest) * k }
    }
    return d
  }
  /**
   * Siktstödet i höjdled: står någon alldeles framför sänks kastet mot bröstet, annars går det över huvudet. Inte när en mur är emellan, och inte för den som
   * siktar högt med flit. Utan siktstöd hjälper det bara den som redan siktar neråt: annars går det inte alls att träffa någon som hukar tätt intill.
   */
  function sankt(s: Spelare, x: number, z: number, S: number, C: number) {
    const hjalp = !s.manniska ? 0 : val.siktstod ? klamp((0.75 - s.lut) / 0.2) : klamp(-s.lut / 0.2)
    let lut = s.lut, narmast: number = NARA
    if (hjalp > 0) for (const q of spelare) {
      if (q.lag === s.lag || !traffbar(q)) continue
      const dx = q.x - x, dz = q.z - z, d = dx * S + dz * C, sida = Math.abs(dx * C - dz * S), y = brost(q.huk)
      if (d <= 0 || d >= narmast || sida > 0.6 || fysik.svep(x, MATT.hand.upp, z, dx, y - MATT.hand.upp, dz)) continue
      narmast = d; lut = Math.min(s.lut, lerp(s.lut, lutMot(d, y), hjalp * klamp((NARA - d) / 1.2) * klamp((0.6 - sida) / 0.35)))
    }
    return lut
  }
  /** Bollen som den ser ut när den lämnar handen. */
  function iHanden(s: Spelare, spann: number, p: Punkt) {
    const r = s.rikt + stod(s), S = Math.sin(r), C = Math.cos(r), h = MATT.hand
    p.x = s.x + S * h.fram - C * h.hoger; p.z = s.z + C * h.fram + S * h.hoger; p.y = h.upp
    const lut = sankt(s, p.x, p.z, S, C), v = kastfart(spann, lut), a = kastvinkel(lut)
    p.vx = S * Math.cos(a) * v; p.vz = C * Math.cos(a) * v; p.vy = Math.sin(a) * v
  }
  function slang(s: Spelare) {
    const b = { id: bollnr++, av: s.id, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, alder: 0 }
    iHanden(s, s.spann, b)
    bollar.push(b); s.bollar--; s.kast++; s.kastade = M.tid; s.fredad = 0
    hand({ typ: 'kast', av: s.id, x: b.x, y: b.y, z: b.z, kraft: s.spann })
    s.spann = 0
  }
  const B: Siktbana = { punkter: new Float32Array(3 * 260), antal: 0, mal: { x: 0, y: 0, z: 0, slag: 'mark' } }
  function siktbana(id: number): Siktbana | null {
    const s = spelare[id]
    if (!minnen[id].haller || s.spann <= 0) return null
    iHanden(s, s.spann, P)
    let n = 0
    const lagg = (x: number, y: number, z: number) => { B.punkter[n * 3] = x; B.punkter[n * 3 + 1] = y; B.punkter[n * 3 + 2] = z; n++ }
    lagg(P.x, P.y, P.z)
    while (n < 259) {
      const x = P.x, y = P.y, z = P.z
      flyg(P)
      const t = mot(x, y, z, P.x - x, P.y - y, P.z - z, s, n * STEG)
      if (t <= 1) { B.mal.x = x + (P.x - x) * t; B.mal.y = y + (P.y - y) * t; B.mal.z = z + (P.z - z) * t; B.mal.slag = traff.pa >= 0 ? 'spelare' : traff.slag === 'sigge' ? 'hinder' : traff.slag; lagg(B.mal.x, B.mal.y, B.mal.z); break }
      lagg(P.x, P.y, P.z)
    }
    B.antal = n
    return B
  }
  /** Det en boll träffar på ett steg: 2 = inget. Vad det var står i `traff`. */
  const traff = { slag: 'mark' as 'mark' | 'mur' | 'hinder' | 'sigge', bit: -1, pa: -1 }
  function mot(x: number, y: number, z: number, dx: number, dy: number, dz: number, av: Spelare, alder: number) {
    const f = fysik.svep(x, y, z, dx, dy, dz)
    let t = f ? f.t : 2
    traff.pa = -1
    if (f) { traff.slag = f.slag; traff.bit = f.bit }
    const k = fysik.motSigge(sigge, x, y, z, dx, dy, dz)
    if (k < t) { t = k; traff.slag = 'sigge' }
    for (const s of spelare) {
      // Kompisen intill får bollen förbi sig: annars går det inte att stå två i fortet
      if (s === av || (s.lag === av.lag && alder < 0.15)) continue
      const q = fysik.motSpelare(s, x, y, z, dx, dy, dz)
      if (q < t) { t = q; traff.pa = s.id }
    }
    return t
  }
  function stegBollar() {
    for (let i = bollar.length - 1; i >= 0; i--) {
      const b = bollar[i], x = b.x, y = b.y, z = b.z
      flyg(b)
      const t = mot(x, y, z, b.x - x, b.y - y, b.z - z, spelare[b.av], b.alder)
      b.alder += STEG
      if (t > 1) { if (b.alder > 6) bollar.splice(i, 1); continue }
      bollar.splice(i, 1)
      const h = { av: b.av, x: x + (b.x - x) * t, y: y + (b.y - y) * t, z: z + (b.z - z) * t, vx: b.vx, vy: b.vy, vz: b.vz }
      if (traff.pa >= 0) traffa(spelare[traff.pa], h)
      else if (traff.slag === 'mur') {
        const bit = traff.bit, kvar = liv[bit] - REGLER.skada
        let rasade: number[] = []
        if (kvar > 0.02) liv[bit] = kvar
        else { rasade = fysik.rasa(bit); dator.murandrad(falt.bitar[bit].mur) }
        hand({ typ: 'murtraff', ...h, bit, rasade })
      } else hand({ typ: 'miss', ...h, mot: traff.slag })
    }
  }
  function traffa(s: Spelare, h: { av: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }) {
    const av = spelare[h.av]
    if (s.lag === av.lag) { hand({ typ: 'miss', ...h, mot: 'medspelare' }); return }
    if (!spelas() || !traffbar(s) || minnen[s.id].skonad > 0) { hand({ typ: 'miss', ...h, mot: 'fredad' }); return }
    s.sno++; s.traffades = M.tid; s.traffVinkel = Math.atan2(-h.vx, -h.vz); minnen[s.id].skonad = REGLER.skonad
    av.traffar++
    const ner = s.sno >= MEST_SNO
    hand({ typ: 'traff', ...h, pa: s.id, nersnoad: ner })
    if (ner) {
      s.nersnoad = true; s.varm = 0; s.spann = 0; s.gor = null; s.gorAndel = 0; minnen[s.id].haller = false
      if (s.bar !== null) tappa(s)
    }
    ge(av, TRAFFPOANG)
  }

  // --- Flaggorna --------------------------------------------------------------------------------------------------------------
  function tappa(s: Spelare) {
    const f = flaggor[s.bar!]
    s.bar = null; f.bars = null; f.x = s.x; f.z = s.z; f.ligger = REGLER.ligger
    hand({ typ: 'flaggtappad', av: s.id, lag: f.lag, x: f.x, z: f.z })
  }
  const hem = (f: Flagga) => { const b = falt.baser[f.lag]; f.hemma = true; f.bars = null; f.ligger = 0; f.x = b.flagga[0]; f.z = b.flagga[1] }
  function stegFlaggor() {
    for (const f of flaggor) {
      if (f.bars !== null) {
        const s = spelare[f.bars], b = falt.baser[s.lag]
        f.x = s.x; f.z = s.z
        if (Math.hypot(s.x - b.x, s.z - b.z) < REGLER.hemma) { s.bar = null; s.flaggor++; hem(f); hand({ typ: 'flaggpoang', av: s.id, lag: f.lag }); ge(s, FLAGGPOANG) }
        continue
      }
      for (const s of spelare) {
        if (s.nersnoad || Math.hypot(s.x - f.x, s.z - f.z) > REGLER.flaggnara) continue
        if (s.lag !== f.lag) { f.bars = s.id; f.hemma = false; f.ligger = 0; s.bar = f.lag; s.fredad = 0; hand({ typ: 'flaggtagen', av: s.id, lag: f.lag }); break }
        if (!f.hemma) { hem(f); hand({ typ: 'flagghemma', lag: f.lag, av: s.id }); break }
      }
      if (!f.hemma && f.bars === null && (f.ligger -= STEG) <= 0) { hem(f); hand({ typ: 'flagghemma', lag: f.lag, av: null }) }
    }
  }

  // --- Krama bollar och laga -----------------------------------------------------------------------------------------------------
  /** Den bit som står på tur att lagas: lägst först, sedan närmast. Motståndarnas fort lagar man inte. */
  function trasig(s: Spelare) {
    let bast = -1, varde = 1e9
    for (let i = 0; i < fysik.murar.length; i++) {
      const m = fysik.murar[i], mur = falt.murar[i]
      if ((mur.lag !== null && mur.lag !== s.lag) || (mur.besok !== null && !lagd[mur.besok]) || Math.hypot(m.x - s.x, m.z - s.z) > m.r + REGLER.rackvidd) continue
      for (const b of m.bitar) {
        if (liv[b.id] > 0.99) continue
        const d = Math.hypot(b.x - s.x, b.z - s.z), v = b.rad * 10 + d
        if (d > REGLER.rackvidd || v >= varde || !fysik.harStod(b)) continue
        if (liv[b.id] <= 0 && spelare.some((q) => q !== s && fysik.iBit(b, q.x, q.z, MATT.radie))) continue
        bast = b.id; varde = v
      }
    }
    return bast
  }
  const lagd = falt.lastarvagar.map(() => false)
  const gorbart = (s: Spelare): 'boll' | 'mur' | null => (!spelas() || s.nersnoad ? null : s.bollar < MEST_BOLLAR ? 'boll' : trasig(s) >= 0 ? 'mur' : null)
  function gora(s: Spelare, m: Minne) {
    if (s.gor === null) {
      const g = gorbart(s)
      if (!g) return
      s.gor = g; m.gortid = 0; s.gorAndel = 0
      if (g === 'mur') m.bit = trasig(s)
    }
    // Händerna ska ner i snön först
    if (s.huk < 0.6) return
    m.gortid += STEG
    if (s.gor === 'boll') {
      s.gorAndel = klamp(m.gortid / REGLER.krama)
      if (m.gortid >= REGLER.krama) { s.bollar++; s.gor = null; hand({ typ: 'gjord', av: s.id, antal: s.bollar }) }
      return
    }
    const b = falt.bitar[m.bit], tar = REGLER.laga * Math.max(0.35, 1 - liv[m.bit])
    if (!fysik.harStod(b)) { s.gor = null; return }
    s.gorAndel = klamp(m.gortid / tar)
    if (m.gortid >= tar) { liv[m.bit] = 1; s.lagat++; s.gor = null; dator.murandrad(b.mur); hand({ typ: 'lagad', av: s.id, bit: m.bit }) }
  }

  // --- En spelare ett steg -----------------------------------------------------------------------------------------------------------
  function stegSpelare(s: Spelare, q: Styrning) {
    const m = minnen[s.id], igang = spelas(), R = REGLER
    s.fredad = Math.max(0, s.fredad - (M.fas === 'nedrakning' ? 0 : STEG)); m.skonad = Math.max(0, m.skonad - STEG)
    if (M.fas !== 'slut') { s.rikt = vinkel(q.rikt); s.lut = klamp(q.lut, -0.7, 1.1) }
    // Kastet: trycka drar armen bakåt, släppa skickar iväg bollen. Den som hukar reser sig först
    const kan = igang && !s.nersnoad, tryck = q.kasta && !m.nere
    m.nere = q.kasta
    if (!kan) { m.haller = false; m.slapp = false; m.vant = false; s.spann = 0 }
    else if (tryck && !m.haller && s.bollar <= 0) hand({ typ: 'tom', av: s.id })
    else if ((q.kasta || m.vant) && !m.haller && s.bollar > 0 && M.tid - s.kastade > R.vila) { m.haller = true; m.slapp = !q.kasta; m.vant = false; s.spann = 0 }
    else if (tryck && m.slapp) m.slapp = false
    else if (tryck && !m.haller) m.vant = true
    if (m.haller) {
      if (!q.kasta) m.slapp = true
      if (s.huk < 0.3) {
        if (m.slapp) { slang(s); m.haller = m.slapp = false } else s.spann = Math.min(1, s.spann + STEG / LADDTID)
      }
    }
    // Händerna i snön
    const gor = kan && q.gor && !m.haller
    if (!gor) { s.gor = null; s.gorAndel = 0 } else gora(s, m)
    const ner = M.fas !== 'slut' && !m.haller && (q.huk || gor)
    s.huk = klamp(s.huk + (ner ? STEG : -STEG) / 0.2)
    // Gå: längs siktet, mjukt upp i fart
    let x = 0, z = 0
    if (igang && !s.gor) {
      const l = Math.max(1, Math.hypot(q.gaX, q.gaZ)), a = q.gaX / l, b = q.gaZ / l, n = Math.hypot(a, b)
      if (n > 0.02) {
        // Farten åt det håll hen går: full framåt, mindre åt sidan och minst bakåt
        const c = b / n, av = c >= 0 ? lerp(R.sida, 1, c * c) : lerp(R.sida, R.bak, c * c)
        const f = R.gang * av * lerp(1, R.huk, s.huk) * (m.haller ? R.drar : 1) * (s.bar !== null ? R.medFlagga : 1) * (s.nersnoad ? R.nersnoad : 1), S = Math.sin(s.rikt), C = Math.cos(s.rikt)
        x = (S * b - C * a) * f; z = (C * b + S * a) * f
      }
    }
    const dx = x - s.vx, dz = z - s.vz, d = Math.hypot(dx, dz), t = d > 0 ? Math.min(1, (R.acc * STEG) / d) : 1
    s.vx += dx * t; s.vz += dz * t
    fysik.ga(s, spelare, sigge)
  }
  function varme(s: Spelare) {
    if (!s.nersnoad) return
    const b = falt.baser[s.lag]
    if (Math.hypot(s.x - b.varm[0], s.z - b.varm[1]) > b.varmradie || !spelas()) return
    s.varm = Math.min(1, s.varm + STEG / REGLER.varma)
    if (s.varm >= 1) { s.nersnoad = false; s.varm = 0; s.sno = 0; s.fredad = REGLER.fredadVarm; hand({ typ: 'varm', av: s.id }) }
  }

  // --- Ett steg ---------------------------------------------------------------------------------------------------------------------------
  function klocka() {
    if (M.fas === 'nedrakning') {
      if (nu < 0) { if (nu % Math.round(1 / STEG) === 0) hand({ typ: 'nedrakning', kvar: Math.round(-nu * STEG) }); return }
      M.fas = 'match'; hand({ typ: 'start' })
      return
    }
    if (!spelas()) return
    const kvar = slutvid - nu
    M.kvar = Math.max(0, kvar * STEG)
    if (kvar > 0) { const hel = Math.round(1 / STEG); if (kvar % hel === 0) { const n = kvar / hel; if ((M.fas === 'match' && (n === 60 || n === 30)) || n <= 10) hand({ typ: 'klocka', kvar: n }) } return }
    if (M.fas === 'match' && M.poang[0] === M.poang[1]) { M.fas = 'forlangning'; slutvid = nu + Math.round(FORLANGNING / STEG); M.kvar = FORLANGNING; hand({ typ: 'forlangning' }) }
    else slut(M.poang[0] === M.poang[1] ? null : M.poang[0] > M.poang[1] ? 0 : 1)
  }
  function steg(styrningar: Partial<Record<number, Styrning>>) {
    if (nu === -Math.round(NEDRAKNING / STEG)) hand({ typ: 'nedrakning', kvar: NEDRAKNING })
    nu++; M.tid = nu * STEG
    klocka()
    const igang = M.fas !== 'nedrakning'
    dator.steg(styrningar)
    for (const s of spelare) stegSpelare(s, styrningar[s.id] ?? dator.styrning(s.id) ?? STILLA)
    stegBollar()
    if (spelas()) stegFlaggor()
    for (const s of spelare) varme(s)
    if (!igang) return
    katt.steg(M.tid, spelare, johnny.inne)
    const fore = lastare.blad
    johnny.steg(M.tid, spelare, fysik)
    if (lastare.ute && !lagd[lastare.besok] && fore === 1 && lastare.fart === 0) { lagd[lastare.besok] = true; falt.murar.forEach((q, i) => { if (q.besok === lastare.besok) dator.murandrad(i) }) }
  }
  return M
}
