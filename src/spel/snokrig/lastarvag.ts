/**
 * Johnnys två vägar: nerför gatan från norr och rakt in mellan skydden, och från söder och lite snett in. Gatan är rak förbi fältet, 6,2 m bred.
 * Vägen är den som bakaxelns mitt följer: en fil, ut mot gatans andra sida för att komma runt, en cirkelbåge och rakt fram till drivan.
 */
import type { P2 } from './typer'

/** En punkt på gatans mittlinje mitt för fältet, och riktningen norrut. Avläst ur gatans kanter (gatukant.ts), och provas i verktyg/snokrigprov.mjs. */
const MITT: P2 = [-17.26, 5.93], NORR = 2.6075
/** Meter från mittlinjen, bort från fältet: filen närmast fältet (söderut), den andra (norrut), och `sida` där varje sväng börjar. Radien är vald så att bladet går fritt från björkarna och skydden. */
const SODERUT = -1.4, NORRUT = 0.75
const LANGT = 58, TATT = 0.5
/** Från bakaxeln till bladets framkant, meter. Maskinens origo ligger BAKAXEL framför bakaxeln. */
export const BAKAXEL = 2.09, TILL_BLAD = BAKAXEL + 3.7

const mjuk = (t: number) => { const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * u * (u * (6 * u - 15) + 10) }

/** `plats(fram, höger)` ger världens koordinater, `rikt` är riktningen från rött till blått och L avståndet mellan forten. */
export function lastarvagar(plats: (fram: number, hoger: number) => P2, rikt: number, L: number) {
  const nx = Math.sin(NORR), nz = Math.cos(NORR), gata = (u: number, v: number): P2 => [MITT[0] + nx * u - nz * v, MITT[1] + nz * u + nx * v]
  return ([
    // Från norr, nästan rakt in: bladet stannar mitt på fältet
    { at: -1, fil: SODERUT, sida: 0.95, radie: 4.2, in_: rikt + Math.PI / 2 + 0.1, blad: plats(L / 2 + 0.25, 0.05) },
    // Från söder, lite snett: bladet stannar där den andra drivan tar slut
    { at: 1, fil: NORRUT, sida: 0.7, radie: 4.3, in_: rikt + Math.PI / 2 - 0.3, blad: plats(L / 2 - 0.3, 3.4) }
  ] as const).map(({ at, fil, sida, radie, in_, blad }) => {
    // Linjen in korsar gatans linje i h (u meter norrut). Där rundas hörnet
    const ix = Math.sin(in_), iz = Math.cos(in_), sx = blad[0] - ix * TILL_BLAD, sz = blad[1] - iz * TILL_BLAD
    const v0 = -(sx - MITT[0]) * nz + (sz - MITT[1]) * nx, dv = -ix * nz + iz * nx, t = (sida - v0) / dv, u = (sx + ix * t - MITT[0]) * nx + (sz + iz * t - MITT[1]) * nz
    const bage = Math.acos(at * (ix * nx + iz * nz)), T = radie * Math.tan(bage / 2), u0 = u - at * T, f = (d: number, fore: number) => sida + (fil - sida) * mjuk((d - fore) / 15)
    const l: P2[] = [], ut: P2[] = []
    for (let d = LANGT; d > 0; d -= TATT) l.push(gata(u0 - at * d, f(d, 3)))
    for (let a = 0; a < bage; a += TATT / radie) l.push(gata(u0 + at * radie * Math.sin(a), sida + Math.sign(dv) * radie * (1 - Math.cos(a))))
    const kvar = -t - T
    for (let d = Math.max(0, kvar); d > 0; d -= TATT) l.push([sx - ix * d, sz - iz * d])
    l.push([sx, sz])
    // Ut: från där han backat till, och bort åt samma håll som förut
    for (let d = -3; d < LANGT; d += TATT) ut.push(gata(u0 + at * d, f(d, -3)))
    return { in_: l, ut }
  })
}
