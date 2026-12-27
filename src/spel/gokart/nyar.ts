/**
 * Nattloppets fyrverkerier: raketer när lamporna slocknar, en port av fontäner efter mållinjen, och en salut när någon går i mål. Allt går genom tablån
 * (varld/nyar/tabla.ts), som ritar och låter. Ren räkning utan three, så att den går att prova i Node.
 *
 *   const natt = skapaNattlopp(tabla, (l) => gammalt rekord)
 *   natt.handelser(lopp, handelser)      varje bild medan man kör
 *   natt.mot                             dit salutens skott går, så att kameran kan titta dit
 *   natt.vila()                          paus: himlen får liv igen om lamporna höll på att räkna ner
 *   natt.avbryt()                        loppet lämnas: det som väntar smäller aldrig
 */
import { FARG, type Tabla } from '../../varld/nyar/tabla'
import { TRAKTHINDER } from '../../varld/trakten/hinder'
import { avst, inne } from './banor/gemensamt'
import { BYGGNADER } from './banor/varlden'
import type { Bana, Handelse, Lopp, Loppval, P2 } from './typer'
import { tillStracka } from './vagljus'

/** Det av tablån som loppet rör. */
export type Himlen = Pick<Tabla, 'skjut' | 'salut' | 'avboj' | 'mangd' | 'skede'>
export interface Nattlopp {
  /** Var i världen saluten smäller, från målgången tills loppet lämnas. */
  readonly mot: Readonly<{ x: number; z: number }> | null
  handelser(lopp: Lopp, h: readonly Handelse[]): void
  vila(): void
  avbryt(): void
}

/** Närmare banan än så här skjuts aldrig en raket upp, meter. Gatans egna platser är valda för hand, så där gäller det inte. */
const RAKETFRITT = 30
/** Och så långt från närmaste husvägg. */
const HUSFRITT = 2
/** Närmaste plats som ligger långt nog från hela banan och inte i ett hus, till `tabla.flytta`. */
export function raketplats(b: Bana) {
  const hus: readonly (readonly (readonly number[])[])[] = [...BYGGNADER.map((h) => h.kontur), ...TRAKTHINDER.hus]
  const ute = (x: number, z: number) => hus.every((k) => Math.abs(k[0][0] - x) + Math.abs(k[0][1] - z) > 200 || (!inne(x, z, k) && k.every((p, i) => { const q = k[(i + 1) % k.length]; return avst(x, z, p[0], p[1], q[0], q[1]) >= HUSFRITT })))
  const klara = new Map<string, P2>(), langt = (x: number, z: number) => b.punkter.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 >= (RAKETFRITT + 0.1) ** 2), nog = (x: number, z: number) => langt(x, z) && ute(x, z)
  return (x: number, z: number) => {
    const namn = `${x.toFixed(1)},${z.toFixed(1)}`
    let q = klara.get(namn)
    if (!q && langt(x, z)) q = [x, z] // långt nog redan från början: där står den som vanligt
    for (let r = 3; !q && r < 240; r += 3) for (let k = 0; k < 24 && !q; k++) { const X = x + Math.cos((k * Math.PI) / 12) * r, Z = z + Math.sin((k * Math.PI) / 12) * r; if (nog(X, Z)) q = [X, Z] }
    if (klara.size > 300) klara.clear()
    klara.set(namn, (q ??= [x, z]))
    return { x: q[0], z: q[1] }
  }
}

/** Hur stor saluten blir efter placeringen. En seger eller ett rekord får allt. */
const KRAFT = [1, 0.7, 0.5, 0.35, 0.25, 0.2]
/** Ledarens salut när man själv kör än: några få skott, högt över vägen. */
const LEDARE = 0.12
/**
 * Så långt fram längs raksträckan smäller det, meter: bakom husraden på andra sidan norra gatan. Då syns det rakt fram, lagom högt på himlen, från
 * mållinjen ända tills man svänger av, och raketerna stiger aldrig ur vägen framför någon som kör.
 */
const FRAM = 118, SIDAN = 13, STARTFRAM = 112
/** Fontänerna står så långt efter mållinjen och tänds när den som leder, eller man själv, har så långt kvar till den. De brinner i knappt tio sekunder. */
const PORT = 30, NARA = 46, FONTAN = 9

export function malkraft(val: Pick<Loppval, 'lage' | 'rekord'>, plats: number, tid: number, bastaVarv: number | null, forut: number | null): number {
  // Första gången finns inget att slå. Då är det placeringen som gäller, precis som för stämpeln i resultatet
  if (val.lage === 'tid') return val.rekord != null && bastaVarv !== null && bastaVarv < val.rekord ? 1 : 0.4
  return forut !== null && tid < forut ? 1 : KRAFT[Math.min(KRAFT.length, Math.max(1, plats)) - 1]
}

/** En port av gnistor strax efter mållinjen: utanför banden på båda sidor, där ingen kör, och långt från både halmen och grannarna. */
export function fot(b: Bana, sida: number) {
  const p = b.punkter[Math.round((PORT / b.langd) * b.punkter.length)], kant = sida < 0 ? p.vanster : p.hoger
  let over = false, mest = 0, bast = b.punkt(PORT, sida * (kant + 3))
  for (let ut = kant; ut < 10; ut += 0.1) {
    const q = b.punkt(PORT, sida * ut), n = b.nara(q.x, q.z, 1.5), d = Math.min(9, ...n.vaggar.map((v) => tillStracka(q.x, q.z, v.a, v.b)))
    // Aldrig in i ett hus: är det trångt mellan bandet och väggen blir det där det är friast
    if (n.vaggar.some((v) => v.slag === 'hus' && tillStracka(q.x, q.z, v.a, v.b) < 0.15)) break
    over ||= d < 0.15
    const fritt = over ? Math.min(d, ...n.stolpar.map((o) => Math.hypot(o.x - q.x, o.z - q.z) - o.r)) : 0
    if (fritt > mest) { mest = fritt; bast = q }
    if (mest > 0.6) break
  }
  return bast
}

/** `forut` = den bästa sluttiden före det här loppet, null om det inte finns någon. */
export function skapaNattlopp(t: Himlen, forut: (l: Lopp) => number | null): Nattlopp {
  let fri: { bana: Bana; plats: ReturnType<typeof raketplats> } | null = null
  let mot: { x: number; z: number } | null = null, vanlig: number | null = null, fontaner = -1e9, nu: Lopp | null = null
  /** Dånet runt om tar paus medan lamporna räknar ner, så att startraketerna märks. Under tolvslaget rörs ingenting: det är samma för alla. */
  const upptaget = () => t.skede === 'nedrakning' || t.skede === 'tolvslag'
  const lugn = (pa: boolean) => {
    if (pa && vanlig === null && !upptaget()) { vanlig = t.mangd; t.mangd = 0 }
    else if (!pa && vanlig !== null) { if (!t.mangd) t.mangd = vanlig; vanlig = null }
  }
  const framfor = (x: number, z: number, rikt: number, fram: number, sida: number) => ({ x: x - Math.sin(rikt) * fram + Math.cos(rikt) * sida, z: z - Math.cos(rikt) * fram - Math.sin(rikt) * sida })
  /** På en bana utanför gatan kan platsen rakt fram ligga på banan. Då flyttas hela saluten, så att kameran också tittar dit den smäller. */
  const undan = (b: Bana, q: { x: number; z: number }) => { if (!b.korsar) return q; if (fri?.bana !== b) fri = { bana: b, plats: raketplats(b) }; return fri.plats(q.x, q.z) }
  const malplats = (b: Bana) => { const p = b.punkt(0); return undan(b, framfor(p.x, p.z, p.rikt, FRAM, SIDAN)) }
  function start(b: Bana) {
    if (upptaget()) return
    const p = b.punkt(0)
    for (const [sida, slag, farg, om] of [[-7, 'pion', FARG.gron, 0], [17, 'krysantemum', FARG.guld, 0.35]] as const) {
      const q = undan(b, framfor(p.x, p.z, p.rikt, STARTFRAM, sida)), y = b.hojd(q.x, q.z)
      t.skjut({ slag, fran: 'malet', ...q, y, mx: q.x, my: y + 36, mz: q.z, stig: 1.15, storlek: 15, farg, farg2: FARG.vit }, om)
    }
  }
  function tand(l: Lopp) {
    if (l.tid - fontaner < FONTAN + 1) return
    fontaner = l.tid
    for (const sida of [-1, 1]) { const { x, z } = fot(l.bana, sida); t.skjut({ slag: 'fontan', fran: 'malet', x, z, storlek: 4.4, langd: FONTAN, farg: FARG.guld, farg2: FARG.vit }) }
  }
  function skjut(kraft: number, plats: { x: number; z: number }) {
    mot = plats
    // Den som bett om mindre rörelse har halva mängden på himlen, och får en mindre salut också
    t.salut(plats.x, plats.z, kraft * (upptaget() ? 0.3 : 1) * (t.mangd || 1))
  }
  return {
    get mot() { return mot },
    handelser(l, h) {
      if (l !== nu) { nu = l; mot = null; fontaner = -1e9 }
      if (upptaget()) lugn(false) // tolvslaget kom medan lamporna räknade ner
      const jag = l.karts[0]
      for (const e of h) {
        if (e.typ === 'rakna') { lugn(e.n > 0); if (!e.n && l.val.lage !== 'fri') start(l.bana) }
        else if (e.typ === 'mal' && e.kart === jag.id) skjut(malkraft(l.val, e.plats, e.tid, jag.bastaVarv, forut(l)), malplats(l.bana))
        else if (e.typ === 'mal' && e.plats === 1 && jag.mal === null) { const p = malplats(l.bana); t.salut(p.x, p.z, LEDARE) }
        // Fri körning: den sista gömda saken. Man kan vara var som helst, så det smäller dit nosen pekar
        else if (e.typ === 'hittade' && !e.kvar) skjut(1, undan(l.bana, framfor(jag.x, jag.z, jag.rikt, 55, 0)))
      }
      if (l.val.lage === 'fri') return
      for (let i = 0; i < l.karts.length; i++) {
        const k = l.karts[i]
        if ((k === jag || k.plats === 1) && k.mal === null && k.varv === l.val.varv - 1 && l.bana.langd - k.s < NARA && k.s > l.bana.langd / 2) tand(l)
      }
    },
    // Pausar man medan lamporna räknar ner kan det dröja. Då får det varken vara tyst på himlen eller fattas något när tolvslaget kommer
    vila() { lugn(false) },
    avbryt() { t.avboj('malet'); lugn(false); mot = null; nu = null }
  }
}
