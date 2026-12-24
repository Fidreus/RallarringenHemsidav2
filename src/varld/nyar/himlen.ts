/**
 * Himlen som något kameran kan titta på: "Fyrverkerierna" i listan Följ någon, och i Livet på gatan.
 * Platsen är en lugn punkt i himlen där det smäller mest just nu eller strax kommer att göra det: tablån vet målet redan när raketen går iväg.
 */
import { hojd } from '../gata/hojd'
import type { Foljbar } from '../liv/typer'
import { slump } from '../slump'
import { AVFYRNING } from './platser'
import { tabla, type Tabla } from './tabla'
import type { Igang, Slag } from './typer'

/** Den som just nu tittar på himlen, åt vilket håll, och hur långt åt sidorna bilden når, radianer. Kameran skriver varje bild, och efter `kvar` sekunder utan att den hörts av tittar ingen längre. `lugnt` = så många gånger längre får det vara tomt, för den som mest tittar på gatan.
 * `y` = kamerans höjd och `topp` = vinkeln upp till bildens överkant, för den som tittar från ovan och ser lite himmel. */
export const utkik = { kvar: 0, x: 0, z: 0, yaw: 0, halv: 0.8, lugnt: 1, y: 0, topp: Infinity }
export function tittarUpp(x: number, z: number, yaw: number, halv: number, lugnt = 1, y = 0, topp = Infinity) {
  utkik.kvar = 0.5; utkik.lugnt = lugnt; utkik.y = y; utkik.topp = topp; utkik.x = x; utkik.z = z; utkik.yaw = yaw; utkik.halv = halv
}

/** Hit tittar man när ingenting är på gång: över gräset i mitten. */
const HEM: { x: number; y: number; z: number } = { x: AVFYRNING.x, y: 52, z: AVFYRNING.z }
/** Så nära varandra räknas skott till samma ställe i himlen, meter. */
const NARA = 48
/** Inom så många meter syns ett skott lika bra var det än är. */
const NAROM = 130
/** Det som smäller nere på marken hör inte till himlen. */
const MARK: ReadonlySet<Slag> = new Set(['fontan', 'smallare', 'snopuff'])
/** Punkten rör sig mjukt, sekunder, och aldrig fortare än så här, meter per sekund. */
const MJUK = 1.8, FORT = 34
/** Den som tittar upp ska inte behöva vänta längre än så här på nästa raket, sekunder. */
const TOMT = [1, 3] as const

export function skapaHimlen(pa: () => boolean, t: Tabla = tabla): Foljbar & { uppdatera(dt: number): void } {
  const plats = { ...HEM, yaw: 0 }, mal = { ...HEM }, dit = { ...HEM }, fart = { x: 0, y: 0, z: 0 }, r = slump(2359)
  let aktiv = 0, tyst = 0, tomt = 0, /* den första kommer direkt, så att man möts av den */ vantar = 0, iLuften = false, iBild = 0
  /** Hur mycket ett skott drar blicken till sig: lite redan när det går iväg, mest när det smäller, och sedan ner mot noll medan det slocknar. */
  const dragning = (q: Igang) => {
    if (!q.nr || MARK.has(q.slag)) return 0
    const s = t.tid - q.start - q.stig, v = s < 0 ? 0.35 + 0.65 * Math.max(0, 1 + s / Math.max(0.5, q.stig)) : Math.max(0, 1 - s / (q.langd + 0.3))
    // Den som tittar åt ett håll har ingen nytta av det som smäller bakom ryggen
    const nagon = utkik.kvar > 0, dx = q.mx - (nagon ? utkik.x : HEM.x), dz = q.mz - (nagon ? utkik.z : HEM.z), fram = nagon ? Math.cos(Math.atan2(dx, dz) - utkik.yaw) : 1
    // Långt bort ser det litet ut: det som smäller andra sidan stan drar inte blicken från det som är nära
    const p = v * Math.min(1.3, q.storlek / 17) * Math.min(1, NAROM / Math.hypot(dx, dz)) ** 2
    if (fram > Math.cos(utkik.halv * 0.9) && Math.atan2(q.my - utkik.y, Math.hypot(dx, dz)) < utkik.topp) iBild += p
    return p * (fram < 0.2 ? 0.05 : 1)
  }
  const vikt = new Float32Array(t.igang.length)
  /** Letar upp stället där det händer mest. Där blicken redan är väger tyngre, så att den inte hoppar fram och tillbaka. */
  const leta = () => {
    let bast = -1, poang = 0.12, summa = 0
    iBild = 0
    t.igang.forEach((q, i) => { summa += vikt[i] = dragning(q) })
    for (let i = 0; i < vikt.length; i++) {
      if (!vikt[i]) continue
      const a = t.igang[i]
      let p = 0
      for (let j = 0; j < vikt.length; j++) if (vikt[j]) { const b = t.igang[j]; p += vikt[j] * Math.exp(-((a.mx - b.mx) ** 2 + (a.mz - b.mz) ** 2) / (2 * NARA * NARA)) }
      p *= 1 + 0.6 * Math.exp(-((a.mx - mal.x) ** 2 + (a.mz - mal.z) ** 2) / (2 * NARA * NARA))
      if (p > poang) { poang = p; bast = i }
    }
    if (bast >= 0) {
      const a = t.igang[bast]
      let x = 0, y = 0, z = 0, w = 0
      for (let j = 0; j < vikt.length; j++) if (vikt[j]) { const b = t.igang[j], v = vikt[j] * Math.exp(-((a.mx - b.mx) ** 2 + (a.mz - b.mz) ** 2) / (2 * NARA * NARA)); x += b.mx * v; y += b.my * v; z += b.mz * v; w += v }
      mal.x = x / w; mal.y = Math.min(95, Math.max(22, y / w)); mal.z = z / w
    }
    return summa
  }
  const dra = (a: 'x' | 'y' | 'z', dt: number) => {
    // Målet glider också, så att punkten inte rycker till när det byts
    dit[a] += (mal[a] - dit[a]) * (1 - Math.exp(-dt * 3))
    // Kritiskt dämpad fjäder med en högsta fart: mjuk start, mjukt stopp
    const w = 2 / MJUK, e = Math.exp(-w * dt), langst = FORT * MJUK, d = Math.min(langst, Math.max(-langst, plats[a] - dit[a])), hem = plats[a] - d, k = (fart[a] + w * d) * dt
    fart[a] = (fart[a] - w * k) * e
    plats[a] = hem + (d + k) * e
  }
  /** Grannkvarteren åt det håll där någon tittar skjuter upp något, om det varit tomt för länge. */
  const bjud = (dt: number) => {
    tomt = iBild > 0.3 ? 0 : tomt + dt
    if (tomt < vantar * utkik.lugnt || t.mangd <= 0 || t.skede === 'nedrakning' || t.skede === 'tolvslag') return
    tomt = 0; vantar = TOMT[0] + r() * (TOMT[1] - TOMT[0])
    const ut = Math.min(0.45, utkik.halv * 0.6), v = utkik.yaw + (r() * 2 - 1) * ut, n = r() < 0.4 ? 1 : 2 + Math.floor(r() * 3), slag = (['pion', 'krysantemum', 'palm', 'ring', 'knaster', 'vide', 'krysantemum'] as const)[Math.floor(r() * 7)]
    let d = 85 + r() * 75
    // Ser den bara en remsa himmel måste det smälla längre bort och lägre för att hamna i den
    const smalt = utkik.topp < 1, stupa = smalt ? Math.tan(Math.max(0.03, utkik.topp * 0.7)) : 0
    if (smalt) d = Math.max(d, Math.min(230, Math.max(0, 36 - utkik.y) / stupa))
    // Aldrig från de egna tomterna: samma avstånd från mitten som tablåns grannkvarter
    while (Math.hypot(utkik.x + Math.sin(v) * d + 8, utkik.z + Math.cos(v) * d + 8) < 70) d += 10
    const x = utkik.x + Math.sin(v) * d, z = utkik.z + Math.cos(v) * d
    for (let i = 0; i < n; i++) t.skjut({ slag, x: x + (r() - 0.5) * 6, z: z + (r() - 0.5) * 6, mx: x + (r() - 0.5) * 75 * ut, mz: z + (r() - 0.5) * 75 * ut, ...(smalt ? { my: hojd(x, z) + Math.min(46 + r() * 20, Math.max(28, utkik.y + d * stupa)) } : {}) }, i ? i * (0.9 + r() * 1.4) : 0)
  }
  return {
    id: 'himlen', namn: 'Fyrverkerierna', plats, hojd: 30, finns: pa,
    gor: () => (t.skede === 'nedrakning' ? 'Alla räknar ner till tolvslaget' : t.skede === 'tolvslag' ? 'Det stora fyrverkeriet över Rallarringen' : aktiv > 0.25 ? 'Fyrverkerier över Rallarringen' : 'Himlen är stilla en stund'),
    intresse: () => (t.skede === 'tolvslag' || t.skede === 'nedrakning' ? 1 : Math.min(0.95, (t.skede === 'efter' ? 0.42 : 0.3) + 0.62 * aktiv)),
    // Det som redan är på väg upp ska få smälla innan kameran åker vidare
    upptagen: () => iLuften,
    uppdatera(dt) {
      if (utkik.kvar > 0) utkik.kvar -= dt
      const s = leta(), vill = 1 - Math.exp(-s * 0.85)
      iLuften = s > 0.3
      aktiv += (vill - aktiv) * (1 - Math.exp(-dt / (vill > aktiv ? 0.7 : 5)))
      // Är det tomt länge går blicken sakta hem till gräset i mitten
      tyst = s > 0.05 ? 0 : tyst + dt
      if (tyst > 9 && utkik.kvar <= 0) { mal.x = HEM.x; mal.y = HEM.y; mal.z = HEM.z }
      dra('x', dt); dra('y', dt); dra('z', dt)
      if (utkik.kvar > 0) bjud(dt)
    }
  }
}
