// Räknar fram marken runt om till data/hojd-ute.json ur uppmätta nivåer (data/matning/niva-ute.json, ur drönarfotona): node verktyg/hojd_ute.mjs
// En mjuk yta (kubisk B-spline, som hojd.ts läser) anpassas till vägarnas höjder, som hålls plana i sidled, och marken emellan spänns som en böjlig skiva.
// `vikt` säger var den gäller: 0 på Rallarringen, tomterna och infarten, där data/hojd.json gäller helt oförändrad.
import { readFileSync, writeFileSync } from 'node:fs'
const R = new URL('..', import.meta.url).pathname, las = (f) => JSON.parse(readFileSync(R + f, 'utf8'))
const N = las('data/matning/niva-ute.json'), K = las('data/karta.json'), G = las('data/gata.json'), H = las('data/hojd.json')
const X0 = -260, Z0 = -430, S = 4, NX = 114, NZ = 219 //     nätet
const VS = 2, VX = 196, VZ = 211, VX0 = -200, VZ0 = -220 //  viktens nät: samma rutor som hojd.json
const klamp = (v, a, b) => (v < a ? a : v > b ? b : v), mjuk = (a, b, v) => { const t = klamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/** De sexton styrpunkterna runt en plats, och hur mycket var och en väger. Samma räkning som i hojd.ts. */
function bas(x, z, x0, z0, s, nx, nz, ut) {
  const u = klamp((x - x0) / s, 0, nx - 1), v = klamp((z - z0) / s, 0, nz - 1), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
  const w = (t) => [(1 - t) ** 3 / 6, (4 - 6 * t * t + 3 * t ** 3) / 6, (1 + 3 * t + 3 * t * t - 3 * t ** 3) / 6, t ** 3 / 6], wx = w(a), wz = w(b)
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) { ut.i[q * 4 + p] = klamp(j + q - 1, 0, nz - 1) * nx + klamp(i + p - 1, 0, nx - 1); ut.w[q * 4 + p] = wz[q] * wx[p] }
  return ut
}
const tom = () => ({ i: new Int32Array(16), w: new Float64Array(16) }), prov = (d, b) => { let y = 0; for (let k = 0; k < 16; k++) y += d[b.i[k]] * b.w[k]; return y }
const mm = new Int16Array(Uint8Array.from(Buffer.from(H.mm, 'base64')).buffer), B1 = tom()
const gammal = (x, z) => prov(mm, bas(x, z, H.x0, H.z0, H.steg, H.nx, H.nz, B1)) / 1000

// --- Var de gamla höjderna gäller: Rallarringen med infarten, och tomternas hela hölje ---
const avstLinje = (l, x, z) => { let d = 1e9; for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], ex = l[i][0] - ax, ez = l[i][1] - az, t = klamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)) } return d }
const inne = (p, x, z) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i; return i }
const holje = (P) => { const p = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), k = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), halv = (l) => { const u = []; for (const q of l) { while (u.length > 1 && k(u.at(-2), u.at(-1), q) <= 0) u.pop(); u.push(q) } u.pop(); return u }; return [...halv(p), ...halv(p.reverse())] }
const gator = K.vagar.filter((v) => v.namn === 'Rallarringen').map((v) => v.linje), tomter = [holje(gator.flat().filter(([x]) => x > -100))]
for (const t of G.tomter) {
  const hus = K.byggnader.filter((b) => b.nr === t.nr || b.horTill === t.nr).flatMap((b) => b.kontur), p = [...(t.ytor ?? []).flatMap((y) => y.poly), ...['hackar', 'staket', 'murar'].flatMap((s) => (t[s] ?? []).flatMap((h) => h.linje)), ...(t.bodar ?? []).flatMap((b) => b.poly), ...hus]
  if (p.length > 2) tomter.push(holje(p))
}
tomter.push(N.oforandrat)
/** Meter utanför det som ska vara oförändrat. */
const utanfor = (x, z) => { let d = Math.min(...gator.map((l) => avstLinje(l, x, z))) - 5; for (const t of tomter) d = Math.min(d, inne(t, x, z) ? 0 : avstLinje([...t, t[0]], x, z)); return d }
// Styrpunkten når två rutor bort: inom fyra meter från det oförändrade är alla noll
const vikt = new Uint8Array(VX * VZ)
for (let j = 0; j < VZ; j++) for (let i = 0; i < VX; i++) vikt[j * VX + i] = Math.round(255 * mjuk(VS * 2 * 1.42, N.overgang, utanfor(VX0 + i * VS, VZ0 + j * VS)))
const B2 = tom(), andel = (x, z) => prov(vikt, bas(x, z, VX0, VZ0, VS, VX, VZ, B2)) / 255

// --- Det ytan ska gå igenom: [x, z, y, hur viktigt] ---
const krav = [], lagg = (x, z, y, w) => { if (x > X0 - 4 && x < X0 + S * NX && z > Z0 - 4 && z < Z0 + S * NZ) krav.push([x, z, y, w]) }
/** Det uppmätta längs en linje, var annan meter, jämnat i längdled så att vägen inte får knyckar. */
function langs(p, jamn) {
  const ut = [], s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  const L = s.at(-1), n = Math.max(1, Math.round(L / 2)), vid = (t, q) => { let i = 1; while (i < s.length - 1 && s[i] < t) i++; const u = klamp((t - s[i - 1]) / (s[i] - s[i - 1] || 1), 0, 1); return p[i - 1][q] + (p[i][q] - p[i - 1][q]) * u }
  for (let k = 0; k <= n; k++) {
    const t = (L * k) / n; let y = 0, m = 0
    const v = Math.min(jamn * 2, t, L - t) // ändarna ligger kvar
    for (let d = -v; d <= v + 1e-6; d += Math.max(0.5, v / 10)) { const w = Math.exp(-2 * (d / (jamn || 1)) ** 2); y += w * vid(t + d, 2); m += w }
    ut.push([vid(t, 0), vid(t, 1), m ? y / m : vid(t, 2)])
  }
  return ut
}
for (const v of N.vagar) {
  const p = langs(v.linje, v.jamn ?? 14)
  p.forEach(([x, z, y], i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l
    for (let o = -v.halv; o <= v.halv + 0.01; o += v.halv / 2) lagg(x + nx * o, z + nz * o, y + (v.fall ?? 0) * o, v.vikt ?? 1)
  })
}
for (const [x, z, y, r = 3, w = 0.3] of N.punkter) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) lagg(x + a * r, z + b * r, y, w)
// Där de gamla höjderna gäller, och i övergången, följer ytan dem
for (let z = VZ0; z <= 200; z += 3) for (let x = VX0; x <= 190; x += 3) { const v = andel(x, z); if (v < 0.6) lagg(x, z, gammal(x, z), 0.6 - v) }

// --- Lös: minsta felet i kraven, med så lite böjning som möjligt däremellan (konjugerade gradienter) ---
const n = NX * NZ, bitar = krav.map(([x, z, y, w]) => ({ ...bas(x, z, X0, Z0, S, NX, NZ, tom()), y, v: w })), BOJ = N.bojning ?? 0.02, SPANN = N.spanning ?? 0.002
const gang = (c) => {
  const ut = new Float64Array(n)
  for (const b of bitar) { const e = prov(c, b) * b.v; for (let k = 0; k < 16; k++) ut[b.i[k]] += b.w[k] * e }
  const boj = (a, m, b, w) => { const e = (c[a] - 2 * c[m] + c[b]) * w; ut[a] += e; ut[m] -= 2 * e; ut[b] += e }, spann = (a, b) => { const e = (c[b] - c[a]) * SPANN; ut[b] += e; ut[a] -= e }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i
    if (i + 2 < NX) boj(k, k + 1, k + 2, BOJ); if (j + 2 < NZ) boj(k, k + NX, k + 2 * NX, BOJ); if (i + 1 < NX) spann(k, k + 1); if (j + 1 < NZ) spann(k, k + NX)
    if (i + 1 < NX && j + 1 < NZ) { const e = (c[k] - c[k + 1] - c[k + NX] + c[k + NX + 1]) * 2 * BOJ; ut[k] += e; ut[k + 1] -= e; ut[k + NX] -= e; ut[k + NX + 1] += e }
  }
  return ut
}
const h = new Float64Array(n); for (const b of bitar) for (let k = 0; k < 16; k++) h[b.i[k]] += b.w[k] * b.v * b.y
const dot = (a, b) => { let s = 0; for (let k = 0; k < n; k++) s += a[k] * b[k]; return s }
const c = new Float64Array(n), r = Float64Array.from(h), p = Float64Array.from(r); let rr = dot(r, r); const r0 = rr
for (let v = 0; v < 6000 && rr > r0 * 1e-14; v++) { const q = gang(p), a = rr / dot(p, q); for (let k = 0; k < n; k++) { c[k] += a * p[k]; r[k] -= a * q[k] } const ny = dot(r, r), b = ny / rr; rr = ny; for (let k = 0; k < n; k++) p[k] = r[k] + b * p[k] }

// --- Skriv, och säg hur väl det blev ---
const d = Int16Array.from(c, (v) => klamp(Math.round(v * 1000), -32767, 32767)), rader = []
for (let k = 0; k < vikt.length;) { let m = k; while (m < vikt.length && vikt[m] === vikt[k]) m++; rader.push(m - k, vikt[k]); k = m }
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
writeFileSync(R + 'data/hojd-ute.json', JSON.stringify({ x0: X0, z0: Z0, steg: S, nx: NX, nz: NZ, mm: b64(d), vikt: b64(Uint16Array.from(rader)) }))
const B3 = tom(), ny = (x, z) => prov(d, bas(x, z, X0, Z0, S, NX, NZ, B3)) / 1000, yta = (x, z) => { const v = x < VX0 || x > 190 || z < VZ0 || z > 200 ? 1 : andel(x, z); return v ? gammal(x, z) * (1 - v) + ny(x, z) * v : gammal(x, z) }
for (const v of N.vagar) {
  const q = langs(v.linje, v.jamn ?? 14); let fel = 0, lut = 0, tvar = 0, sum = 0, m = 0
  q.forEach(([x, z, y], i) => {
    if (x < X0 || x > 190 || z < Z0 || z > 440) return
    const e = Math.abs(yta(x, z) - y); fel = Math.max(fel, e); sum += e; m++
    if (i) { const [a, b] = q[i - 1], l = Math.hypot(x - a, z - b); lut = Math.max(lut, Math.abs(yta(x, z) - yta(a, b)) / l); const nx = -(z - b) / l, nz = (x - a) / l; tvar = Math.max(tvar, Math.abs(yta(x + nx * v.halv, z + nz * v.halv) - yta(x - nx * v.halv, z - nz * v.halv)) / (2 * v.halv)) }
  })
  console.log(v.namn.padEnd(28), `fel ${(sum / m).toFixed(2)} (högst ${fel.toFixed(2)}) m, brantast ${(lut * 100).toFixed(1)} %, i sidled ${(tvar * 100).toFixed(1)} %`)
}
console.log(`${krav.length} krav, ${JSON.stringify(las('data/hojd-ute.json')).length} tecken`)
