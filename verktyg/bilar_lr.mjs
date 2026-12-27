// Stötfångaren på Model 3 Highland Long Range, den vanliga bilen: inga fickor och ingen svart läpp, utan ett smalt luftintag och lack ända ner. Uppmätt i fem foton.
// Noslinjen, vecket, lyktorna, huven och skärmarna är desamma som på Performance. Körs av front() i bilar_front.mjs, som bygger nätet.
import { HAL, hornet, inom, linje, medLapp, panelen, PLAST, RIBBA, smin, SVART, tab, till, tillHorn, YVECK } from './bilar_nos.mjs'
import { ytter as performance } from './bilar_front.mjs'
import { kurva, mjuk } from './bilar_matt.mjs'

const smax = (a, b, w) => -smin(-a, -b, w)
const YGROP = tab([0, 0.41], [0.2, 0.41], [0.4, 0.414], [0.55, 0.422], [0.68, 0.437], [0.78, 0.452], [0.86, 0.476], [0.9, 0.49]) // där panelen slutar och hyllan börjar
const YHYLLA = tab([0, 0.337], [0.2, 0.339], [0.4, 0.348], [0.5, 0.357], [0.58, 0.373], [0.68, 0.402], [0.78, 0.434], [0.85, 0.462], [0.9, 0.478]) // hyllans framkant
const GROP = tab([0, 0.012], [0.4, 0.011], [0.5, 0.0095], [0.6, 0.006], [0.7, 0], [0.8, -0.006], [0.86, -0.009], [0.9, -0.01]), UT = tab([0, 0.0125], [0.5, 0.013], [0.68, 0.0125], [0.78, 0.012], [0.9, 0.013]) // inbuktningen och hur långt hyllan sticker ut
const YSPOLA = tab([0, 0.2535], [0.2, 0.257], [0.4, 0.262], [0.5, 0.262], [0.577, 0.258], [0.66, 0.257], [0.74, 0.2545], [0.82, 0.25], [0.9, 0.246]), INNE = tab([0, -0.006], [0.4, -0.005], [0.5, -0.004], [0.585, 0], [0.66, 0.0035], [0.74, 0.007], [0.82, 0.01], [0.9, 0.011]) // vecket ovanför spoilern
const YRYGG = tab([0, 0.214], [0.2, 0.215], [0.4, 0.218], [0.5, 0.22], [0.6, 0.225], [0.7, 0.23], [0.8, 0.238], [0.9, 0.24]), RYGG = tab([0, 0.016], [0.5, 0.016], [0.68, 0.0155], [0.76, 0.0145], [0.82, 0.0125], [0.86, 0.011], [0.9, 0.01]) // spoilerns rygg, längst fram
const YNER = tab([0, 0.2], [0.2, 0.2005], [0.4, 0.202], [0.5, 0.2025], [0.58, 0.2], [0.64, 0.1965], [0.7, 0.194], [0.8, 0.186], [0.87, 0.182], [0.9, 0.18]) // plåtens nederkant
/** Mittpartiet: panelen, hyllan, den släta sidan ner till vecket och spoilern med intaget emellan. */
function mitt(s, y) {
  const yg = YGROP(s), g = GROP(s); if (y >= yg) return panelen(s, y, yg, g)
  const yh = YHYLLA(s), u = UT(s), k = YSPOLA(s), i = INNE(s), r = YRYGG(s), o = RYGG(s), n = YNER(s)
  const hylla = -g + (u + g) * ((yg - y) / (yg - yh)) ** 1.7, sida = u - ((u - i) * (yh - y)) / (yh - k), topp = i + ((o - i) * (k - y)) / (k - r), under = y > r ? o : o - 0.013 * ((r - y) / (r - n)) ** 2
  return smin(smin(hylla, smax(sida, topp, 0.006), 0.006), under, 0.006)
}
const FENA = kurva([[0.17, 0.001], [0.2, 0.004], [0.25, 0.0095], [0.3, 0.014], [0.35, 0.0165], [0.42, 0.018], [0.49, 0.018], [0.56, 0.0155], [0.6, 0.0125], [0.63, 0.01]])
const egen = medLapp(tillHorn(mitt, hornet((_, y) => FENA(y)), 0.75, 0.14))
/** Hela utsidan. Uppe vid vecket är den exakt som på Performance, eftersom plåten och lyktorna ovanför är desamma. */
const ytter = (s, y) => { const v = YVECK(s), w = mjuk(YGROP(s) + 0.01, v - 0.012, y); return w >= 1 ? performance(s, y) : egen(s, y) + (w ? (performance(s, y) - egen(s, y)) * w : 0) }

/** Raderna i nätet från panelens överkant p0 och ner. */
function nere(s, p0, fin) {
  const g = YGROP(s), h = YHYLLA(s), k = YSPOLA(s), t = YRYGG(s), n = YNER(s), r = [], till = (a, b, F) => F.forEach((f) => r.push(a + (b - a) * f)), jamnt = (m) => Array.from({ length: m }, (_, i) => (i + 1) / m)
  till(p0, g, jamnt(fin ? 7 : 3)); till(g, h, fin ? [0.14, 0.32, 0.5, 0.66, 0.8, 0.9, 0.96, 1] : [0.4, 0.75, 1]); r.push(h - 0.0035)
  till(h - 0.0035, k + 0.004, jamnt(fin ? 7 : 2)); till(k + 0.004, t, fin ? [0.1, 0.2, 0.4, 0.6, 0.8, 0.92, 1] : [0.2, 0.7, 1]); till(t, n, fin ? [0.15, 0.35, 0.6, 0.8, 1] : [0.45, 1]); return r
}

// Luftintaget är ett hål i plåten: överkanten går ner i en rundad spets, underkanten är spoilerns
const INOVER = linje([[0, 0.314], [0.2, 0.3165], [0.4, 0.318], [0.47, 0.3175], [0.505, 0.311], [0.533, 0.2985], [0.554, 0.283], [0.566, 0.27], [0.572, 0.2605]], 40), INUNDER = linje([[0, 0.2505], [0.2, 0.254], [0.4, 0.259], [0.5, 0.26], [0.572, 0.2605]], 30), SPETS = INOVER.at(-1)
const inne = inom([[-0.1, INOVER[0][1]], ...INOVER, ...INUNDER.slice(0, -1).reverse(), [-0.1, INUNDER[0][1]]]), kant = (s, y) => Math.min(till(INOVER, s, y)[0], till(INUNDER, s, y)[0])

/** De svarta delarna: intagets kant, botten och ribbor, och underredet innanför plåtens nederkant. */
function svarta({ svep, rad, tat, slut, fin }) {
  const runt = (L, m, u) => rad(0, L.length - 1, m).map((q) => { const i = Math.min(L.length - 2, Math.floor(q)), t = q - i, [s, y] = [0, 1].map((c) => L[i][c] + (L[i + 1][c] - L[i][c]) * t), o = ytter(s, y); return [s, [[o, y], [o - 0.012, y + 0.001 * u], [-0.095, y + 0.004 * u]]] }), overkant = (s) => { let i = 0; while (i < INOVER.length - 2 && INOVER[i + 1][0] < s) i++; const [a, b] = [INOVER[i], INOVER[i + 1]]; return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]) }
  svep(runt(INOVER, Math.round(40 * tat), 1), HAL, -1, 100); svep(runt(INUNDER, Math.round(30 * tat), -1), HAL, 1, 100) // nästan helt svart: annars speglar spetsarna himlen, och garagelampan bakom bilen lyser upp golvet
  svep(rad(0, SPETS[0], Math.round(20 * tat)).map((s) => [s, [[-0.095, 0.335], [-0.095, 0.235]]]), SVART, 1, 105)
  for (const y of fin ? [0.303, 0.291, 0.279, 0.267] : [0.298, 0.277]) { let e = SPETS[0]; while (e > 0 && overkant(e) < y + 0.004) e -= 0.004; svep(rad(0, e, Math.round(20 * tat)).map((s) => [s, [[-0.09, y + 0.004], [-0.045, y + 0.002], [-0.045, y - 0.002], [-0.09, y - 0.003]]]), RIBBA, -1, 100) }
  const under = (s) => { const y = YNER(s), o = ytter(s, y); return [[o, y], [o - 0.012, y - 0.003], [o - 0.05, y - 0.009], [-0.2, 0.172]] }
  svep(rad(0, slut, Math.round(64 * tat)).map((s) => [s, under(s)]), PLAST, -1)
  return [[-0.1, YNER(slut) + 0.01], ...under(slut).slice(0, 3), [-0.1, YNER(slut) - 0.012]] // tvärsnittet mot hjulet, som får ett lock
}
export const LONG_RANGE = { ytter, nere, hal: { inne, kant, spets: SPETS, svarta } }
