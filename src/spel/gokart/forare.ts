/**
 * Datorförarna. De kör med samma ratt, gas och knappar som en människa och får inget av fysiken gratis.
 *
 *   const gang = skapaForare(bana, { arstid, svarighet, fro })
 *   styrningar[k.id] = gang.styr(k, lage)      en gång per STEG och kart
 *
 * Varje förare siktar på bästa spåret plus sin egen avvikelse. Femton gånger i sekunden bestämmer den sig på nytt: vilket paket,
 * vilken sida om den framför, om sladden är värd det, om det är läge att kasta. Däremellan bara styr den.
 * Svårigheten är ett tak på farten, hur ofta de sladdar och hur vaket de använder sina saker. Gummisnodden drar några procent.
 */
import { slump } from '../../varld/slump'
import type { Lage } from '../../varld/typer'
import { FORBI, GREPP, greppPa, maxGir, ratt, vinkel } from './fysik'
import { POLR } from './saker'
import { bit, hoppVid, skilda } from './vaning'
import { FORARE, STEG, TOPPFART, type Bana, type Banpunkt, type Foremal, type ForarId, type Kart, type P2, type Paketplats, type SiggeLage, type Styrning, type Svarighet, type Turboplatta } from './typer'

/** Det förarna ser. Loppet fyller i det. */
export interface Synfalt {
  karts: readonly Kart[]
  foremal: readonly Foremal[]
  paket: readonly number[]
  /** Loppets tid när var och en senast träffades av något. */
  traffad: readonly number[]
  tid: number
  /** Den som gummisnodden är fäst i, null = ingen. */
  manniska: Kart | null
  sigge: SiggeLage | null
}
export interface Forare {
  /** Samma svar återanvänds för varje kart. */
  styr(k: Kart, v: Synfalt): Styrning
  /** Efter att karten lyfts tillbaka: glöm pågående sladd, genväg och backning. */
  nolla(k: Kart): void
}

// --- Svårigheten ------------------------------------------------------------------------------------------

interface Niva {
  /** Andel av kartens toppfart de håller på raksträckan, och hur stor del av kurvfarten de vågar. */
  fart: number
  kurva: number
  /** Dagsformen: så mycket skiljer farten mellan förarna från lopp till lopp. */
  form: number
  /** Chansen att en kurva sladdas, och att bullen sparas till rampen. */
  sladd: number
  genvag: number
  /** Gummisnodden: så stor del av farten den kan lägga till eller dra ifrån. Varje förare har en egen plats i förhållande till spelaren
   *  som den dras mot, `mitt` meter före plus eller minus `bredd`. Därför blir det en rad och inte en klunga. */
  snodd: number
  mitt: number
  bredd: number
  /** Så ofta en fläck på vägen inte blir sedd. */
  slarv: number
  /** Sekunder innan saken används, och så länge en träffad spelare får vara i fred för dem. */
  tanka: number
  skona: number
  /** Vill ha paket och turboplattor. */
  girig: number
  /** Så många ska ta genvägen över rampen under ett lopp, så att den som ligger bakom ser att det går. */
  flyg: number
  /** Jakten på en spelare som drar ifrån: så nära sitt yttersta kör den främsta, och hur ofta den då sladdar. */
  jakt: number
}
const NIVA: Record<Svarighet, Niva> = {
  lugn: { fart: 0.69, kurva: 0.78, form: 0.02, sladd: 0, genvag: 0, snodd: 0.15, mitt: -46, bredd: 55, slarv: 0.5, tanka: 3.5, skona: 25, girig: 0.35, flyg: 0, jakt: 0.8 },
  lagom: { fart: 0.825, kurva: 0.86, form: 0.02, sladd: 0.15, genvag: 0.15, snodd: 0.11, mitt: -32, bredd: 58, slarv: 0.25, tanka: 1.8, skona: 11, girig: 0.6, flyg: 1, jakt: 1.02 },
  vild: { fart: 0.935, kurva: 0.97, form: 0.02, sladd: 0.45, genvag: 0.5, snodd: 0.09, mitt: -30, bredd: 55, slarv: 0.08, tanka: 0.7, skona: 4, girig: 0.9, flyg: 2, jakt: 1.05 }
}

/** Så är de. Skillnaderna ska märkas i hur de kör, inte i vem som vinner: `fart` jämnar ut det som resten ger. */
interface Lynne {
  /** Meter åt höger om bästa spåret, och hur mycket den vandrar. */
  linje: number
  vandrar: number
  sladd: number
  /** 1 = lämnar plats, 0 = kör på. */
  vajer: number
  kastar: number
  genvag: number
  fart: number
}
const LYNNE: Record<ForarId, Lynne> = {
  rav: { linje: 0, vandrar: 0.3, sladd: 1, vajer: 1, kastar: 1, genvag: 1, fart: 1 }, //              slug, kör rent
  alg: { linje: -0.45, vandrar: 0.25, sladd: 0.75, vajer: 0.35, kastar: 0.7, genvag: 0.5, fart: 1.017 }, // breda svängar, viker inte
  igelkott: { linje: 0.35, vandrar: 0.15, sladd: 0.85, vajer: 1, kastar: 0.8, genvag: 0.3, fart: 1.008 }, // tätt i innerkurvan
  skata: { linje: -0.1, vandrar: 0.5, sladd: 1.2, vajer: 0.8, kastar: 1.2, genvag: 0.8, fart: 0.995 }, //  sladdar jämt
  ekorre: { linje: 0.1, vandrar: 0.95, sladd: 1, vajer: 1, kastar: 1.3, genvag: 1.6, fart: 1.006 }, //     far omkring, älskar rampen
  gravling: { linje: 0.15, vandrar: 0.2, sladd: 0.85, vajer: 0.15, kastar: 1, genvag: 0.6, fart: 0.991 } // rak i ryggen, knuffas
}

/** Banans genväg: rakt fram på vägen, en båge upp på rampens linje, hoppet och tillbaka ut på vägen. En punkt per meter. */
interface Genvagslinje { p: P2[]; bage: number; ramp: number; s: number; sida: number }
function genvagen(bana: Bana): Genvagslinje | null {
  if (!bana.genvag) return null
  const { bage: BAGE, efter } = bana.genvag, r = bana.ramper[bana.genvag.ramp]
  const ax = -Math.sin(r.rikt), az = -Math.cos(r.rikt), q = bana.punkt(bana.genvag.s), dx = -Math.sin(q.rikt), dz = -Math.cos(q.rikt), v = Math.acos(dx * ax + dz * az), T = BAGE * Math.tan(v / 2)
  // Tangenterna möts på rampens linje. Bågen är klar en meter före rampen
  const ix = r.x - ax * (r.langd / 2 + 1 + T), iz = r.z - az * (r.langd / 2 + 1 + T), p: P2[] = []
  for (let d = 12; d > 0; d--) p.push([ix - dx * (T + d), iz - dz * (T + d)])
  const bage = p.length, n = Math.round(BAGE * v)
  // Mitten ligger åt höger om färdriktningen: högersväng
  const cx = ix - dx * T - dz * BAGE, cz = iz - dz * T + dx * BAGE
  for (let i = 0; i <= n; i++) { const a = (v * i) / n, c = Math.cos(a), s = Math.sin(a); p.push([cx + (dz * c + dx * s) * BAGE, cz + (-dx * c + dz * s) * BAGE]) }
  const ramp = p.length
  for (const [x, z] of efter) { const [a, b] = p[p.length - 1], l = Math.hypot(x - a, z - b); for (let d = 1; d <= l; d++) p.push([a + ((x - a) * d) / l, b + ((z - b) * d) / l]) }
  const { s, sida } = bana.narmast(p[0][0], p[0][1], bana.korsar ? bit(bana, bana.genvag.s) : undefined)
  return { p, bage, ramp, s, sida }
}

const MARGINAL = 0.85 // från kartens mitt till asfaltens kant eller balarna
const SNAVT = 0.6 //     samma på en smal väg: hela karten är kvar på asfalten, men precis
const TRANGT = 2.5 // smalare än så går inte två i bredd
const TANKTAKT = 8 // steg mellan besluten
const LUGNFART = 8.5 // efter målgången
const SER = 45 //        meter innan Sigge väljer man sida. Sedan glider man ut i två köer, `MJUKT` meter i sidled per meter framåt
const MJUKT = 0.12

const klamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const mot = (v: number, mal: number, steg: number) => (v < mal ? Math.min(mal, v + steg) : Math.max(mal, v - steg))
const tecken = (v: number) => (v < 0 ? -1 : 1)

/** Det en förare har i huvudet. */
interface Sinne {
  rnd: () => number
  form: number
  /** Platsen gummisnodden drar mot, meter före spelaren. */
  snodd: number
  /** Så mycket långsammare den är de första sekunderna. */
  seg: number
  tank: number
  /** Avvikelse från bästa spåret nu och vart den är på väg. */
  avv: number
  avvMal: number
  /** Extra utslag direkt när någon är för nära i sidled. */
  undan: number
  /** Vandringen: två svängningar i egen takt. */
  fas: number
  takt: number
  sladd: number
  kurva: boolean
  tak: number
  kurvtak: number
  /** Hur fort det går att köra för de andra. */
  hinder: number
  still: number
  /** Hur länge den varit utanför gatan. */
  vilse: number
  back: number
  ggr: number
  rattat: number
  /** När saken får användas, och när den senast fick en. */
  vanta: number
  haft: boolean
  sedan: number
  genvag: number
  villGenvag: boolean
  genvagstid: number
  jakt: number
  platta: number
  /** På väg in bakom balarna mitt på gatan. */
  fil: boolean
  sida: number
  sidtid: number
  /** Vilken sida om Sigge den tänker köra, 0 = han är inte i vägen. */
  katt: -1 | 0 | 1
  /** På väg mot eller över ett stort hopp. */
  hoppar: boolean
  ut: Styrning
}

export interface Forarval { arstid: Lage; svarighet: Svarighet; fro: number }

export function skapaForare(bana: Bana, val: Forarval): Forare {
  const niva = NIVA[val.svarighet], n = bana.punkter.length, L = bana.langd, ds = L / n, sinnen: Sinne[] = [], P = { x: 0, z: 0, rikt: 0 }, vinter = val.arstid === 'jul' ? 0.94 : 1
  // På snön är det sladdarna som är det roliga att titta på
  const sladdar = val.arstid === 'jul' ? Math.max(niva.sladd * 1.5, 0.2) : niva.sladd
  const varv = (d: number) => { d %= L; return d > L / 2 ? d - L : d < -L / 2 ? d + L : d }
  const vid = (s: number): Banpunkt => bana.punkter[Math.floor((((s % L) + L) % L) / ds) % n]
  /** Var något står på banan. Vet det inte själv sin sträcka får man leta. */
  const plats = (p: Paketplats | Turboplatta) => p.s === undefined ? bana.narmast(p.x, p.z) : { s: p.s, sida: p.sida ?? 0 }
  const paket = bana.paket.map(plats)
  const genvag = genvagen(bana), kurvfart = Math.sqrt(GREPP * greppPa(val.arstid) * (bana.genvag?.bage ?? 0)) * 0.8
  const plattor = bana.turbo.map((p) => { const q = plats(p); return { s: q.s, sida: q.sida, fil: q.sida > vid(q.s).hoger } })
  /** En bulle, eller den sista av tre. */
  const bulle = (k: Kart) => k.sak === 'bulle' || (k.sak === 'bullar' && k.antal === 1)
  let flugit = 0
  /** Längre ut än så är man inte på vägen, och längre ut än `borta` är man inte i vägen för någon. */
  const vagen = Math.max(4.9, bana.bredast + 1.1), borta = Math.max(7, bana.bredast + 3)
  /** Så långt fram siktar man. */
  const sikt = (fart: number) => 2.4 + 0.36 * fart

  // Var i fältet var och en hör hemma just i dag. Jämnt spritt, annars klumpar de ihop sig
  const blanda = slump(val.fro + 77), ordning = [0, 1, 2, 3, 4, 5]
  for (let i = 5; i > 0; i--) { const j = Math.floor(blanda() * (i + 1)), t = ordning[i]; ordning[i] = ordning[j]; ordning[j] = t }

  const sinne = (k: Kart) => (sinnen[k.id] ??= (() => {
    const rnd = slump(val.fro + 7919 * (k.id + 1))
    rnd()
    return {
      rnd, form: (rnd() + rnd() - 1) * niva.form, snodd: niva.mitt + ((2 * (ordning.indexOf(k.id) + rnd())) / ordning.length - 1) * niva.bredd, seg: rnd() * 0.2 - 0.03, tank: k.id, avv: k.sida - vid(k.s).spar, avvMal: 0, undan: 0, fas: rnd() * 6.28, takt: 0.5 + rnd() * 0.5, sladd: 0, kurva: false, tak: 99, kurvtak: 99, hinder: 99,
      still: 0, vilse: 0, back: 0, ggr: 0, rattat: 0, vanta: 0, haft: false, sedan: 0, genvag: -1, villGenvag: false, genvagstid: 0, jakt: 0, platta: -1, fil: false, sida: 0, sidtid: 0, katt: 0, hoppar: false,
      ut: { styr: 0, gas: 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false }
    }
  })())

  /** Spelaren får alltid lite extra plats. */
  const hansyn = (o: Kart, vajer: number) => o.manniska ? Math.max(0.8, vajer) + 0.25 : vajer

  const kant = { lo: 0, hi: 0 }
  const BAL = 0.42 // halva balraden mitt i vägen vid en delning. Där går det att köra på båda sidor

  /** Var Sigge är, om han är ute på vägen framför den förare som tänker just nu. */
  const hinder = { pa: false, s: 0, sida: 0, at: 0 }
  /** Sidan väljs en gång: den närmaste, men hellre den andra om kön är längre där. */
  function seSigge(k: Kart, m: Sinne, v: Synfalt) {
    const S = v.sigge, d = S ? varv(S.s - k.s) : 0
    hinder.pa = !!S && S.ute && Math.abs(S.mal) < 3.4 && d > -1.4 && d < SER && Math.abs(k.sida) < 8
    if (!hinder.pa) { m.katt = 0; return }
    hinder.s = S!.s; hinder.sida = S!.mal
    if (!m.katt) {
      let bast = 99
      for (const at of [-1, 1] as const) {
        const q = vid(S!.s), fil = S!.mal + at * FORBI
        let pris = Math.abs(k.sida - fil) + Math.max(0, at > 0 ? fil - q.hoger + 0.5 : -fil - q.vanster + 0.5) * 6
        for (const o of v.karts) { const e = varv(o.s - k.s); if (o !== k && e > -2 && e < 14 && (o.manniska ? Math.sign(o.sida - S!.mal) : (sinnen[o.id]?.katt ?? 0)) === at) pris += 1.1 }
        if (pris < bast) { bast = pris; m.katt = at }
      }
    }
    hinder.at = m.katt
  }

  /** Hur långt åt vänster och höger man kan sikta i en punkt, om man ska hinna undan för det som smalnar av längre fram. */
  function kanter(s: number, sida: number) {
    kant.lo = -9; kant.hi = 9
    for (let d = -2; d < 13; d += ds) {
      const q = vid(s + d), hinner = Math.max(0, d - 4) * 0.28, delad = (((s + d) % L) + L) % L
      // På en cykelväg går det bara förbi någon om båda vågar sig närmare kanten. Gatan är aldrig så smal, hon räknas som alltid
      const marginal = bana.korsar ? klamp((q.vanster + q.hoger) / 2 - 0.8, SNAVT, MARGINAL) : MARGINAL
      kant.lo = Math.max(kant.lo, marginal - q.vanster - hinner); kant.hi = Math.min(kant.hi, q.hoger - marginal + hinner)
      for (const m of bana.delningar) if (delad > m.s0 - 1 && delad < m.s1 + 0.5) { if (sida < 0) kant.hi = Math.min(kant.hi, hinner - BAL - MARGINAL); else kant.lo = Math.max(kant.lo, BAL + MARGINAL - hinner) }
    }
    if (hinder.pa) { const hinner = Math.max(0, varv(hinder.s - s) - 3) * MJUKT; if (hinder.at > 0) kant.lo = Math.max(kant.lo, hinder.sida + FORBI - hinner); else kant.hi = Math.min(kant.hi, hinder.sida - FORBI + hinner) }
    if (kant.lo > kant.hi) kant.lo = kant.hi = (kant.lo + kant.hi) / 2
  }

  /** Vilka av datorns förare ligger främst och sist just nu? */
  const ligger = { forst: -1, forst2: -1, naraSist: -1, sist: -1 }
  function rang(v: Synfalt) {
    ligger.forst = ligger.forst2 = ligger.naraSist = ligger.sist = -1
    for (const o of v.karts) {
      if (o === v.manniska) continue
      const plats = (id: number) => (id < 0 ? NaN : v.karts[id].strack)
      if (!(o.strack <= plats(ligger.forst))) { ligger.forst2 = ligger.forst; ligger.forst = o.id } else if (!(o.strack <= plats(ligger.forst2))) ligger.forst2 = o.id
      if (o.mal !== null) continue
      if (!(o.strack >= plats(ligger.sist))) { ligger.naraSist = ligger.sist; ligger.sist = o.id } else if (!(o.strack >= plats(ligger.naraSist))) ligger.naraSist = o.id
    }
    return ligger
  }

  /** Vart i sidled, och hur fort. Allt sidledes räknas som avvikelse från bästa spåret, åt höger positivt. */
  function besluta(k: Kart, m: Sinne, v: Synfalt) {
    const lynne = LYNNE[k.forare], fart = Math.max(0, k.fart), dar = vid(k.s + sikt(fart)).spar, jag = k.sida - vid(k.s).spar
    let vill = lynne.linje + lynne.vandrar * Math.sin(v.tid * m.takt + m.fas) * Math.sin(v.tid * m.takt * 0.37 + m.fas * 2)

    let jakt = 0
    // Så fort vill den köra just nu
    let topp = TOPPFART * (0.6 + 0.4 * FORARE[k.forare].topp) * niva.fart * lynne.fart * (1 + m.form)
    // Alla kommer inte iväg lika bra. Det drar ut fältet innan första kurvan
    topp *= 1 - m.seg * klamp(1 - v.tid / 22, 0, 1)
    if (v.manniska && k.mal === null) {
      const fore = k.strack - v.manniska.strack - m.snodd * klamp(k.strack / bana.regler.snoddin, 0, 1)
      // Den som är utom synhåll får vänta in, eller skynda på, lite till
      let dra = niva.snodd * (klamp(fore / 30, -1, 1) + klamp((fore - 30) / 45, 0, 1) - klamp((-fore - 40) / 60, 0, 0.7))
      const lucka = k.strack - v.manniska.strack, { forst, forst2, naraSist, sist } = rang(v)
      if (v.tid > 3 && v.manniska.mal === null) {
        // De två främsta väntar inte hur länge som helst: den som gömmer sig ska inte vinna ändå
        if (k.id === forst || k.id === forst2) dra *= 1 - klamp((lucka - 60) / 30, 0, 1)
        // De två sista håller sig inom synhåll, så att den som ligger sist alltid har någon att jaga
        if (v.tid > 8 && k.id === sist && lucka > 0) dra = Math.max(dra, 0.42 * klamp((lucka - 3) / 16, 0, 1))
        else if (v.tid > 8 && k.id === naraSist && lucka > 0) dra = Math.max(dra, 0.32 * klamp((lucka - 20) / 25, 0, 1))
        // Och de främsta ger sig inte när spelaren drar ifrån
        if (k.id === forst || k.id === forst2) jakt = klamp((-lucka - 5) / 9, 0, 1)
      }
      topp *= 1 - dra
      topp += (Math.max(topp, TOPPFART * niva.jakt) - topp) * jakt
    }
    m.jakt = jakt

    // Hur brett är det där framme, och hur fort bär nästa kurva?
    let tak = 99
    const fram = 4 + 0.5 * fart, modig = (niva.kurva + (Math.max(niva.kurva, niva.jakt) - niva.kurva) * jakt) * vinter * (1 + m.form)
    for (let d = 0; d < fram; d += ds) tak = Math.min(tak, vid(k.s + d).fart * modig + d * 0.12)
    kanter(k.s + sikt(fart), k.sida)
    let lo = kant.lo - dar, hi = kant.hi - dar
    const trangt = hi - lo < TRANGT, kurvtak = tak
    tak = 99 // härifrån gäller det de andra kartarna

    if (k.mal !== null) vill = 1.6 // rullar vidare till höger och lämnar plats
    else if (!k.sak && k.lottar <= 0) {
      // Paketet som ligger närmast det egna spåret, om ingen annan hinner före
      let bast = 2.4 + niva.girig * 1.6
      for (let i = 0; i < paket.length; i++) {
        const p = paket[i], d = varv(p.s - k.s)
        if (d < 1.5 || d > 26 || v.paket[i] > d / Math.max(6, k.fart)) continue
        let pris = Math.abs(p.sida - k.sida)
        for (const o of v.karts) if (o !== k && o.mal === null) { const e = varv(p.s - o.s); if (e > 0 && e < d && Math.abs(o.sida - p.sida) < 0.8) pris += 1.4 }
        if (pris < bast) { bast = pris; vill = p.sida - dar }
      }
    }
    // Turboplattor. En ligger bakom halmbalarna mitt på gatan: dit måste man välja fil i god tid
    m.fil = false
    if (k.mal === null) for (let i = 0; i < plattor.length; i++) {
      const p = plattor[i], d = varv(p.s - k.s)
      if (d < (p.fil ? -5 : 1) || d > (p.fil ? 28 : 24)) continue
      if (m.platta >> 1 !== i) m.platta = i * 2 + (d > 20 && m.rnd() < niva.girig * (p.fil ? 0.45 : 0.8) ? 1 : 0) // en gång per platta
      if (!(m.platta & 1)) continue
      vill = p.sida - dar
      if (p.fil) { lo = vill - 0.45; hi = vill + 0.45; m.fil = true }
    } else m.platta = -1
    if (genvag && m.villGenvag && bulle(k) && varv(genvag.s - k.s) > 0 && varv(genvag.s - k.s) < 28) vill = genvag.sida - dar

    // Förbi den framför på den sida där det är plats, och håll den sidan en stund. Är det för trångt får man ligga kvar bakom
    if (m.sidtid > 0) m.sidtid -= TANKTAKT * STEG
    const undvik = (avv: number, bredd: number, tvinga: boolean) => {
      if (Math.abs(vill - avv) >= bredd) return
      const hoger = hi - avv - bredd, vanster = avv - bredd - lo
      if (m.sidtid <= 0 || (tvinga && (m.sida > 0 ? hoger : vanster) < -0.4)) {
        m.sida = hoger < 0 && vanster < 0 ? tecken(hoger - vanster) : hoger < 0 ? -1 : vanster < 0 ? 1 : tecken(jag - avv || 1)
        m.sidtid = 0.8
      }
      vill = avv + m.sida * bredd
    }
    for (const o of v.karts) {
      if (o === k || Math.abs(o.sida) > borta) continue
      const d = varv(o.s - k.s), fortare = k.fart - o.fart, avv = o.sida - vid(o.s).spar
      // Kön på andra sidan Sigge är inte min
      if (m.katt && d > 0 && (sinnen[o.id]?.katt ?? 0) === -m.katt && (o.sida - k.sida) * m.katt < -1.1) continue
      // Går inte två i bredd där framme får den som är efter vänta på sin tur
      if (trangt && d > 0 && d < 4.5 && k.turbo <= 0) { tak = Math.min(tak, Math.max(4, o.fart + (d - 3) * 0.9)); if (d > 1.7) continue }
      if (d <= 1.7 || d >= 4.5 + Math.max(0, fortare) * 1.6 || fortare <= -0.6) continue
      // Med turbo eller i suget är man snart förbi: ut ordentligt åt sidan
      const vajer = Math.max(hansyn(o, lynne.vajer), k.turbo > 0 || k.sug > 0.4 ? 0.9 : 0)
      // Är den lika snabb är det ingen idé att tränga sig förbi. Ligg kvar en bit bakom
      if (o.fart + 0.35 > topp && k.turbo <= 0 && k.sug < 0.4 && Math.abs(jag - avv) < 2) { tak = Math.min(tak, Math.max(4, o.fart + (d - 3.6) * 0.8)); if (Math.abs(jag - avv) < 1.2) continue }
      undvik(avv, 1 + 0.65 * vajer, false)
      // Ut i sidled först och förbi sedan, inte rakt in i stötfångaren
      if (Math.abs(jag - avv) < 1.15) tak = Math.min(tak, Math.max(4, o.fart + (d - 1.6 - 0.9 * vajer) * 1.6))
    }
    for (const f of v.foremal) {
      if (f.slag !== 'pol' || (f.id * 7919 + k.id * 3571) % 100 < niva.slarv * 100 || Math.hypot(f.x - k.x, f.z - k.z) > 22 || skilda(bana, f.s, k.s, 30)) continue
      const q = f.s === undefined ? bana.narmast(f.x, f.z) : { s: f.s, sida: f.sida ?? 0 }, d = varv(q.s - k.s)
      if (d > 0.5 && d < 7 + fart * 0.8) undvik(q.sida - vid(q.s).spar, POLR + 0.75, true)
    }
    // Bredvid varandra: glid isär, och den som är lite bakom släpper av. Då blir det en knuff och inte en hel raksträcka hjul mot hjul.
    // Räknas sist, så att ingen väjer för den framför rakt in i den som ligger bredvid
    let golv = -99, over = 99
    m.undan = 0
    for (const o of v.karts) {
      if (o === k || Math.abs(o.sida) > borta) continue
      const d = varv(o.s - k.s)
      if (d <= -1.9 || d > 1.7) continue
      const avv = o.sida - vid(o.s).spar, isar = jag - avv, vajer = hansyn(o, lynne.vajer), plats = 1.5 + 0.7 * vajer
      if (Math.abs(isar) < plats + 0.8) { if (isar < 0) over = Math.min(over, avv - plats); else golv = Math.max(golv, avv + plats) }
      m.undan += klamp(plats - Math.abs(isar), 0, 1) * tecken(isar) * (o.manniska ? 1.2 : 0.8)
      if (d > (o.manniska ? -0.4 : 0.2) && Math.abs(isar) < (o.manniska ? 1.5 : 1.3)) tak = Math.min(tak, o.fart - (o.manniska ? 1.2 : 0.7 * vajer))
    }
    vill = golv > over ? (golv + over) / 2 : klamp(vill, golv, over)
    m.avvMal = klamp(vill, lo, hi)
    m.kurvtak = kurvtak
    m.hinder = tak

    m.tak = k.mal !== null ? LUGNFART : Math.min(topp, tak, kurvtak)
    // Mot ett stort hopp kör alla för fullt, vilken svårighet det än är. Sista biten lyfter ingen gasen för den som är framför heller
    const hopp = bana.hopp.length ? hoppVid(bana, k.s) : null
    if (hopp) { if (varv(hopp.fot - k.s) < 14) m.hinder = 99; m.tak = m.hinder; m.kurvtak = 99 }
    m.hoppar = hopp !== null
  }

  /** Är det läge? Ger true när knappen ska tryckas. */
  function anvand(k: Kart, m: Sinne, v: Synfalt): boolean {
    if (!k.sak || k.lottar > 0) { m.haft = false; return false }
    if (!m.haft) { m.haft = true; m.sedan = v.tid; m.vanta = v.tid + niva.tanka * (0.4 + m.rnd() * 1.2); m.villGenvag = m.rnd() < niva.genvag * LYNNE[k.forare].genvag || (flugit < niva.flyg && k.strack > (bana.genvag?.senast ?? Infinity)) }
    if (k.snurr > 0 || k.luft || v.tid < m.vanta) return false
    const lange = v.tid - m.sedan, bullar = k.sak === 'bulle' || k.sak === 'bullar'
    if (bullar) {
      if (k.turbo > 0 || k.fika > 0.4) return false
      if (m.genvag >= 0) return false // tänds i rampen
      // Bullen sparas till rampen. Av tre bullar sparas den sista
      if (genvag && m.villGenvag && bulle(k)) {
        const kvar = (((genvag.s - k.s) % L) + L) % L
        if (kvar > L - 4 || (flugit < niva.flyg ? lange < 30 : lange < 16 && kvar < 130)) return false
      }
      for (let d = 0; d < 26; d += 2) if (Math.abs(vid(k.s + d).krok) > 0.035) return false
      if (m.katt) return false // först förbi Sigge
      if (Math.abs(k.sida - vid(k.s).spar) > 3.5) return false
      if (lange < 9) for (const o of v.karts) { const d = varv(o.s - k.s); if (o !== k && d > 0 && d < 9 && Math.abs(o.sida - k.sida) < 1.4) return false } // inte rakt in i någon
      m.vanta = v.tid + 1.4 + m.rnd()
      return true
    }
    if (k.sak === 'fika') return k.plats > 1
    const fx = -Math.sin(k.rikt), fz = -Math.cos(k.rikt), far = (o: Kart) => o.mal === null && o.fred <= 0 && o.vast <= 0 && o.snurr <= 0 && !(o.manniska && v.tid - (v.traffad[o.id] ?? -99) < niva.skona)
    if (k.sak === 'klippare') {
      // Någon ska vara framför, men inte så nära att det är lönlöst att väja
      for (const o of v.karts) { const d = varv(o.s - k.s); if (o !== k && d > 9 && d < 75 && o.plats === k.plats - 1 && far(o)) return true }
      return lange > 14 && k.plats > 1
    }
    if (k.sak === 'vast') {
      for (const f of v.foremal) if (f.agare !== k.id && f.slag !== 'pol' && !skilda(bana, f.s, k.s, 30)) { const dx = f.x - k.x, dz = f.z - k.z, d = Math.hypot(dx, dz); if (d < (f.slag === 'klippare' ? 14 : 9) && (dx * fx + dz * fz) / d < 0.3) return m.rnd() < 0.35 }
      return lange > 9
    }
    const lust = LYNNE[k.forare].kastar
    for (const o of v.karts) {
      if (o === k || !far(o) || skilda(bana, o.s, k.s, 30)) continue
      const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz), fram = (dx * fx + dz * fz) / d
      if (k.sak === 'boll') {
        if (fram > 0.985 && d > 3.5 && d < 17) return m.rnd() < 0.2 * lust
        if (fram < -0.985 && d > 3 && d < 9 && m.rnd() < 0.05 * lust) return (m.ut.bakat = true)
      } else if (fram < -0.9 && d > 3 && d < 16) return m.rnd() < 0.12 * lust
    }
    // Ingen i närheten: släng iväg det efter en stund, så att det finns plats för något nytt
    return lange > 11 + niva.tanka && Math.abs(vid(k.s).krok) < 0.02
  }

  /** Genvägen. Ger false när den är klar eller övergiven. */
  function korGenvag(k: Kart, m: Sinne, g: Genvagslinje): boolean {
    const u = m.ut, { p } = g
    m.genvagstid += STEG
    while (m.genvag < p.length - 1 && Math.hypot(p[m.genvag + 1][0] - k.x, p[m.genvag + 1][1] - k.z) <= Math.hypot(p[m.genvag][0] - k.x, p[m.genvag][1] - k.z)) m.genvag++
    const i = m.genvag
    if (i > p.length - 8 || m.genvagstid > 7 || k.snurr > 0 || m.still > 0.5 || (i < g.bage - 1 && Math.hypot(p[i][0] - k.x, p[i][1] - k.z) > 1.4)) return false
    const a = p[Math.min(p.length - 1, i + Math.round(1.2 + 0.32 * Math.max(0, k.fart)))], dx = a[0] - k.x, dz = a[1] - k.z, d = Math.hypot(dx, dz) || 1, fel = vinkel(Math.atan2(-dx, -dz) - k.rikt)
    u.styr = ratt(k, ((-2 * Math.sin(fel)) / d) * Math.max(3, k.fart) * 1.05, val.arstid)
    // Lugnt genom bågen, och bullen tänds när nosen pekar uppför rampen
    const kvar = Math.max(0, g.bage - i), lagom = Math.hypot(kurvfart, 4 * Math.sqrt(kvar))
    if (i < g.ramp - 1 && k.fart > lagom) { u.gas = 0; if (k.fart > lagom + 0.5) u.broms = klamp((k.fart - lagom) / 2, 0.3, 1) }
    if (i >= g.ramp - 3 && i < g.ramp + 5 && k.sak && !k.luft && k.turbo <= 0 && Math.abs(vinkel(k.rikt - bana.ramper[bana.genvag!.ramp].rikt)) < 0.3) u.sak = true
    return true
  }

  return {
    nolla(k) { const m = sinne(k); m.sladd = m.still = m.vilse = m.back = m.ggr = 0; m.genvag = -1; m.kurva = false; m.avv = k.sida - vid(k.s).spar },
    styr(k, v) {
      const m = sinne(k), u = m.ut
      u.styr = u.broms = 0; u.gas = 1; u.sladd = u.sak = u.bakat = u.tillbaka = false
      const tanker = --m.tank <= 0
      seSigge(k, m, v)
      if (tanker) { m.tank = TANKTAKT; besluta(k, m, v); if (k.mal === null) u.sak = anvand(k, m, v) }
      if (k.snurr > 0) { m.sladd = 0; m.still = 0; return u }

      // Fast mot något: backa med ratten åt andra hållet, längre för varje gång. Hjälper inte det så lyfts den tillbaka
      m.still = Math.abs(k.fart) < 0.7 && v.tid > 1.5 ? m.still + STEG : 0
      if (m.still > 0.6 && m.back <= 0) { m.back = 0.8 + 0.4 * m.ggr++; m.still = 0; m.rattat = m.ggr % 3 ? -tecken(m.rattat || 1) : tecken(m.rattat || 1); m.genvag = -1 }
      if (m.ggr && k.fart > 7) m.ggr = 0
      m.vilse = Math.abs(k.sida) > vagen && m.genvag < 0 ? m.vilse + STEG : 0
      if (m.ggr > 3 || m.vilse > 1.8) { u.tillbaka = true; m.ggr = m.vilse = 0; return u }
      if (m.back > 0) { m.back -= STEG; m.sladd = 0; u.gas = 0; u.broms = 1; u.styr = m.rattat; return u }

      if (genvag && m.genvag >= 0) {
        if (korGenvag(k, m, genvag)) return u
        m.genvag = -1; m.sladd = 0; m.avv = klamp(k.sida - vid(k.s).spar, -3, 3); u.gas = 1; u.broms = 0; u.sak = false
      } else if (genvag && m.villGenvag && bulle(k) && v.tid > m.vanta) {
        const d = varv(genvag.s - k.s)
        if (d < 0 && d > -3 && Math.abs(k.sida - genvag.sida) < 1 && !k.luft && !k.sladd && !v.karts.some((o) => o !== k && varv(o.s - k.s) > 0 && varv(o.s - k.s) < 5)) { m.genvag = 0; m.genvagstid = 0; m.villGenvag = false; flugit++ }
      }

      m.avv = mot(m.avv, m.avvMal, (k.sladd ? 1.2 : 3) * STEG)
      const fram = sikt(Math.max(0, k.fart)), q = vid(k.s + fram)
      if (!m.fil) kanter(k.s + fram, k.sida)
      bana.punkt(k.s + fram, m.fil ? q.spar + m.avv : klamp(q.spar + m.avv + m.undan, kant.lo, kant.hi), P)
      // I en sladd går karten snett: sikta med farten, inte med nosen
      const dx = P.x - k.x, dz = P.z - k.z, d = Math.hypot(dx, dz) || 1, fel = vinkel(Math.atan2(-dx, -dz) - (k.sladd ? Math.atan2(-k.vx, -k.vz) : k.rikt))
      u.styr = ratt(k, ((-2 * Math.sin(fel)) / d) * Math.max(3, k.fart) * 1.05, val.arstid)
      m.rattat = u.styr

      // Med turbo får det gå undan på raksträckan, men inte in i nästa kurva
      const tak = k.turbo > 0 ? Math.min(m.kurvtak + 1, m.hinder) : m.tak
      if (k.fart > tak + 0.1) u.gas = 0
      if (k.fart > tak + 2 && !k.sladd) u.broms = klamp((k.fart - tak - 2) / 2, 0.2, 1)
      if (k.fart > m.hinder + 0.8 && !k.sladd) u.broms = Math.max(u.broms, klamp((k.fart - m.hinder) / 3, 0.2, 0.8))
      // Räcker inte ratten till så går det för fort
      const over = Math.abs(u.styr) > 0.96 && k.fart > 5 && !k.sladd ? Math.abs((2 * Math.sin(fel)) / d) * k.fart / maxGir(k.fart, vinter) : 0
      if (over > 1.15) { u.gas = 0; u.broms = Math.max(u.broms, klamp(over - 1.15, 0, 0.8)) }

      // Sladden: in i kurvan i god tid, ut när den rätar ut sig. Varje kurva bestäms en gång
      let krok = 0, kvar = 0
      for (let e = 0; e < 14; e += 2) { krok += vid(k.s + k.fart * 0.25 + e).krok / 7; kvar += vid(k.s + e * 0.6).krok / 7 }
      const kurva = Math.abs(krok) > 0.05
      if (kurva && !m.kurva && k.fart > 7.5 && k.mal === null && !k.luft && !m.hoppar && Math.abs(fel) < 0.5) { m.kurva = true; if (m.rnd() < Math.max(sladdar, m.jakt * 0.8) * LYNNE[k.forare].sladd) m.sladd = -tecken(krok) } else if (!kurva && Math.abs(kvar) < 0.045) m.kurva = false
      if (m.sladd && ((Math.abs(kvar) < 0.045 && k.sladdtid > 0.3) || k.fart < 5 || m.hoppar)) m.sladd = 0
      if (m.sladd) { u.sladd = true; u.broms = 0; u.gas = 1; if (!k.sladd) u.styr = m.sladd }
      return u
    }
  }
}
