// En påhittad bana för spelprov.mjs: allt en bana kan ha, på ett ställe som inte finns. Tunnel under den egna vägen, hopp över den, delning, gräsmatta med körplattor,
// slalom, smalt och brett, höger- och vänsterkurvor, backar. Paket och plattor ligger med flit rakt ovanför och under varandra.

/** Hörnen i körriktningen: x, z, radie och halva bredden på vägen fram till nästa. Åtta raka med rundade hörn. */
const HORN = [[160, 0, 14, 3.6], [160, 80, 12, 4.7], [80, 80, 11, 3.4], [80, -60, 12, 1.9], [20, -60, 11, 1.8], [20, 52, 10, 3.25], [-42, 52, 11, 3.25], [-42, 0, 12, 3.25]]
const START = [0, 0]
export const TUNNELX = 20, HOPPX = 80, DJUP = 2.6
const TAK = -0.35, NED = 22, ROR = 6.5, VAGG = 2.35

/** En punkt varannan meter längs de raka och runt hörnen. */
function linje() {
  const tat = [], n = HORN.length, till = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d, d] }
  let fran = START, halv = HORN[n - 1][3]
  const rak = (a, b, h) => { const [ux, uz, d] = till(a, b); for (let s = 0; s < d; s += 0.25) tat.push([a[0] + ux * s, a[1] + uz * s, h]) }
  HORN.forEach(([x, z, r, h], i) => {
    const [ax, az] = till(fran, [x, z]), nasta = i + 1 < n ? HORN[i + 1] : START, [bx, bz] = till([x, z], nasta), in_ = [x - ax * r, z - az * r]
    rak(fran, in_, halv)
    const cx = in_[0] + bx * r, cz = in_[1] + bz * r
    for (let v = 0; v < Math.PI / 2; v += 0.25 / r) tat.push([cx - bx * r * Math.cos(v) + ax * r * Math.sin(v), cz - bz * r * Math.cos(v) + az * r * Math.sin(v), halv])
    fran = [x + bx * r, z + bz * r]
    halv = h
  })
  rak(fran, START, halv)
  // Bredden ändras mjukt, och kurvorna börjar inte tvärt
  const m = tat.length, jamn = (i, k, w) => { let v = 0; for (let j = -w; j <= w; j++) v += tat[(i + j + m) % m][k]; return v / (2 * w + 1) }
  const mjuk = tat.map((_, i) => [jamn(i, 0, 8), jamn(i, 1, 8), jamn(i, 2, 24)])
  return mjuk.filter((_, i) => i % 8 === 0)
}
/** Marken: platt, med nedfarter till tunneln och en kulle i öster. */
export const mark = (x, z) => {
  if (Math.abs(x - TUNNELX) < VAGG && Math.abs(z) > ROR && Math.abs(z) < NED) return -DJUP * (1 - (Math.abs(z) - ROR) / (NED - ROR))
  const t = Math.max(0, Math.min(1, (x - 100) / 50))
  return 1.4 * t * t * (3 - 2 * t)
}
const LINJE = linje()
/** Sträckan vid den punkt på linjen som är närmast (x, z), i körriktningen (tx, tz). */
export function vid(x, z, tx, tz) {
  let s = 0, bast = 1e9, ut = 0
  LINJE.forEach((p, i) => {
    const q = LINJE[(i + 1) % LINJE.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]), langs = ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / d, bort = Math.hypot(x - p[0], z - p[1])
    if (((q[0] - p[0]) * tx + (q[1] - p[1]) * tz) / d > 0.8 && bort < bast) { bast = bort; ut = s + langs }
    s += d
  })
  return ut
}
const over = vid(HOPPX, 0, 0, -1), genom = vid(TUNNELX, 0, 0, 1), gras = vid(50, -60, -1, 0), soder = vid(120, 80, -1, 0), vaster = vid(-10, 52, -1, 0)
export const PLATSER = { over, genom, gras, soder, vaster, underHopp: vid(HOPPX, 0, 1, 0), ovanpa: vid(TUNNELX, 0, 1, 0) }
export const ritning = {
  id: 'stora', linje: LINJE, mark, utanVarlden: true,
  strackor: [{ fran: gras - 16, till: gras + 16, yta: 'sten', kant: 1.6 }, { fran: soder - 20, till: soder + 20, kant: [2, 0.8] }],
  tunnlar: [{ fran: genom - NED - 1, till: genom + NED + 1, vagg: 2.2, dack: { yta: [[TUNNELX - VAGG - 0.4, -ROR], [TUNNELX + VAGG + 0.4, -ROR], [TUNNELX + VAGG + 0.4, ROR], [TUNNELX - VAGG - 0.4, ROR]], tak: TAK, golv: () => -DJUP } }],
  hopp: [{ kant: over - 5.2, langd: 8, hojd: 1.8, bredd: 6 }],
  paket: [{ s: PLATSER.ovanpa, sidor: [-2, -0.7, 0.7, 2] }, { s: genom, sidor: [-0.8, 0.8] }, { s: PLATSER.underHopp, sidor: [-1.5, 0, 1.5] }, { s: soder + 22, sidor: [-2, 0, 2] }, { s: vaster, sidor: [-1.5, 0, 1.5] }],
  turbo: [{ s: PLATSER.ovanpa + 3, sida: 0 }, { s: genom + 3, sida: 0 }, { s: over + 40, sida: 1 }, { s: soder - 4, sida: 2.2 }],
  delningar: [{ fran: soder - 8, till: soder + 1, sida: -1 }],
  slalom: [{ s: vid(160, 40, 0, 1), sida: 1 }],
  ramper: [{ s: vid(115, 0, 1, 0), sida: 1.8 }],
  halm: [[[vaster + 20, -4], [vaster + 26, -3.9], [vaster + 32, -4]]],
  losa: [{ slag: 'sopkarl', s: vaster + 10, sida: 3 }, { slag: 'boll', s: genom - 3, sida: 1 }, { slag: 'kartong', s: PLATSER.ovanpa - 3, sida: 2.4 }, { slag: 'snogubbe', s: 130, sida: 3, bara: 'jul' }],
  sigge: [{ s: 118, hem: [-4, 4], varning: 90, fran: 0, skylt: [98, 4.3] }, { s: vid(-42, 26, 0, -1), hem: [-3.7, 3.7], varning: 80, fran: 0, skylt: [vaster + 12, 4] }],
  siggefri: 60,
  omgivning: {
    hus: [[[60, 6.2], [74, 6.2], [74, 16], [60, 16]]], hackar: [{ linje: [[95, -4.4], [118, -4.4]], bredd: 0.9 }], trad: [{ x: -46.4, z: 30, r: 0.3 }, { x: 128, z: 74.4, r: 0.25 }], prylar: [[40, 4.2], [-20, 56.2], [TUNNELX + 1, -4.9]].map(([x, z]) => ({ form: 'cirkel', slag: 'lykta', x, z, r: 0.1, h: 4 })),
    racken: [-1, 1].map((at) => [[TUNNELX - 9, at * 5.2], [TUNNELX + 9, at * 5.2]]), ytor: [{ poly: [[-60, 40], [-36, 40], [-36, 62], [-60, 62]], yta: 'grus' }]
  }
}
