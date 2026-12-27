/**
 * Loppet: knyter ihop banan, fysiken, sakerna och förarna till ett spel med start, varv och målgång. Ren räkning i fasta steg.
 *
 *   const lopp = skapaLopp(val)                         bygger banan om den inte redan finns
 *   lopp.steg({ 0: styrdon.las(lopp.tid) })             en gång per STEG. Spelaren är alltid kart 0
 *   for (const h of lopp.handelser()) ...               en gång per bild. Listan återanvänds, spara den inte
 *
 * Skedena: inflygning (kan hoppas över) → nedrakning → kor → mal (spelaren är framme, resten kör in) → slut. Efter slut går det bra att
 * fortsätta stega: kartarna rullar vidare bakom resultatet. I fri körning är loppet slut när allt är hittat.
 *
 * Varven räknas på sträckan man kört längs banan, framåt minus bakåt. Att backa över mållinjen eller åka i ring ger alltså ingenting, och
 * den som lyfts tillbaka hamnar där den senast var på vägen.
 */
import { skapaBana } from './bana'
import { TURBOFART, nyKart, skapaFysik, vinkel } from './fysik'
import { skapaForare, type Synfalt } from './forare'
import { TRE, skapaSaker } from './saker'
import { skapaSiggerunda } from './sigge'
import { bit, hoppVid, langs, olikaPlan } from './vaning'
import { FORARE, STEG, TOPPFART, type Bana, type Fas, type ForarId, type Handelse, type Kart, type Lopp, type Loppval, type Spoke, type Styrning } from './typer'
import { slump } from '../../varld/slump'

export const INFLYGNING = 5.5 // sekunder, lika lång som kamerans svep
export const NEDRAKNING = 3.6 //  trean kommer efter 0,6
const EFTERSPEL = [3.5, 7] as const // så länge visas målgången som minst, och så länge väntar man på de andra
const VANTAN = 45 //             så länge får spelaren stå still när alla andra är framme innan loppet bryts

/** Rivstarten: gasen ska ner lite efter ettan. Sekunder före startskottet: tidigast, bäst, senast. */
const RIVSTART = [1.15, 0.6, 0.08] as const
const RIVTURBO = [0.2, 0.6] as const
const SPINNTID = 0.9

const HITTR = 1.35 // så nära en gömd bulle ska man komma
const INSPELNING = 6 // steg mellan lägena i ett spöke, 20 per sekund
/** Sekunder innan man lyfts tillbaka: står fast med gasen nere, kör åt fel håll, kommer ingen vart. */
const FAST = 2.2, BAKVAND = 3.5, INGENVART = 7
/** Den som landat på vägen under ett stort hopp hinner se var den hamnade, sedan lyfts den tillbaka till satsen. */
const MISSAT = 0.7
const FREDAD = 1.5
/** Tillbaka-knappen sitter bredvid sladd och sak: den som är på väg åt rätt håll måste hålla in den, och en gång var tredje sekund räcker. */
const HALLTID = 0.6, LYFTVILA = 3

/** Den snabbaste föraren med turbo och vindsug, m/s. */
const FORTAST = TOPPFART * Math.max(...Object.values(FORARE).map((f) => f.topp)) * TURBOFART * 1.035
/** Så fort kan det som allra mest gå: högsta fart hela vägen och alla genvägar varje varv. En riktigt bra förare behöver ungefär halva tiden till. */
export function minstaTider(b: Bana, varv: number) {
  const ett = (b.langd - b.regler.genvag) / FORTAST, kvar = b.gomda.map(([x, z]) => ({ x, z, d: Math.hypot(x - b.start[0].x, z - b.start[0].z) }))
  // Bullarna: det kortaste nätet mellan starten och alla tio. Ingen runda kan vara kortare. Man når dem på lite håll
  let nat = 0
  while (kvar.length) {
    const p = kvar.sort((a, c) => c.d - a.d).pop()!
    nat += Math.max(0, p.d - 2 * HITTR)
    for (const q of kvar) q.d = Math.min(q.d, Math.hypot(q.x - p.x, q.z - p.z))
  }
  return { varv: ett, lopp: ett * varv, bullar: nat / FORTAST }
}

export interface Extra {
  /** Även kart 0 körs av datorn: för provkörningar, eller ett lopp att titta på bakom menyn. */
  dator?: boolean
  /** Ett lopp utan Sigge, för jämförelser i proven. */
  utanSigge?: boolean
}

/** Det loppet minns om en kart. */
interface Minne {
  s: number
  /** Sträckan när karten senast var på vägen, och platsen (för fri körning där man kan vara långt från slingan). */
  vags: number
  plats: { x: number; z: number; rikt: number; s?: number }[]
  platstid: number
  varvstart: number
  still: number
  bak: number
  langst: number
  ingen: number
  sak: boolean
  /** Hur länge tillbaka-knappen hållits inne. Oändligt = redan använd, släpp först. */
  hall: number
  lyft: number
  /** Sekunder sedan den tog i marken under ett stort hopp, 0 = inte där. */
  missat: number
  /** När gasen trycktes ner under nedräkningen, NaN = uppe. */
  gas: number
  imal: boolean
}

export function skapaLopp(val: Loppval, bana: Bana = skapaBana(val.arstid, val.lage, false, val.bana), extra: Extra = {}): Lopp {
  const rnd = slump(val.fro), tavling = val.lage === 'lopp', fri = val.lage === 'fri', L = bana.langd, { regler } = bana
  /** Fri körning med bullar att leta efter går över hela gatan. Utan dem åker man banan runt, och då lyfts man tillbaka längs den som i ett lopp. */
  const letar = fri && bana.gomda.length > 0, VAGEN = Math.max(4.6, bana.bredast + 0.8)
  const fysik = skapaFysik(bana, { arstid: val.arstid, hjalpratt: val.hjalpratt }), saker = skapaSaker(bana, fysik, { lage: val.lage, svarighet: val.svarighet }, rnd)
  const katt = extra.utanSigge || (fri ? bana.siggefri === null : !bana.sigge.length) ? null : skapaSiggerunda(bana, val.lage, tavling ? val.varv : 1, slump(val.fro + 1414)), sigge = (fysik.fredad = katt?.lage ?? null)
  const gang = skapaForare(bana, { arstid: val.arstid, svarighet: val.svarighet, fro: val.fro })
  const varv = (d: number) => { d %= L; return d > L / 2 ? d - L : d < -L / 2 ? d + L : d }

  // --- Startfältet: spelaren längre bak ju svårare det är, resten i slumpad ordning ---------------------------------
  const andra = (Object.keys(FORARE) as ForarId[]).filter((f) => f !== val.forare)
  for (let i = andra.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [andra[i], andra[j]] = [andra[j], andra[i]] }
  const antal = tavling ? 6 : 1, min = !tavling ? 0 : extra.dator ? Math.floor(rnd() * 6) : { lugn: 2, lagom: 3, vild: 5 }[val.svarighet]
  const karts: Kart[] = Array.from({ length: antal }, (_, i) => nyKart(i, i ? andra[i - 1] : val.forare, i === 0 && !extra.dator, bana.start[i === 0 ? min : i <= min ? i - 1 : i]))
  const minnen: Minne[] = karts.map((k) => {
    const q = bana.narmast(k.x, k.z, bana.korsar ? bit(bana, k.s) : undefined)
    k.s = q.s; k.sida = q.sida; k.strack = varv(q.s); k.y = bana.hojd(k.x, k.z, bana.korsar ? bana.profil(q.s) : undefined)
    return { s: q.s, vags: k.strack, plats: [], platstid: 0, varvstart: 0, still: 0, bak: 0, langst: k.strack, ingen: 0, sak: false, hall: 0, lyft: -99, missat: 0, gas: NaN, imal: false }
  })
  const ordning = karts.map((k) => k.id).sort((a, b) => karts[b].strack - karts[a].strack)
  ordning.forEach((id, i) => { karts[id].plats = i + 1 })
  const jag = karts[0], jm = minnen[0]

  let fas: Fas = 'inflygning', nu = -Math.round((INFLYGNING + (fri ? 0 : NEDRAKNING)) / STEG), malgang = Infinity, sistaIn = 0, sistFram = 0, bastaStrack = jag.strack
  let ut: Handelse[] = [], gamla: Handelse[] = []
  const tid = () => nu * STEG
  const hittade = bana.gomda.map(() => false)
  const syn: Synfalt = { karts, foremal: saker.foremal, paket: saker.paket, traffad: saker.traffad, tid: 0, manniska: extra.dator ? null : jag, sigge }

  // --- Styrningen ----------------------------------------------------------------------------------------------------
  const TOMMA: Styrning = { styr: 0, gas: 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false }, vantar: Styrning = { ...TOMMA }, rullar: Styrning = { ...TOMMA, broms: 0.25 }
  const styrningar: Styrning[] = karts.map(() => TOMMA)

  function startskott() {
    fas = 'kor'
    ut.push({ typ: 'rakna', n: 0 })
    if (fri) return
    for (const k of karts) {
      // Datorförarna har olika mycket tur, spelaren har fingret
      const fore = k.id === 0 && !extra.dator ? -jm.gas : rnd() < { lugn: 0.15, lagom: 0.4, vild: 0.75 }[val.svarighet] ? RIVSTART[2] + rnd() * 0.9 : NaN
      if (fore >= RIVSTART[2] && fore <= RIVSTART[0]) {
        const traff = 1 - Math.abs(fore - RIVSTART[1]) / (RIVSTART[0] - RIVSTART[2])
        fysik.turbo(k, RIVTURBO[0] + (RIVTURBO[1] - RIVTURBO[0]) * traff, ut, 0.5 + 0.5 * traff)
        ut.push({ typ: 'rivstart', kart: k.id, lyckad: true })
      } else if (fore > RIVSTART[0] && val.svarighet === 'vild' && !val.hjalpratt) {
        // Den som gasar för tidigt missar bara rivstarten. På vild får man hjulspinn också
        fysik.hjulspinn(k, SPINNTID)
        ut.push({ typ: 'rivstart', kart: k.id, lyckad: false })
      }
    }
    if (val.lage === 'tid') saker.ge(jag, 'bullar', TRE)
  }

  // --- Tillbaka till banan --------------------------------------------------------------------------------------------------
  const P = { x: 0, z: 0, rikt: 0 }
  const ledigt = (k: Kart, x: number, z: number, r: number, s: number) => {
    for (const o of karts) if (o !== k && Math.hypot(o.x - x, o.z - z) < r && !olikaPlan(bana, o.s, s, 20)) return false
    for (const f of saker.foremal) if (f.slag === 'pol' && Math.hypot(f.x - x, f.z - z) < 2.2 && !olikaPlan(bana, f.s, s, 20)) return false
    if (sigge && Math.hypot(sigge.x - x, sigge.z - z) < 3.5 && !olikaPlan(bana, sigge.s, s, 20)) return false
    return true
  }
  function lyft(k: Kart) {
    const m = minnen[k.id]
    if (letar) {
      // Där man senast körde på asfalten, en liten stund innan det gick fel
      let p = m.plats[0] ?? bana.start[0]
      m.plats.length = Math.min(1, m.plats.length) // den platsen är bra, spara den om det går fel igen
      if (sigge && Math.hypot(sigge.x - p.x, sigge.z - p.z) < 3) p = { ...bana.punkt(sigge.s - 6), s: sigge.s - 6 } // om inte Sigge satt sig där
      fysik.placera(k, p.x, p.z, p.rikt, p.s)
    } else {
      let s = m.vags - 1.5
      for (let i = 0; i < 12; i++, s -= 2.2) {
        // Aldrig mitt i ett stort hopp: då finns ingen mark att stå på, eller för lite sats
        const h = hoppVid(bana, s)
        if (h) s += langs(bana, s, h.sats)
        const q = bana.punkter[Math.floor((((s % L) + L) % L) / (L / bana.punkter.length)) % bana.punkter.length]
        bana.punkt(s, q.spar, P)
        if (ledigt(k, P.x, P.z, 2.4, s)) break
      }
      fysik.placera(k, P.x, P.z, P.rikt, s)
      k.strack = m.vags = s
    }
    const q = bana.narmast(k.x, k.z, bana.korsar ? bit(bana, k.s) : undefined)
    k.s = m.s = q.s
    k.sida = q.sida
    k.fred = Math.max(k.fred, FREDAD)
    m.still = m.bak = m.ingen = m.missat = 0
    gang.nolla(k)
    ut.push({ typ: 'tillbaka', kart: k.id })
  }

  /** Håller reda på vägen och känner igen den som sitter fast, vänt fel eller snurrar runt i en trädgård. */
  function passa(k: Kart, st: Styrning) {
    const m = minnen[k.id], vill = !k.manniska || st.gas > 0.3 || st.broms > 0.3, fart = Math.abs(k.fart), pa = k.underlag === 'asfalt' || k.underlag === 'sten'
    // Den som nuddade marken strax före landningen men rullade upp på den har klarat hoppet
    if (m.missat > 0 && framme(k)) m.missat = 0
    // Klockan går även om man skuttar: annars kan man hålla sig kvar där nere
    if (bana.hopp.length && (m.missat > 0 || (!k.luft && missade(k)))) { if ((m.missat += STEG) > MISSAT) lyft(k); return }
    if (letar) {
      if ((m.platstid -= STEG) <= 0 && pa && k.fart > 3 && !k.luft && fritt(k)) { m.platstid = 0.5; m.plats.push({ x: k.x, z: k.z, rikt: k.rikt, s: k.s }); if (m.plats.length > 3) m.plats.shift() }
    } else if (pa && Math.abs(k.sida) < VAGEN && !k.luft && !k.felhall) m.vags = k.strack
    if (k.snurr > 0 || k.luft) return
    m.still = vill && fart < 0.8 ? m.still + STEG : fart > 1.5 ? 0 : m.still
    // Fel väg i en korsning räknas som fel håll: då står sträckan stilla hur långt man än kör
    m.bak = !fri && (k.felhall || (bana.korsar && Math.abs(varv(k.s - m.s)) > regler.kliv)) ? m.bak + STEG : 0
    if (k.strack > m.langst + 1 || fri || !vill) { m.langst = Math.max(m.langst, k.strack); m.ingen = 0 } else m.ingen += STEG
    if (m.still > (fri ? 5 : FAST) || m.bak > BAKVAND || m.ingen > INGENVART) lyft(k)
  }
  /** Står den på vägen under ett stort hopp, eller bredvid landningen på andra sidan bandet? */
  function missade(k: Kart) {
    for (const h of bana.hopp) {
      const d = langs(bana, h.kant, k.s), bort = langs(bana, h.kant, h.landning)
      if (d > 0.4 && (d < bort || (d < bort + 14 && Math.abs(k.sida) > h.bredd))) return true
    }
    return false
  }
  /** Mitt på landningen: dit når ingen från vägen under. */
  const framme = (k: Kart) => bana.hopp.some((h) => { const d = langs(bana, h.landning, k.s); return d >= 0 && d < 14 && Math.abs(k.sida) <= bana.ramper[h.ramp].bredd / 2 })
  /** Finns det plats runt karten? Bara sådana ställen är värda att minnas. */
  function fritt(k: Kart) {
    const { vaggar, stolpar } = bana.nara(k.x, k.z, 1.2)
    for (const s of stolpar) if (Math.hypot(s.x - k.x, s.z - k.z) < s.r + 1.1) return false
    for (const w of vaggar) {
      const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((k.x - w.a[0]) * ex + (k.z - w.a[1]) * ez) / (ex * ex + ez * ez || 1)))
      if (Math.hypot(k.x - w.a[0] - ex * t, k.z - w.a[1] - ez * t) < 1.5) return false
    }
    return true
  }

  // --- Varven och placeringen ---------------------------------------------------------------------------------------------
  function rakna(k: Kart) {
    const m = minnen[k.id], d = varv(k.s - m.s)
    if (Math.abs(d) > regler.kliv && (!fri || letar)) return // en längre genväg räknas inte förrän man är tillbaka där man var. I fri körning får man byta väg
    m.s = k.s
    k.strack += d
    if (fri) return
    // Över linjen, och nere på vägen: den som hoppar över triangeln får sitt varv när den landat
    const mal = (k.varv + 1) * L
    if (k.mal === null && fas !== 'slut' && k.strack >= mal && Math.abs(k.sida) < VAGEN + 0.2) {
      const nar = tid() - (d > 0 && d < 1 ? Math.min(1, (k.strack - mal) / d) * STEG : 0), t = nar - m.varvstart
      m.varvstart = nar
      k.varv++
      const rekord = val.lage === 'tid' && t < Math.min(val.spoke?.tid ?? Infinity, val.rekord ?? Infinity, k.bastaVarv ?? Infinity)
      // Finns det ett rekord men inget spöke (banan har flyttats sedan dess) blir dagens bästa varv spöket
      if (val.lage === 'tid') { if (rekord || t < Math.min(val.spoke?.tid ?? Infinity, basta?.tid ?? Infinity)) sparaSpoke(t); inspelat.length = 0; inspelat.hel = true; band = 0 }
      k.bastaVarv = Math.min(k.bastaVarv ?? Infinity, t)
      ut.push({ typ: 'varv', kart: k.id, varv: k.varv, tid: t, rekord })
      if (k.varv >= val.varv) { k.mal = nar; k.varvtid = t; k.sak = null; k.antal = k.lottar = 0; sistaIn = tid(); return }
      if (k.varv === val.varv - 1) ut.push({ typ: 'sistaVarvet', kart: k.id })
      if (val.lage === 'tid') saker.ge(k, 'bullar', TRE)
    }
    if (k.mal === null) k.varvtid = Math.max(0, tid() - m.varvstart)
  }

  /** Den som är i mål före den som kör, sedan sträckan. Några decimeter tröghet, så att siffran inte fladdrar när två ligger jämsides. */
  const fore = (a: Kart, b: Kart) => (a.mal !== null || b.mal !== null ? (a.mal ?? Infinity) < (b.mal ?? Infinity) : a.strack > b.strack + 0.4)
  function rangordna() {
    for (let i = 1; i < ordning.length; i++) for (let j = i; j > 0 && fore(karts[ordning[j]], karts[ordning[j - 1]]); j--) { const a = ordning[j]; ordning[j] = ordning[j - 1]; ordning[j - 1] = a }
    for (let i = 0; i < ordning.length; i++) karts[ordning[i]].plats = i + 1
    for (const k of karts) if (k.mal !== null && !minnen[k.id].imal && !fri) { minnen[k.id].imal = true; ut.push({ typ: 'mal', kart: k.id, plats: k.plats, tid: k.mal }) }
  }

  // --- Spöket ----------------------------------------------------------------------------------------------------------------
  const inspelat: number[] & { hel?: boolean } = Object.assign([] as number[], { hel: true })
  let band = 0 // steg sedan varvet började
  let basta: Spoke | null = null
  const S = { x: 0, y: 0, z: 0, rikt: 0 }
  let spokeSyns = false
  /** Sista läget dras ut till en hel lucka, så att spöket går i mål i samma fart som man själv gjorde. */
  function sparaSpoke(t: number) {
    const n = inspelat.length, u = band % INSPELNING, k = u ? INSPELNING / u : 1
    if (!inspelat.hel || n < 8) return
    const ut_ = (nu_: number, i: number) => inspelat[n - 4 + i] + (nu_ - inspelat[n - 4 + i]) * k
    const data = [...inspelat, ut_(jag.x, 0), ut_(jag.y, 1), ut_(jag.z, 2), jag.rikt]
    // Ett långt varv blir många lägen: millimetrar räcker, annars ryms det inte i webbläsarens minne
    basta = { tid: t, forare: jag.forare, arstid: val.arstid, ...(bana.id === 'gatan' ? { data } : { bana: bana.id, data: data.map((v) => Math.round(v * 1e3) / 1e3) }) }
  }
  function stegSpoke() {
    if (fas === 'kor' && jag.mal === null) {
      if (band++ % INSPELNING === 0) { if (inspelat.length < 20 * 4 * regler.spoktid) inspelat.push(jag.x, jag.y, jag.z, jag.rikt); else inspelat.hel = false }
    }
    const d = (basta ?? val.spoke)?.data, u = Math.max(0, jag.varvtid) / (INSPELNING * STEG), i = Math.floor(u) * 4
    spokeSyns = !!d && (fas === 'nedrakning' || fas === 'kor') && jag.mal === null && i + 7 < d.length
    if (!d || !spokeSyns) return
    const t = u - Math.floor(u)
    S.x = d[i] + (d[i + 4] - d[i]) * t; S.y = d[i + 1] + (d[i + 5] - d[i + 1]) * t; S.z = d[i + 2] + (d[i + 6] - d[i + 2]) * t
    S.rikt = vinkel(d[i + 3] + vinkel(d[i + 7] - d[i + 3]) * t)
  }

  // --- Slutet ------------------------------------------------------------------------------------------------------------------
  /** De som inte hunnit fram får den tid de var på väg mot, så att tabellen blir hel. Spelaren får ingen påhittad tid. */
  function avsluta() {
    fas = 'slut'
    if (!tavling) return
    let sist = tid()
    for (const id of ordning) {
      const k = karts[id]
      if (k.mal !== null || k === jag) continue
      const kvar = val.varv * L - k.strack
      sist = Math.max(sist + 0.1 + rnd() * 0.2, tid() + kvar / Math.max(9, (k.strack / Math.max(10, tid())) * 1.02))
      minnen[id].imal = true
      k.mal = sist
      k.sak = null
      k.lottar = 0
    }
    rangordna()
  }
  function slutet() {
    if (fas === 'kor') {
      if (jag.mal !== null) { fas = 'mal'; malgang = tid() } else if (tavling) {
        if (jag.strack > bastaStrack + 3) { bastaStrack = jag.strack; sistFram = tid() }
        const andraKlara = karts.every((k) => k === jag || k.mal !== null)
        if ((andraKlara && tid() - Math.max(sistFram, sistaIn) > VANTAN) || tid() > regler.langst) avsluta() // ett lopp tar slut även om någon bara åker i ring
      }
    } else if (fas === 'mal') {
      const t = tid() - malgang
      if (t > EFTERSPEL[1] || (t > EFTERSPEL[0] && karts.every((k) => k.mal !== null))) avsluta()
    }
  }

  function leta() {
    for (let i = 0; i < hittade.length; i++) {
      if (hittade[i] || Math.hypot(bana.gomda[i][0] - jag.x, bana.gomda[i][1] - jag.z) > HITTR || jag.y - bana.hojd(jag.x, jag.z, jag.y) > 1.4) continue
      hittade[i] = true
      let kvar = 0
      for (const h of hittade) if (!h) kvar++
      ut.push({ typ: 'hittade', kart: 0, nr: i, kvar })
      if (!kvar) { jag.mal = tid(); jag.sak = null; jag.lottar = 0; jm.imal = true }
    }
  }

  rangordna()
  stegSpoke()
  return {
    val, bana, karts, sigge, foremal: saker.foremal, losa: fysik.losa, paket: saker.paket, hittade, ordning,
    get fas() { return fas },
    get tid() { return tid() },
    get spokeLage() { return spokeSyns ? S : null },
    steg(in_) {
      const forra = tid()
      nu++
      const t = tid(), st = in_[0]
      syn.tid = t

      // Skedena fram till starten
      if (fas === 'inflygning' && t >= (fri ? 0 : -NEDRAKNING)) { if (fri) startskott(); else fas = 'nedrakning' }
      if (fas === 'nedrakning') {
        for (let n = 3; n > 0; n--) if (forra < -n && t >= -n) ut.push({ typ: 'rakna', n: n as 1 | 2 | 3 })
        if (st && st.gas > 0.4) { if (Number.isNaN(jm.gas)) jm.gas = t } else jm.gas = NaN
        if (nu >= 0) startskott()
      }

      const igang = fas === 'kor' || fas === 'mal' || fas === 'slut'
      for (const k of karts) {
        const m = minnen[k.id], egen = k === jag && !extra.dator
        if (!igang) { vantar.styr = egen ? st?.styr ?? 0 : 0; styrningar[k.id] = egen ? vantar : TOMMA; continue }
        // Efter målgången tar datorn ratten. I fri körning kan man vara var som helst, då rullar karten bara ut,
        // utan broms när den stannat, annars backar den iväg. Datorn tar också över om loppet brutits innan man kom fram
        if (fri) rullar.broms = k.fart > 0.4 ? 0.25 : 0
        const s = (styrningar[k.id] = egen && k.mal === null && fas !== 'slut' ? st ?? TOMMA : fri ? rullar : gang.styr(k, syn))
        if (k.mal === null && fas !== 'slut') {
          if (s.sak && !m.sak) saker.anvand(k, karts, s.bakat, t, ut)
          if (!s.tillbaka) m.hall = 0
          else if (k.snurr <= 0 && t - m.lyft > LYFTVILA) {
            const bra = k.manniska && k.fart > 3 && !k.felhall && (k.underlag === 'asfalt' || k.underlag === 'sten')
            if ((m.hall += STEG) > (bra ? HALLTID : 0)) { lyft(k); m.lyft = t; m.hall = -Infinity }
          }
        }
        m.sak = s.sak
      }

      katt?.steg(karts, fas === 'kor' || fas === 'mal')
      fysik.steg(karts, styrningar, ut)
      if (igang) {
        for (const k of karts) { rakna(k); passa(k, styrningar[k.id]) }
        saker.steg(karts, t, ut)
        if (fri && fas === 'kor') leta()
        rangordna()
        slutet()
      }
      if (val.lage === 'tid') stegSpoke()
    },
    handelser() {
      const h = ut
      ut = gamla
      ut.length = 0
      gamla = h
      return h
    },
    hoppaOver() { if (fas === 'inflygning') nu = fri ? -1 : -Math.round(NEDRAKNING / STEG) - 1 },
    nyttSpoke: () => basta,
    get minst() { return minstaTider(bana, val.varv) }
  }
}
