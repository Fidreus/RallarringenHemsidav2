/** Fönstren där katterna sitter på nyår, när det smäller ute: Vegas i köket på 66, och de två från 12 på var sin sida om sin dörr. Ren räkning utan three. */
import { oppningsfasten } from '../../gata/husB/fasten'
import { ur12, ur66, UTE12 } from '../vagar'

/** Rutan på 12 är en tät yta med ett uträknat rum bakom, så den som sitter innanför måste flyttas fram till glaset när den ritas (pals.ts). p = mitt i underkanten på glasets utsida, n = normalen utåt. */
export interface Ruta { p: readonly [number, number, number]; n: readonly [number, number]; b: number; h: number }
export interface Kattfonster { x: number; y: number; z: number; /** Ut genom rutan. */ yaw: number; ruta: Ruta | null }

/** Köksfönstret på 66 har riktigt glas och en riktig fönsterbänk. Där står krukor, och mellan dem är det ledigt. */
export const VEGASFONSTER: Kattfonster = (() => { const [x, z] = ur66(2.51, 2.72 - 0.225); return { x, y: 0.846, z, yaw: 1.647, ruta: null } })()

/** Fönstret på 12 vars mitt är närmast X i husets ram, och hur långt åt sidan katten sitter: adventsljusstaken står i mitten. */
function vid12(X: number, at: number): Kattfonster {
  const [mx, mz] = ur12(X, 0), f = oppningsfasten().filter((o) => o.nr === 12 && o.slag === 'fonster' && o.bredd > 0.7).sort((a, b) => Math.hypot(a.underkant[0] - mx, a.underkant[2] - mz) - Math.hypot(b.underkant[0] - mx, b.underkant[2] - mz))[0]
  // Samma ruta som adventspyntet räknar med (gata/jul/hus.ts)
  const [nx, nz] = f.normal, p = [f.underkant[0] - nx * 0.041, f.underkant[1] + 0.07, f.underkant[2] - nz * 0.041] as const, djup = 0.23
  return { x: p[0] - nx * djup + nz * at, y: p[1], z: p[2] - nz * djup - nx * at, yaw: UTE12, ruta: { p, n: [nx, nz], b: f.bredd, h: f.hojd - 0.07 } }
}
/** Den ene bredvid ljusstaken, den andre under stjärnan. */
export const KATT12FONSTER = vid12(-2.7, 0.255), SIGGEFONSTER = vid12(2.8, -0.1)
/** Dörren på 12: där framför stannar Sigge, dörrbladet med kattluckan, och där innanför är han hemma. */
export const DORR12 = { X: 0, ute: 0.62, blad: -0.043, inne: -0.42, golv: 0.645 }
