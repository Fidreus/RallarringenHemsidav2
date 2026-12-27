/**
 * Infarterna till carportarna runt om: asfalt från den öppna sidan rakt ut till närmaste väg, som på fotona från Olsbergsvägen.
 * Räknas ur husen (data/trakten-hus.json) och vägarna, så att de följer med när något flyttas. Världens meter, ren räkning utan three.
 */
import type { P2 } from '../gata/data'
import { iRam, urRam } from '../gata/mark/former'
import { TRAKTHUS, tillVarlden } from './husdata'
import { traktvagar } from './vagar'

/** Längre än så här är det inte längre husets väg fram till gatan, meter. */
const LANGST = 16

export function infarter(): P2[][] {
  const bitar = traktvagar().filter((v) => v.sort !== 'stig').flatMap(({ linje: l, w }) => l.slice(1).map((b, i) => ({ a: l[i], b, w: typeof w === 'number' ? w : w[i] })))
  return TRAKTHUS.flatMap(({ ram, delar }) => delar.flatMap(({ r: [x0, x1, , z1], oppen }): P2[][] => {
    if (oppen?.[0] !== 'z1') return []
    const mitt = tillVarlden(ram, (x0 + x1) / 2, z1), [X, Z] = iRam(mitt)
    let nara = 1e9, mal: P2 = mitt
    for (const { a, b, w } of bitar) {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((X - a[0]) * dx + (Z - a[1]) * dz) / (dx * dx + dz * dz || 1))), p: P2 = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(X - p[0], Z - p[1]) - w
      if (d < nara) { nara = d; mal = urRam(...p) }
    }
    // Vägen ska ligga framför den öppna sidan, inte bredvid huset
    const l = Math.hypot(mal[0] - mitt[0], mal[1] - mitt[1]), rakt = ((mal[0] - mitt[0]) * ram.ez[0] + (mal[1] - mitt[1]) * ram.ez[1]) / l
    if (nara > LANGST || rakt < 0.8) return []
    // En halv meter in under taket, och en meter in på vägen så att kanten inte får någon glipa
    const ut = z1 + (nara + 1) / rakt
    return [([[x0 + 0.15, z1 - 0.5], [x1 - 0.15, z1 - 0.5], [x1 - 0.15, ut], [x0 + 0.15, ut]] as P2[]).map(([x, z]): P2 => tillVarlden(ram, x, z))]
  }))
}
