/**
 * Sakerna: paketen på vägen, lotteriet och det man gör med det man får. Ren räkning, all slump kommer utifrån.
 *
 *   const saker = skapaSaker(bana, fysik, { lage, svarighet }, rnd)
 *   saker.anvand(k, karts, bakat, tid, ut)     när någon trycker på sakknappen
 *   saker.steg(karts, tid, ut)                 en gång per STEG, efter fysiken
 *
 * Ingen träff kostar mer än en dryg sekund, den som just träffats är fredad en stund, och reflexvästen stoppar allt.
 */
import { korsar, studsa, tryckUt, vinkel, type Fysik } from './fysik'
import { bit, hoppVid, olikaPlan, skilda } from './vaning'
import { STEG, type Bana, type Foremal, type Handelse, type Kart, type Narmast, type SakId, type Spellage, type Svarighet } from './typer'

// --- Talen -----------------------------------------------------------------------------------------

export const TRE = 3 //          bullar i "tre bullar" och per varv i tidskörning
const BULLTURBO = 1.3
const VASTTID = 6
const FIKATID = 2
const LOTTID = 1.2 //            så länge snurrar lotteriet
const PAKETVILA = 3 //           sekunder tills ett taget paket är tillbaka
const PAKETR = 1.05 //           från kartens mitt till paketets
const TAGVILA = 0.5 //           två paket i bredd: man får bara ta det ena
/** Sekunder snurr per träff, och så länge man är fredad efteråt. */
const SNURR: Record<Foremal['slag'], number> = { boll: 1.1, klippare: 1.15, pol: 0.9 }
const FRED = 1.8
const EGENFRED = 0.45 //         sekunder innan det man själv kastat kan träffa en

const BOLLFART = 15 //           utöver kartens egen fart
const BOLLR = 0.2
const BOLLIV = 3.4
const BOLLSTUDSAR = 4 //         mot väggar, sedan spricker den
const SIKTE = 0.21 //            radianer: så mycket hjälper siktet till mot den som är nästan mitt framför
const SIKTEBAK = 0.4 //          bakåt ser man inte lika bra, då hjälper det till mer
const KASTRACKVIDD = 25 //       är ingen inom så många meter framför men någon bakom flyger ballongen bakåt av sig själv
/** Så mycket böjer ballongen av i luften mot den den siktades på, rad/s och som mest totalt. Inte på vild. */
const BOLLGIR = 0.75, BOLLSVANG = 0.27
export const POLR = 1.25
const POLLIV = 14
const POLTRAFFAR = 2 //          sedan är fläcken uttorkad
export const KLIPPFART = 17
const KLIPPGIR = 3.8 //          rad/s: hinner runt hårnålen
const KLIPPLIV = 9
const MAX = 10 //                av varje slag på banan, bilden ritar tolv
const FIKAVILA = 18 //           sekunder mellan två fikapauser

type Vikter = Record<SakId, number>
/** Chansen till varje sak efter placering. De främsta får försvar, de sista får fart och fika. */
const LOTT: readonly Vikter[] = [
  { bulle: 2.4, bullar: 0, boll: 1.5, pol: 3.8, klippare: 0, vast: 2.4, fika: 0 },
  { bulle: 2.6, bullar: 0.3, boll: 3.6, pol: 2, klippare: 1, vast: 1.6, fika: 0 },
  { bulle: 3.2, bullar: 1, boll: 3, pol: 1.2, klippare: 2.2, vast: 1.2, fika: 0 },
  { bulle: 3.2, bullar: 1.8, boll: 2.2, pol: 0.6, klippare: 2.8, vast: 1, fika: 0 },
  { bulle: 2.6, bullar: 3.4, boll: 1.2, pol: 0.2, klippare: 2.6, vast: 0.6, fika: 1.2 },
  { bulle: 2, bullar: 4.4, boll: 0.8, pol: 0, klippare: 2.2, vast: 0.5, fika: 2 }
]
/** I fri körning finns ingen att jaga. */
const LOTT_FRI: Vikter = { bulle: 3, bullar: 2.5, boll: 3, pol: 1, klippare: 0, vast: 0.8, fika: 0 }

// --- Det som rör sig ---------------------------------------------------------------------------------

interface Sak extends Foremal { vx: number; vy: number; vz: number; alder: number; rakna: number; offer: number; fart: number; nar: Narmast; svang: number }

export interface Sakval { lage: Spellage; svarighet: Svarighet }
export interface Saker {
  readonly foremal: readonly Foremal[]
  /** Per paketplats: sekunder tills det är tillbaka, 0 = framme. */
  readonly paket: readonly number[]
  /** Per kart-id: loppets tid när den senast träffades av något. Datorförarna låter den som nyss fått en smäll vara. */
  readonly traffad: readonly number[]
  ge(k: Kart, sak: SakId | null, antal?: number): void
  /** Använder saken man har. Ger false om det inte går just nu. */
  anvand(k: Kart, karts: readonly Kart[], bakat: boolean, tid: number, ut: Handelse[]): boolean
  steg(karts: readonly Kart[], tid: number, ut: Handelse[]): void
}

const varv = (d: number, langd: number) => { d %= langd; return d > langd / 2 ? d - langd : d < -langd / 2 ? d + langd : d }

export function skapaSaker(bana: Bana, fysik: Fysik, val: Sakval, rnd: () => number): Saker {
  const foremal: Sak[] = [], traffad: number[] = [], tagvila: number[] = [], P = { x: 0, z: 0, rikt: 0 }
  // I tidskörning finns inga paket alls: man får tre bullar per varv
  const paket = bana.paket.map(() => (val.lage === 'tid' ? Infinity : 0))
  let nr = 1, senasteFika = -99

  const ge: Saker['ge'] = (k, sak, antal = sak === 'bullar' ? TRE : 0) => { k.sak = sak; k.antal = antal; k.lottar = 0 }

  function lotta(k: Kart, karts: readonly Kart[], tid: number): SakId {
    let vikter = LOTT_FRI
    if (val.lage === 'lopp') {
      // Placeringen avgör, men den som är långt efter räknas ett steg längre ner och den som ligger i täten av en klunga ett steg upp
      let forst = -Infinity
      for (const o of karts) forst = Math.max(forst, o.strack)
      const efter = forst - k.strack, rad = k.plats - 1 + (efter > 55 ? 1 : 0) - (efter < 9 && k.plats > 2 ? 1 : 0)
      vikter = LOTT[Math.min(LOTT.length - 1, Math.max(0, rad))]
    }
    const fika = val.lage === 'lopp' && k.plats >= karts.length - 1 && tid > 9 && tid - senasteFika > FIKAVILA && (k.manniska || val.svarighet !== 'lugn')
    let summa = 0
    for (const s in vikter) if (s !== 'fika' || fika) summa += vikter[s as SakId]
    let r = rnd() * summa
    for (const s in vikter) if ((s !== 'fika' || fika) && (r -= vikter[s as SakId]) < 0) return s as SakId
    return 'bulle'
  }

  const lagg = (slag: Foremal['slag'], k: Kart, x: number, y: number, z: number, rikt: number, liv: number): Sak => {
    let antal = 0, aldst = -1
    foremal.forEach((f, i) => { if (f.slag === slag) { antal++; if (aldst < 0) aldst = i } })
    if (antal >= MAX) foremal.splice(aldst, 1)
    const f: Sak = { id: nr++, slag, x, y, z, rikt, agare: k.id, liv, vx: 0, vy: 0, vz: 0, alder: 0, rakna: 0, offer: -1, fart: 0, nar: { s: k.s, sida: k.sida, i: -1 }, svang: 0 }
    // På en bana som korsar sig själv ärver den kastarens plats längs vägen
    if (bana.korsar) { f.nar.i = bit(bana, k.s); f.s = k.s; f.sida = k.sida }
    foremal.push(f)
    return f
  }

  /** Var på banan den är nu, när det spelar roll. */
  function folj(f: Sak) {
    if (!bana.korsar) return
    bana.narmast(f.x, f.z, f.nar.i, f.nar)
    f.s = f.nar.s; f.sida = f.nar.sida
  }
  /** Marken under den. Över ett stort hopp följer den bågen som kartarna tar. */
  const under = (f: Sak, y: number) => { const g = bana.hojd(f.x, f.z, y); return bana.hopp.length && hoppVid(bana, f.nar.s) ? Math.max(g, bana.profil(f.nar.s)) : g }

  /** Ligger någon inom kasthåll åt det hållet? Bredare än siktet, för vägen svänger. */
  function nagon(k: Kart, karts: readonly Kart[], tecken: number) {
    for (const o of karts) {
      if (o === k || o.mal !== null) continue
      const d = varv(o.s - k.s, bana.langd) * tecken
      if (d > 1 && d < KASTRACKVIDD) return true
    }
    return false
  }

  /** Den som är närmast mitt framför, inom 26 m. Vattenballongen kastas lite före den. */
  let siktad = -1
  function sikta(k: Kart, karts: readonly Kart[], rikt: number, fart: number, sikte: number) {
    let bast = sikte, ut = rikt
    siktad = -1
    for (const o of karts) {
      if (o === k || o.mal !== null) continue
      const d = Math.hypot(o.x - k.x, o.z - k.z)
      if (d > 26 || d < 1 || skilda(bana, o.s, k.s, 45)) continue
      const t = d / Math.max(8, fart - o.fart * Math.cos(o.rikt - rikt)), dx = o.x + o.vx * t - k.x, dz = o.z + o.vz * t - k.z, fel = vinkel(Math.atan2(-dx, -dz) - rikt)
      if (Math.abs(fel) < bast) { bast = Math.abs(fel); ut = rikt + fel; siktad = o.id }
    }
    return ut
  }

  const anvand: Saker['anvand'] = (k, karts, bakat, tid, ut) => {
    const { sak } = k
    if (!sak || k.lottar > 0 || k.snurr > 0 || k.mal !== null) return false
    const fx = -Math.sin(k.rikt), fz = -Math.cos(k.rikt)
    ut.push({ typ: 'anvande', kart: k.id, sak })
    if (sak !== 'bullar' || --k.antal <= 0) { k.sak = null; k.antal = 0 }
    switch (sak) {
      case 'bulle': case 'bullar': fysik.turbo(k, BULLTURBO, ut, 1); break
      case 'vast': k.vast = VASTTID; break
      case 'boll': {
        const bak = bakat || (val.lage === 'lopp' && !nagon(k, karts, 1) && nagon(k, karts, -1))
        const t = bak ? -1 : 1, fart = bak ? 13 : Math.max(0, k.fart) + BOLLFART, rikt = sikta(k, karts, bak ? vinkel(k.rikt + Math.PI) : k.rikt, fart, bak ? SIKTEBAK : SIKTE)
        const f = lagg('boll', k, k.x + fx * 0.9 * t, k.y + 0.8, k.z + fz * 0.9 * t, vinkel(rikt), BOLLIV)
        f.vx = -Math.sin(rikt) * fart
        f.vz = -Math.cos(rikt) * fart
        f.vy = 1.7
        f.offer = val.svarighet === 'vild' ? -1 : siktad
        break
      }
      case 'pol': { const x = k.x - fx * 2, z = k.z - fz * 2; lagg('pol', k, x, bana.hojd(x, z, k.y), z, rnd() * 6.28, POLLIV); break }
      case 'klippare': {
        // Framför nosen, men aldrig på andra sidan en vägg: då börjar den under karten i stället
        const w = bana.nara(k.x, k.z, 1.8).vaggar.some((v) => korsar(k.x, k.z, k.x + fx * 1.9, k.z + fz * 1.9, v)) ? 0 : 1.5
        const x = k.x + fx * w, z = k.z + fz * w, f = lagg('klippare', k, x, bana.hojd(x, z, k.y), z, k.rikt, KLIPPLIV)
        f.fart = Math.max(6, k.fart + 1)
        f.offer = framfor(f, karts)
        break
      }
      case 'fika':
        senasteFika = tid
        for (const o of karts) {
          if (o === k || o.plats > k.plats || o.mal !== null) continue
          if (o.vast > 0) ut.push({ typ: 'skyddad', kart: o.id })
          else { o.fika = FIKATID; ut.push({ typ: 'fikapaus', kart: o.id }) }
        }
    }
    return true
  }

  /** Något rör vid en kart. Ger true om saken är förbrukad. */
  function traffa(f: Sak, k: Kart, tid: number, ut: Handelse[]) {
    if (k.mal !== null || k.snurr > 0 || (k.id === f.agare && f.alder < EGENFRED * (f.slag === 'pol' ? 3 : 1))) return false
    if (k.vast > 0) { ut.push({ typ: 'skyddad', kart: k.id }); return true }
    if (k.fred > 0) return false
    fysik.snurra(k, SNURR[f.slag])
    k.fred = SNURR[f.slag] + FRED
    traffad[k.id] = tid
    ut.push({ typ: 'traff', kart: k.id, av: f.agare, med: f.slag })
    return true
  }

  function stegBoll(f: Sak, karts: readonly Kart[], tid: number, ut: Handelse[]) {
    f.vy -= 9 * STEG
    // Den böjer av lite mot den som väjer, men bara lite: det ska gå att komma undan
    if (f.offer >= 0 && Math.abs(f.svang) < BOLLSVANG) for (const o of karts) if (o.id === f.offer) {
      const fart = Math.hypot(f.vx, f.vz), dx = o.x - f.x, dz = o.z - f.z, t = Math.min(1, Math.hypot(dx, dz) / Math.max(6, fart))
      const fel = vinkel(Math.atan2(-(dx + o.vx * t), -(dz + o.vz * t)) - Math.atan2(-f.vx, -f.vz))
      if (Math.abs(fel) > 0.9) { f.offer = -1; break }
      const a = Math.max(-BOLLGIR * STEG, Math.min(BOLLGIR * STEG, fel)), c = Math.cos(a), s = Math.sin(a), vx = f.vx * c + f.vz * s
      f.vz = -f.vx * s + f.vz * c
      f.vx = vx
      f.svang += a
      break
    }
    f.x += f.vx * STEG; f.y += f.vy * STEG; f.z += f.vz * STEG
    folj(f)
    const g = under(f, f.y - BOLLR) + BOLLR, fart = Math.hypot(f.vx, f.vz)
    // Studsar i låga skutt längs vägen, så att den alltid är i höjd med kartarna
    if (f.y < g) { f.y = g; f.vy = 2.1; f.vx *= 0.97; f.vz *= 0.97 }
    if (tryckUt(bana, f, BOLLR, f.y - g + BOLLR, 3.4, 0, 0, f.y - BOLLR, 2 * BOLLR)) { if (++f.rakna > BOLLSTUDSAR) return false; f.liv = Math.min(f.liv, 2) }
    if (fysik.fredad && !olikaPlan(bana, fysik.fredad.s, f.s, 30) && studsa(fysik.fredad, f, BOLLR)) f.offer = -1
    if (fart < 4) return false
    f.rikt = Math.atan2(-f.vx, -f.vz)
    if (fysik.stot(f.x, f.y - BOLLR, f.z, BOLLR, f.vx * 0.5, f.vz * 0.5, f.agare, ut)) return false
    for (const k of karts) {
      const dx = k.x - f.x, dz = k.z - f.z
      if (dx * dx + dz * dz < 0.9 && Math.abs(k.y + 0.4 - f.y) < 0.9 && !olikaPlan(bana, k.s, f.s, 30) && traffa(f, k, tid, ut)) return false
    }
    return true
  }

  function stegPol(f: Sak, karts: readonly Kart[], tid: number, ut: Handelse[]) {
    // En fläck där Sigge vill sitta glider undan
    const S = fysik.fredad
    if (S && !olikaPlan(bana, S.s, f.s, 30)) { const dx = f.x - S.x, dz = f.z - S.z, d = Math.hypot(dx, dz) || 1; if (d < POLR + 0.5) { f.x += (dx / d) * 2 * STEG; f.z += (dz / d) * 2 * STEG } }
    // Den sista stunden torkar den upp. Den som skuttar klarar sig, och den som har väst
    if (f.liv < 0.7) return true
    for (const k of karts) {
      const dx = k.x - f.x, dz = k.z - f.z
      if (k.luft || k.vast > 0 || dx * dx + dz * dz > POLR * POLR || Math.abs(k.fart) < 3 || olikaPlan(bana, k.s, f.s, 30)) continue
      if (traffa(f, k, tid, ut) && ++f.rakna >= POLTRAFFAR) f.liv = Math.min(f.liv, 0.69)
    }
    return true
  }

  /** Den närmaste framför längs banan, aldrig ägaren. */
  function framfor(f: Sak, karts: readonly Kart[]) {
    let bast = 130, id = -1
    for (const o of karts) {
      if (o.id === f.agare || o.mal !== null) continue
      const d = varv(o.s - f.nar.s, bana.langd)
      if (d > 0 && d < bast) { bast = d; id = o.id }
    }
    return id
  }
  function stegKlippare(f: Sak, karts: readonly Kart[], tid: number, ut: Handelse[]) {
    bana.narmast(f.x, f.z, f.nar.i < 0 ? undefined : f.nar.i, f.nar)
    let o: Kart | null = null
    for (const k of karts) if (k.id === f.offer) o = k
    if (!o || o.mal !== null || varv(o.s - f.nar.s, bana.langd) < -4) { f.offer = framfor(f, karts); o = null; for (const k of karts) if (k.id === f.offer) o = k }
    f.fart = Math.min(KLIPPFART, f.fart + 9 * STEG)
    // Längs bästa spåret, och rakt på när den är nära
    const n = bana.punkter.length, s = f.nar.s + 4.5, nara = o && !skilda(bana, o.s, f.nar.s, 30) ? Math.hypot(o.x - f.x, o.z - f.z) : 99
    if (o && nara < 11) { const t = nara / f.fart * 0.6; P.x = o.x + o.vx * t; P.z = o.z + o.vz * t } else bana.punkt(s, bana.punkter[Math.floor((s / bana.langd) * n) % n].spar, P)
    const fel = vinkel(Math.atan2(-(P.x - f.x), -(P.z - f.z)) - f.rikt), max = KLIPPGIR * STEG
    f.rikt = vinkel(f.rikt + Math.max(-max, Math.min(max, fel * 0.2)))
    f.vx = -Math.sin(f.rikt) * f.fart
    f.vz = -Math.cos(f.rikt) * f.fart
    f.x += f.vx * STEG
    f.z += f.vz * STEG
    // Runt Sigge i en båge i god tid, och studsar den ändå blir det åt sidan
    const S = fysik.fredad && !olikaPlan(bana, fysik.fredad.s, f.nar.s, 30) ? fysik.fredad : null, bort = S && Math.hypot(S.x - f.x, S.z - f.z)
    if (S && bort! < 7) { const a = vinkel(Math.atan2(f.x - S.x, f.z - S.z) - f.rikt); if (Math.abs(a) < 0.9 && bort! * Math.abs(Math.sin(a)) < 1.5) f.rikt = vinkel(f.rikt - (a < 0 ? -1 : 1) * 5 * STEG) }
    if (S && studsa(S, f, 0.35)) f.rikt = Math.atan2(-f.vx, -f.vz)
    if (tryckUt(bana, f, 0.35, 0, 0, 0, 0, f.y)) { f.rikt = Math.atan2(-f.vx, -f.vz); f.fart = Math.max(5, Math.hypot(f.vx, f.vz)) }
    folj(f)
    f.y = under(f, f.y)
    fysik.stot(f.x, f.y, f.z, 0.35, f.vx * 0.5, f.vz * 0.5, f.agare, ut)
    for (const k of karts) {
      const dx = k.x - f.x, dz = k.z - f.z
      if (k.id !== f.agare && dx * dx + dz * dz < 1.1 && Math.abs(k.y - f.y) < 0.5 && !olikaPlan(bana, k.s, f.s, 30) && traffa(f, k, tid, ut)) return false
    }
    return true
  }

  function stegPaket(karts: readonly Kart[], tid: number, ut: Handelse[]) {
    for (const k of karts) {
      if (tagvila[k.id] > 0) tagvila[k.id] -= STEG
      if (k.lottar > 0 && (k.lottar -= STEG) <= 0) { const sak = lotta(k, karts, tid); ge(k, sak); ut.push({ typ: 'fick', kart: k.id, sak }) }
    }
    for (let i = 0; i < paket.length; i++) {
      if (paket[i] > 0) { paket[i] = Math.max(0, paket[i] - STEG); continue }
      const p = bana.paket[i]
      for (const k of karts) {
        const dx = k.x - p.x, dz = k.z - p.z
        if (dx * dx + dz * dz > PAKETR * PAKETR || k.mal !== null || tagvila[k.id] > 0 || k.y - bana.hojd(p.x, p.z, k.y) > 1.2 || olikaPlan(bana, p.s, k.s, 9)) continue
        paket[i] = PAKETVILA
        tagvila[k.id] = TAGVILA
        ut.push({ typ: 'paket', kart: k.id, paket: p.id })
        // Den som redan har något i handen får inget nytt
        if (!k.sak && k.lottar <= 0) k.lottar = LOTTID
        break
      }
    }
  }

  return {
    foremal, paket, traffad, ge, anvand,
    steg(karts, tid, ut) {
      if (val.lage !== 'tid') stegPaket(karts, tid, ut)
      for (let i = foremal.length - 1; i >= 0; i--) {
        const f = foremal[i]
        f.alder += STEG
        f.liv -= STEG
        const kvar = f.liv > 0 && (f.slag === 'boll' ? stegBoll(f, karts, tid, ut) : f.slag === 'pol' ? stegPol(f, karts, tid, ut) : stegKlippare(f, karts, tid, ut))
        if (!kvar) foremal.splice(i, 1)
      }
    }
  }
}
