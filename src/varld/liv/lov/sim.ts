/**
 * Löven på tomten på nr 7, medan han går där med lövblåsen: de ligger på gräset, uppfarten och taken, rycks med av luften, dansar, singlar ner och lägger sig igen.
 * Ren räkning utan three (verktyg/lovprov.mjs provar den). Allt räknas i husets ram, och skrivs i världen till `data`. Bara de som rör sig kostar något.
 */
import type { Kvalitet } from '../../typer'
import { slump } from '../../slump'
import { STRALE, type Blas } from '../blas'
import { iRam, OMR, ram, ytorna, type Ytor } from './ytor'

/** Så många löv finns det. */
export const LOV: Record<Kvalitet, number> = { lag: 900, mellan: 2800, hog: 3400 }
/** Hörnet av gräsmattan dit han driver dem, i husets ram. Där får de ligga lite längre. */
export const HOG7 = { X: 17.6, Z: 3.4, r: 1.7 } as const

const { sin, cos, exp, sqrt, abs, min, max, floor, ceil, PI } = Math
/** Vad ett löv gör: ligger, är i luften eller rullar, eller krymper bort. */
const LIGGER = 0, FAR = 1, KRYMPER = 2
/** Längsta steget i sekunder, luftens fart i munstycket (m/s) och tyngden. */
const STEG = 1 / 48, UT = 26, G = 9.81
/** Så hårt blåser det s meter bort, mitt i strålen. Den tar slut lite före sin längd, annars hamnar vågen för långt fram. */
const fart = (s: number) => { const u = (s - STRALE.langd * 0.28) / (STRALE.langd * 0.57); return (UT / (1 + s * 1.3)) * (u <= 0 ? 1 : u >= 1 ? 0 : 1 - u * u * (3 - 2 * u)) }
/** Mot marken och taket plattas strålen ut och tar bredare än i fria luften. */
const BRED = Math.tan(STRALE.vinkel) * 1.45
/** Nästan sinus, på en bråkdel av tiden: virvlarna behöver inte mer. */
const sv = (x: number) => { const u = x * 0.1591549 - floor(x * 0.1591549 + 0.5); return u * (8 - 16 * abs(u)) }
/**
 * Vågen: strax framför strålen rullar luften upp, bakåt och ner igen, och löven följer med runt. Den följer mitten av svepet och inte varje slag, därför hänger den ihop medan han går.
 * ut = meter från munstycket till mitten, upp = hur högt den ligger, rs och rh = hur stor den är framåt och uppåt, bred = åt sidan, fart = m/s runt, lyft = m/s rakt upp i mitten.
 * bak = så stor del av farten den har på vägen tillbaka: mer, så ramlar löven ner bakom honom och det blir inte rent.
 */
const VAG = { ut: 1.7, upp: 0.5, rs: 1.15, rh: 0.6, bred: 1, fart: 4.2, bak: 0.2, lyft: 1.5 } as const
/** Nya löv faller hellre där det var minst så många sekunder sedan han blåste. Inget försvinner så nära honom, meter. */
const NYSS = 170, IFRED = 8.5
/** Högarna: rutans sida, hur mycket plats ett löv tar när de ligger huller om buller (kubikmeter), hur höga de blir och hur branta innan de rasar. */
const RUTA = 0.2, LUFT = 0.00065, HOGST = 0.24, REPOS = 0.2
const KVADRAT = (OMR.x1 - OMR.x0) * (OMR.z1 - OMR.z0)
const HX = Math.round((OMR.x1 - OMR.x0) / RUTA) + 2, HZ = Math.round((OMR.z1 - OMR.z0) / RUTA) + 2

export class Lov {
  /** Per löv: x, y, z i världen, längden i meter (0 = borta), och vridningen som kvaternion (x, y, z, w). Bladet ligger i sitt eget xz-plan med ovansidan mot +y och skaftet mot -z. */
  readonly data: Float32Array
  /** Per löv: färgton 0 till 1, form 0 (björk) till 1 (lönn), och ett frö 0 till 1. */
  readonly slag: Float32Array
  /** Per löv: meter över det som finns under, lutningen där som normalens x och z i världen, och hur djupt i en hög det ligger, 0 till 1. */
  readonly under: Float32Array
  /** Hur många som rör sig just nu. */
  rorliga = 0
  tid = 0
  #r: () => number
  #y: Ytor = ytorna()
  // Läget i ramen, farten, vridningen (kvaternion) och hur fort den ändras
  #p: Float32Array; #v: Float32Array; #q: Float32Array; #w: Float32Array
  /** Det som är sig likt för ett löv: längd, luftmotstånd platt och på kant, och lutningen det helst ligger i. */
  #typ: Float32Array
  /** Det som ändras: växt 0 till 1, lyft, friktion, oro i luften, golvets höjd, dess lutning i X och Z. */
  #nu: Float32Array
  #lage: Uint8Array; #pa: Int8Array; /** Har det blåsts, och är det på väg bort medan det ännu far? */ #blast: Uint8Array; #bort: Uint8Array; #rord: Uint8Array; #skakar: Uint8Array
  /** När det ska krympa bort, och när det senast fick luft. */
  #slut: Float64Array; #sen: Float64Array
  /** Så mycket löv som ligger i varje ruta, som höjd i meter. */
  #hog = new Float32Array(HX * HZ)
  /** När varje kvadratmeter senast blåstes: nya löv faller hellre där det var längesedan. */
  #blastNar = new Float32Array(KVADRAT)
  /** Platser att ligga på: X, Z och höjden att leta golvet från. Först marken, sedan taken. */
  #platser: Float32Array; #antalMark: number
  /** Blåsen i ramen nu och i förra bilden: plats, riktning, styrka. */
  #b = new Float64Array(7); #f = new Float64Array(7)
  /** Vågen: riktningen vågrätt, styrkan, och handen den räknas från. */
  #vag = { x: 0, z: 1, k: 0 }
  /** Hur många som ligger på varje kvadratmeter, och hur många som ska göra det. */
  #ligger = new Float32Array(KVADRAT); #ska = new Float32Array(KVADRAT)
  #svep = 0

  constructor(readonly antal: number, readonly fro = 7) {
    const n = antal
    this.data = new Float32Array(n * 8); this.slag = new Float32Array(n * 3); this.under = new Float32Array(n * 4)
    this.#p = new Float32Array(n * 3); this.#v = new Float32Array(n * 3); this.#q = new Float32Array(n * 4); this.#w = new Float32Array(n * 3); this.#typ = new Float32Array(n * 5); this.#nu = new Float32Array(n * 7)
    this.#lage = new Uint8Array(n); this.#pa = new Int8Array(n); this.#blast = new Uint8Array(n); this.#bort = new Uint8Array(n); this.#rord = new Uint8Array(n); this.#skakar = new Uint8Array(n); this.#slut = new Float64Array(n); this.#sen = new Float64Array(n)
    this.#r = slump(fro)
    const [mark, tak] = this.#sok()
    this.#platser = new Float32Array([...mark, ...tak]); this.#antalMark = mark.length / 3
    for (let i = 0; i < mark.length; i += 3) this.#ska[this.#kvadrat(mark[i], mark[i + 1])] += (n * PAMARK) / (mark.length / 3)
    for (let i = 0; i < tak.length; i += 3) this.#ska[this.#kvadrat(tak[i], tak[i + 1])] += (n * (1 - PAMARK)) / (tak.length / 3)
    this.borja()
  }

  /** Strör ut dem på nytt. Ser likadant ut varje gång. */
  borja() {
    const r = (this.#r = slump(this.fro + 1)), { slag } = this, typ = this.#typ
    this.tid = 0; this.#svep = 0; this.#hog.fill(0); this.#blastNar.fill(-1e3); this.#ligger.fill(0); this.#f[6] = this.#vag.k = 0; this.rorliga = 0
    for (let i = 0; i < this.antal; i++) {
      const lonn = r() < 0.42, f = r(), l = lonn ? 0.085 + r() * 0.04 : 0.056 + r() * 0.03
      slag[i * 3] = r(); slag[i * 3 + 1] = lonn ? 0.86 + r() * 0.14 : r() * 0.14; slag[i * 3 + 2] = f
      // Stora torra löv faller långsamt, små blöta fort
      const o = i * 5; typ[o] = l; typ[o + 1] = 5 + r() * 4.5; typ[o + 2] = 0.45 + r() * 0.5; typ[o + 3] = (r() - 0.5) * 0.42; typ[o + 4] = (r() - 0.5) * 0.42
      this.#nu[i * 7] = 1; this.#v.fill(0, i * 3, i * 3 + 3); this.#w.fill(0, i * 3, i * 3 + 3); this.#blast[i] = this.#bort[i] = 0; this.#slut[i] = Infinity; this.#skakar[i] = 0
      const p = this.#plats(), y = this.#y
      y.golv(p[0], p[1], p[2], 0.05)
      this.#satt(i, p[0], y.y, p[1]); this.#ligg(i); this.#skriv(i)
    }
  }

  /** Strålen från blåsen flyttar löven dt sekunder framåt. Sant om något rörde sig. */
  stega(dt: number, blas: Readonly<Blas>): boolean {
    const t = min(max(dt, 0), 0.25)
    if (!(t > 0)) return false
    const n = ceil(t / STEG - 1e-6), h = t / n, b = this.#b, f = this.#f, nu = this.#rord, styrka = blas.styrka > 0.01 && Number.isFinite(blas.x + blas.y + blas.z) ? min(1, blas.styrka) : 0
    if (styrka) {
      const [X, Z] = iRam(blas.x, blas.z)
      b[0] = X; b[1] = blas.y; b[2] = Z; b[3] = blas.dx * ram.c + blas.dz * ram.s; b[4] = blas.dy; b[5] = blas.dz * ram.c - blas.dx * ram.s
    }
    b[6] = styrka
    // Ett långt steg delas upp, och munstycket sveper emellan. Har han just börjat eller flyttats räknas bara platsen nu
    const hopp = !f[6] || !styrka || (b[0] - f[0]) ** 2 + (b[1] - f[1]) ** 2 + (b[2] - f[2]) ** 2 > 2.2
    nu.fill(0)
    for (let k = 1; k <= n; k++) {
      const u = hopp ? 1 : k / n, i = 1 - u, dx = b[3] * u + f[3] * i, dy = b[4] * u + f[4] * i, dz = b[5] * u + f[5] * i, l = 1 / (sqrt(dx * dx + dy * dy + dz * dz) || 1)
      this.tid += h
      this.#steg(h, styrka, b[0] * u + f[0] * i, b[1] * u + f[1] * i, b[2] * u + f[2] * i, dx * l, dy * l, dz * l)
    }
    f.set(b)
    let ror = false, antal = 0
    for (let i = 0; i < this.antal; i++) { if (nu[i]) { this.#skriv(i); ror = true } if (this.#lage[i] === FAR) antal++ }
    this.rorliga = antal
    return ror
  }

  #steg(h: number, styrka: number, mx: number, my: number, mz: number, dx: number, dy: number, dz: number) {
    const { antal, tid } = this, P = this.#p, V = this.#v, Q = this.#q, W = this.#w, typ = this.#typ, N = this.#nu, lage = this.#lage, rord = this.#rord, yta = this.#y, rack = STRALE.langd * 1.06, pas = this.#pa
    // Strålens sida, vågrätt
    const dl = sqrt(dx * dx + dz * dz) || 1, sx = dz / dl, sz = -dx / dl
    // Vågen vrider sig lugnt efter svepet och räknas från handen, som inte svänger med
    const vag = this.#vag, vk = vag.k < 0.02 ? 1 : 1 - exp(-h * 3)
    if (styrka) { vag.x += (dx / dl - vag.x) * vk; vag.z += (dz / dl - vag.z) * vk }
    vag.k += (styrka - vag.k) * (1 - exp(-h * (styrka > vag.k ? 5 : 3)))
    const vl = sqrt(vag.x * vag.x + vag.z * vag.z) || 1, fx = vag.x / vl, fz = vag.z / vl, hx0 = mx - (dx / dl) * 1.05, hz0 = mz - (dz / dl) * 1.05, styv = vag.k > 0.05 ? vag.k : 0
    const dampo = exp(-h * 2), brisX = sin(tid * 0.31) * 0.22 + 0.12, brisZ = cos(tid * 0.23) * 0.2
    this.#sopa(h)
    for (let i = 0; i < antal; i++) {
      const l = lage[i], p = i * 3
      if (l === KRYMPER) { const n = i * 7; rord[i] = 1; if ((N[n] -= h * 0.4) <= 0) this.#ny(i); continue }
      let U = 0, rx = 0, ry = 0, rz = 0, s = 0
      if (styrka) {
        rx = P[p] - mx; rz = P[p + 2] - mz
        if (rx * rx + rz * rz < 26) { ry = P[p + 1] - my; s = rx * dx + ry * dy + rz * dz } else s = 99
        if (s > -0.05 && s < rack) {
          const w = 0.1 + BRED * max(0, s), e = (rx * rx + ry * ry + rz * rz - s * s) / (w * w)
          if (e < 4) U = styrka * fart(max(0, s)) * exp(-1.05 * e)
        }
      }
      if (l === LIGGER) {
        if (U < 0.8) { if (this.#skakar[i]) { this.#skakar[i] = 0; rord[i] = 1 } continue }
        // Platta löv sitter kvar tills det blåser nog. I gräset sitter de hårdare än på sten och tegel, och djupt i högen har de lä
        const f = this.slag[p + 2], grans = (2.3 + 2.5 * f * f) * (pas[i] === -1 && yta.gras(P[p], P[p + 2]) ? 1.25 : 0.75) * (1 + 1.6 * this.under[i * 4 + 3])
        if (U < grans) { const a = max(0, U / grans - 0.42); this.#skakar[i] = floor(a * 400); rord[i] = 1; continue }
        this.#lossa(i, U)
      }
      // --- I luften eller rullande ---
      rord[i] = 1
      const n = i * 7, q = i * 4, o = i * 5, f = this.slag[p + 2] * 6.283, lyft = N[n + 1], over = P[p + 1] - N[n + 4]
      if (this.#bort[i]) { if ((N[n] -= h * 0.8) <= 0) { this.#ny(i); continue } } else if (N[n] < 1) N[n] = min(1, N[n] + h * 1.1)
      let oro = N[n + 3] * dampo
      if (U > 0.5) this.#sen[i] = tid
      const orka = min(9, U * 0.55); if (orka > oro) oro = orka
      N[n + 3] = oro
      // Virvlar: några vågor som far fram genom luften, och varje löv känner dem lite olika
      const X = P[p], Y = P[p + 1], Z = P[p + 2], a = sv(2.6 * X + 3.1 * Y - 11.3 * tid + f), b = sv(3.3 * Z - 2.2 * Y + 9.1 * tid + 1.9 * f), c = sv(1.9 * (X - Z) + 6.7 * tid + 2.7 * f)
      const stilla = min(1, over * 6) // i lä nere vid marken
      let ux = brisX * stilla + oro * 0.3 * b, uy = oro * (0.16 * a + 0.1 * c), uz = brisZ * stilla + oro * 0.3 * c
      if (U > 0.05) {
        // Luften far ut från munstycket, och framför honom rullar den upp i en våg som bär några av dem högt
        const vx = rx + dx * 0.3, vy = ry + dy * 0.3, vz = rz + dz * 0.3, m = U / (sqrt(vx * vx + vy * vy + vz * vz) || 1), topp = 0.3 + 2.1 * lyft, u = max(-0.7, 1 - over / topp), sida = U * 0.3 * b
        ux += vx * m + sx * sida; uz += vz * m + sz * sida
        uy += (over < 0.12 ? max(0, vy * m) : vy * m * 0.6) + U * u * (0.1 + 0.62 * lyft + 0.16 * a)
      }
      if (styv) {
        const ax = X - hx0, az = Z - hz0, fram = ax * fx + az * fz - 1.05
        if (fram > 0.1 && fram < 4.6) {
          // Utanför takfoten räknas höjden från munstycket: där bär luften dem en bit till innan de faller
          const u = (fram - VAG.ut) / VAG.rs, w = (min(over, max(0, Y - my + 0.25)) - VAG.upp) / VAG.rh, e = (ax * fz - az * fx) / (VAG.bred + 0.32 * fram), r2 = u * u + w * w
          if (r2 < 6) {
            const k = styv * exp(0.5 * (1 - r2) - e * e) * (0.6 + 0.8 * lyft), v = -w * k * VAG.fart * (w > 0 ? VAG.bak : 1), inat = -(e > 1.3 ? 1 : e < -1.3 ? -1 : sv(e * 1.2)) * styv * exp(-0.3 * r2)
            ux += fx * v + fz * inat; uz += fz * v - fx * inat; uy += (u * VAG.fart + VAG.lyft) * k
            if (oro < 2.4 * k) N[n + 3] = 2.4 * k
          }
        }
      }
      // Luftmotståndet är stort när det möter luften platt och litet på kant: därför singlar det
      const qx = Q[q], qy = Q[q + 1], qz = Q[q + 2], qw = Q[q + 3], nx = 2 * (qx * qy - qw * qz), ny = 1 - 2 * (qx * qx + qz * qz), nz = 2 * (qy * qz + qw * qx)
      let x = V[p], y = V[p + 1] - G * h, z = V[p + 2]
      const ex = ux - x, ey = uy - y, ez = uz - z, en = ex * nx + ey * ny + ez * nz, tx = ex - en * nx, ty = ey - en * ny, tz = ez - en * nz, kn = typ[o + 1] * abs(en) * h, kt = typ[o + 2] * sqrt(tx * tx + ty * ty + tz * tz) * h, fn = (en * kn) / (1 + kn), ft = kt / (1 + kt)
      x += fn * nx + ft * tx; y += fn * ny + ft * ty; z += fn * nz + ft * tz
      // Vridningen: luften vill ställa bladet tvärs, men det slår över och pendlar. Vart fjärde snurrar runt hela vägen ner
      let wx = W[p], wy = W[p + 1], wz = W[p + 2]
      const vrid = min(60, 34 * abs(en)) * (en < 0 ? -1 : 1), damp = 1 / (1 + 3.2 * h), snurrar = f < 1.6
      if (snurrar && U < 0.5 && over > 0.15) { const k = 1 - exp(-h * 5), v = 9 + f * 3; wx += (cos(f * 4) * v - wx) * k; wz += (sin(f * 4) * v - wz) * k; wy += (1.5 - wy) * k } else {
        const fr = 7 + f * 1.3, pend = 46
        wx = (wx + h * (vrid * (ny * ez - nz * ey) + pend * sv(fr * tid + f * 9) + oro * 34 * c)) * damp; wy = (wy + h * (vrid * (nz * ex - nx * ez) + oro * 22 * a)) * damp; wz = (wz + h * (vrid * (nx * ey - ny * ex) + pend * sv(fr * 0.83 * tid + f * 5 + 1.57) + oro * 34 * b)) * damp
      }

      // --- Flytta, stanna mot väggar och landa ---
      let X1 = X + x * h, Z1 = Z + z * h, vagg = false
      const rad = typ[o] * 0.45
      if (yta.putta(X1, Z1, Y, rad * 0.6, pas[i])) {
        // Djupt inne på en gång: det kom underifrån eller uppifrån. Då stannar det där det var
        if (yta.djup > 0.3) { X1 = X; Z1 = Z; x = z = 0; if (yta.putta(X, Z, Y, 0, pas[i]) && yta.djup > 0.1) { this.#ny(i); continue } } else {
          X1 = yta.X; Z1 = yta.Z; vagg = true
          const ut = x * yta.nx + z * yta.nz
          if (ut < 0) { x -= ut * 1.15 * yta.nx; z -= ut * 1.15 * yta.nz; if (ut < -1.2) y += min(1.6, -ut * 0.22) * (0.4 + lyft) } // en del av farten går uppför väggen
        }
      }
      yta.golv(X1, Z1, Y, 0.14 + 0.95 * (abs(X1 - X) + abs(Z1 - Z)))
      const kx = yta.kx, kz = yta.kz, il = 1 / sqrt(1 + kx * kx + kz * kz), Nx = -kx * il, Ny = il, Nz = -kz * il, mark = yta.y, lag = yta.pa === -1 ? this.#hojd(X1, Z1) : 0
      let Y1 = Y + y * h
      const lutar = nx * Nx + ny * Ny + nz * Nz, kant = rad * sqrt(max(0, 1 - lutar * lutar)), mjuk = yta.pa === -1 && yta.gras(X1, Z1) ? 0.012 : yta.pa === -2 ? 0.03 : 0.004, botten = mark + (mjuk + kant * 0.85) / Ny
      if (Y1 > yta.innertak - 0.25) { Y1 = max(min(Y1, yta.innertak - 0.25), botten); y = min(y, 0) }
      N[n + 4] = mark; N[n + 5] = kx; N[n + 6] = kz; pas[i] = yta.pa
      let nere = false
      if (Y1 <= botten + 0.002) { Y1 = botten; nere = true } else if (Y1 < botten + lag) { y = max(y, 1.1); nere = lag > 0.02 && U < 0.5; if (nere) { y = 0; Y1 = min(botten + lag, Y1 + 1.2 * h) } } // kommer upp ur högen
      else if (lag > 0.004 && Y1 - y * h * 1.5 <= botten + lag) { Y1 = max(Y1, botten + lag); nere = true }
      if (nere) {
        const vn = x * Nx + y * Ny + z * Nz
        if (vn < 0) { const k = (vn < -1.4 && U > 1 ? 1.25 : 1) * vn; x -= k * Nx; y -= k * Ny; z -= k * Nz }
        const v = sqrt(x * x + y * y + z * z), mu = N[n + 2] * (mjuk > 0.01 ? 1.35 : 1), brom = mu * G * Ny * h
        if (v > 1e-5) { const k = max(0, 1 - brom / v) * exp(-h * (mjuk > 0.01 ? 2.2 : 1)); x *= k; y *= k; z *= k }
        const fart2 = x * x + y * y + z * z
        if (U > 1.4 || fart2 > 0.5) {
          // Rullar framåt på kant, som ett hjul som inte är runt
          const k = min(1, h * 14), m = min(1, 13 / (sqrt(fart2) / (rad * 1.4) + 1e-3)) / (rad * 1.4)
          wx += ((Ny * z - Nz * y) * m - wx) * k; wy += ((Nz * x - Nx * z) * m + 3 * a - wy) * k; wz += ((Nx * y - Ny * x) * m - wz) * k
          if (U > 2 && a > 0.55 && over < 0.1) y += (0.3 + 1.5 * lyft) * h * 26 // hoppar till
        } else {
          // Faller platt efter underlaget, med sin egen lilla lutning, och ligger sedan still
          const [hx, hz] = lag > 0.02 ? this.#sluttning(X1, Z1, mark + 0.05) : NOLL, brant = sqrt(hx * hx + hz * hz), t = lutar < 0 ? -1 : 1, hull = lag > 0.02 ? 1.7 : 1, lx = Nx + typ[o + 3] * hull - hx * 0.7, lz = Nz + typ[o + 4] * hull - hz * 0.7, m = t / sqrt(lx * lx + Ny * Ny + lz * lz), gx = lx * m, gy = Ny * m, gz = lz * m
          wx = 13 * (ny * gz - nz * gy); wy = 13 * (nz * gx - nx * gz); wz = 13 * (nx * gy - ny * gx)
          // En för brant hög rasar utåt
          if (brant > REPOS) { x = (-hx / brant) * 0.5; z = (-hz / brant) * 0.5 }
          if ((fart2 < 0.05 && brant <= REPOS && nx * gx + ny * gy + nz * gz > 0.985 && !(vagg && fart2 > 0.01)) || tid - this.#sen[i] > 14) { // i en trång ränna skaver det annars för evigt
            P[p] = X1; P[p + 1] = Y1; P[p + 2] = Z1; V[p] = V[p + 1] = V[p + 2] = 0; W[p] = W[p + 1] = W[p + 2] = 0; this.#stanna(i); continue
          }
        }
      }
      P[p] = X1; P[p + 1] = Y1; P[p + 2] = Z1; V[p] = x; V[p + 1] = y; V[p + 2] = z
      const wl = sqrt(wx * wx + wy * wy + wz * wz); if (wl > 26) { const k = 26 / wl; wx *= k; wy *= k; wz *= k }
      W[p] = wx; W[p + 1] = wy; W[p + 2] = wz
      const g = h * 0.5, q0 = qx + g * (wx * qw + wy * qz - wz * qy), q1 = qy + g * (wy * qw + wz * qx - wx * qz), q2 = qz + g * (wz * qw + wx * qy - wy * qx), q3 = qw - g * (wx * qx + wy * qy + wz * qz), ql = 1 / sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3)
      Q[q] = q0 * ql; Q[q + 1] = q1 * ql; Q[q + 2] = q2 * ql; Q[q + 3] = q3 * ql
      if (X1 < OMR.x0 + 0.5 || X1 > OMR.x1 - 0.5 || Z1 < OMR.z0 + 0.5 || Z1 > OMR.z1 - 0.5) this.#bort[i] = 1
    }
  }

  /** Några åt gången: har det legat färdigt, och finns det som det låg på kvar? */
  #sopa(h: number) {
    const antal = max(1, ceil((this.antal * h) / 0.4)), P = this.#p
    for (let k = 0; k < antal; k++) {
      const i = (this.#svep = (this.#svep + 1) % this.antal)
      if (this.#lage[i] !== LIGGER) continue
      const p = i * 3
      if (this.tid > this.#slut[i]) {
        // Behövs det där det ligger får det ligga kvar. Annars krymper det bort när han har gått därifrån
        const k = this.#kvadrat(P[p], P[p + 2])
        if (this.#ligger[k] < this.#ska[k] * 0.9) { this.#blast[i] = 0; this.#slut[i] = Infinity } else if ((P[p] - this.#b[0]) ** 2 + (P[p + 2] - this.#b[2]) ** 2 > IFRED * IFRED) { this.#krymp(i); continue }
      }
      if (this.#pa[i] !== -1) continue
      const lag = this.#hojd(P[p], P[p + 2]), u = P[p + 1] - this.#nu[i * 7 + 4], djup = min(1, max(0, (lag - u) / 0.12))
      if (u > lag + 0.06) { this.#hoga(i, -1); this.#lage[i] = FAR; this.#nu[i * 7 + 3] = 0; this.#sen[i] = this.tid } // sjunker ihop
      if (abs(djup - this.under[i * 4 + 3]) > 0.05) { this.under[i * 4 + 3] = djup; this.#rord[i] = 1 }
    }
  }
  #lossa(i: number, U: number) {
    const r = this.#r, p = i * 3, n = i * 7, P = this.#p
    this.#hoga(i, -1)
    this.#lage[i] = FAR; this.#blast[i] = 1; this.#skakar[i] = 0; this.under[i * 4 + 3] = 0
    const l = r(); this.#nu[n + 1] = l * sqrt(l); this.#nu[n + 2] = 0.42 + r() * 0.55; this.#nu[n + 3] = U * 0.4 // de flesta lågt, några få högt
    this.#v[p] = this.#v[p + 2] = 0; this.#v[p + 1] = 0.3 + r() * 0.7
    this.#w[p] = (r() - 0.5) * 16; this.#w[p + 1] = (r() - 0.5) * 8; this.#w[p + 2] = (r() - 0.5) * 16
    this.#blastNar[this.#kvadrat(P[p], P[p + 2])] = this.tid
  }
  #kvadrat(X: number, Z: number) { return min(OMR.z1 - OMR.z0 - 1, max(0, floor(Z - OMR.z0))) * (OMR.x1 - OMR.x0) + min(OMR.x1 - OMR.x0 - 1, max(0, floor(X - OMR.x0))) }
  #stanna(i: number) {
    const p = i * 3, P = this.#p
    if (this.#bort[i]) { this.#lage[i] = KRYMPER; return }
    this.#lage[i] = LIGGER; this.#hoga(i, 1)
    if (this.#blast[i]) this.#slut[i] = this.tid + (30 + this.#r() * 110) * ((P[p] - HOG7.X) ** 2 + (P[p + 2] - HOG7.Z) ** 2 < HOG7.r ** 2 ? 2.4 : 1)
  }
  #krymp(i: number) { this.#hoga(i, -1); this.#lage[i] = KRYMPER; this.#rord[i] = 1; this.#skakar[i] = 0 }
  /** Ett nytt löv singlar ner ur luften. */
  #ny(i: number) {
    const r = this.#r, y = this.#y, n = i * 7
    // Av några platser den där det fattas mest och var längst sedan han blåste: dit kommer han härnäst
    let p = this.#plats(), bast = Infinity
    for (let k = 0; k < 7; k++) { const q = this.#plats(), m = this.#kvadrat(q[0], q[1]), fullt = this.#ligger[m] / this.#ska[m], v = fullt + (fullt > 1 ? 4 : 0) + 2 * max(0, 1 - (this.tid - this.#blastNar[m]) / NYSS); if (v < bast) { bast = v; p = q } }
    y.golv(p[0], p[1], 99, 0)
    this.#satt(i, p[0], y.y + 2.2 + r() * 2.6, p[1])
    this.#nu[n] = 0; this.#nu[n + 1] = 0; this.#nu[n + 2] = 1.15; this.#nu[n + 3] = 0
    this.#v.fill(0, i * 3, i * 3 + 3); this.#lage[i] = FAR; this.#sen[i] = this.tid; this.#blast[i] = this.#bort[i] = 0; this.#slut[i] = Infinity; this.under[i * 4 + 3] = 0
  }
  #satt(i: number, X: number, Y: number, Z: number) {
    const r = this.#r, p = i * 3, q = i * 4, v = r() * PI, vand = r() < 0.4
    this.#p[p] = X; this.#p[p + 1] = Y; this.#p[p + 2] = Z
    // Vridet åt något håll, och en del med undersidan upp
    this.#q[q] = vand ? cos(v) : 0; this.#q[q + 1] = vand ? 0 : sin(v); this.#q[q + 2] = vand ? sin(v) : 0; this.#q[q + 3] = vand ? 0 : cos(v)
    this.#nu[i * 7 + 4] = this.#y.y; this.#nu[i * 7 + 5] = this.#y.kx; this.#nu[i * 7 + 6] = this.#y.kz; this.#pa[i] = this.#y.pa
  }
  /** Lägger ner det där det är, efter underlaget. */
  #ligg(i: number) {
    const p = i * 3, q = i * 4, o = i * 5, n = i * 7, P = this.#p, Q = this.#q, kx = this.#nu[n + 5], kz = this.#nu[n + 6], ny0 = 1 - 2 * (Q[q] ** 2 + Q[q + 2] ** 2) < 0 ? -1 : 1
    let x = -kx + this.#typ[o + 3], y = 1, z = -kz + this.#typ[o + 4]
    const l = ny0 / sqrt(x * x + y * y + z * z); x *= l; y *= l; z *= l
    // Vrider upp (0, ny0, 0) till (x, y, z): kortaste vägen
    const a = ny0 * z, c = -ny0 * x, w = 1 + ny0 * y, m = 1 / sqrt(a * a + c * c + w * w), [qx, qy, qz, qw] = [Q[q], Q[q + 1], Q[q + 2], Q[q + 3]], ax = a * m, az = c * m, aw = w * m
    Q[q] = aw * qx + ax * qw - az * qy; Q[q + 1] = aw * qy + az * qx - ax * qz; Q[q + 2] = aw * qz + az * qw + ax * qy; Q[q + 3] = aw * qw - ax * qx - az * qz
    const il = 1 / sqrt(1 + kx * kx + kz * kz), lutar = abs((-kx * x + y - kz * z) * il), mjuk = this.#pa[i] === -1 && this.#y.gras(P[p], P[p + 2]) ? 0.012 : 0.004
    P[p + 1] = this.#nu[n + 4] + (this.#pa[i] === -1 ? this.#hojd(P[p], P[p + 2]) : 0) + (mjuk + this.#typ[o] * 0.45 * 0.85 * sqrt(max(0, 1 - lutar * lutar))) / il
    this.#lage[i] = LIGGER; this.#hoga(i, 1)
  }

  // --- Högarna ---
  /** Hur högt löven ligger på marken här. */
  #hojd(X: number, Z: number) {
    const u = (X - OMR.x0) / RUTA, v = (Z - OMR.z0) / RUTA, i = floor(u), j = floor(v)
    if (i < 0 || j < 0 || i >= HX - 1 || j >= HZ - 1) return 0
    const a = u - i, b = v - j, k = j * HX + i, H = this.#hog
    return min(HOGST, (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + HX] * (1 - a) + H[k + HX + 1] * a) * b)
  }
  /** Högens lutning. Mot en vägg eller häck räknas bara den fria sidan, och mitt på en topp den lägsta: annars blir det torn. */
  #sluttning(X: number, Z: number, y: number): readonly [number, number] {
    const e = RUTA * 0.8, har = this.#hojd(X, Z), vid = (x: number, z: number) => (this.#y.putta(x, z, y, 0, -1) ? NaN : this.#hojd(x, z)), langs = (a: number, b: number) => (a !== a ? (b !== b ? 0 : (har - b) / e) : b !== b ? (a - har) / e : har - a > REPOS * e && har - b > REPOS * e ? (a < b ? a - har : har - b) / e : (a - b) / (2 * e))
    return [langs(vid(X + e, Z), vid(X - e, Z)), langs(vid(X, Z + e), vid(X, Z - e))]
  }
  /** Lägger till (1) eller tar bort (-1) ett löv ur rutorna runt om. */
  #hoga(i: number, t: 1 | -1) {
    const X = this.#p[i * 3], Z = this.#p[i * 3 + 2]
    this.#ligger[this.#kvadrat(X, Z)] += t
    if (this.#pa[i] !== -1) return
    const u = (X - OMR.x0) / RUTA, v = (Z - OMR.z0) / RUTA, a = floor(u), b = floor(v), s = (t * LUFT) / (RUTA * RUTA), H = this.#hog
    if (a < 0 || b < 0 || a >= HX - 1 || b >= HZ - 1) return
    const fu = u - a, fv = v - b, k = b * HX + a
    H[k] = max(0, H[k] + s * (1 - fu) * (1 - fv)); H[k + 1] = max(0, H[k + 1] + s * fu * (1 - fv)); H[k + HX] = max(0, H[k + HX] + s * (1 - fu) * fv); H[k + HX + 1] = max(0, H[k + HX + 1] + s * fu * fv)
  }

  // --- Platserna ---
  #plats(): [number, number, number] {
    const r = this.#r, P = this.#platser, m = this.#antalMark, t = P.length / 3 - m, k = r() < PAMARK ? floor(r() * m) : m + floor(r() * t)
    return [P[k * 3] + (r() - 0.5) * 0.04, P[k * 3 + 1] + (r() - 0.5) * 0.04, P[k * 3 + 2]]
  }
  /** Letar upp ställen på tomten och taken, tätare i vinklar, längs väggar och häckar, i rännor, ränndalar och nere vid takfoten. */
  #sok(): [number[], number[]] {
    const r = slump(4207), y = this.#y, mark: number[] = [], tak: number[] = []
    // Fläckvis tätt: vinden har lagt dem så
    const N = 24, v = Array.from({ length: N * N }, r), mjuk = (t: number) => t * t * (3 - 2 * t), brus = (x: number, z: number) => { const i = floor(x), j = floor(z), a = mjuk(x - i), b = mjuk(z - j), g = (i: number, j: number) => v[((j % N) + N) % N * N + ((i % N) + N) % N]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b }
    const flack = (X: number, Z: number) => mjuk(min(1, max(0, (brus(X / 1.7, Z / 1.7 + 0.35 * X) * 0.7 + brus(X / 0.55 + 9, Z / 0.55) * 0.3 - 0.3) / 0.42)))
    for (let n = 0; n < 90000 && mark.length < 3 * min(5000, this.antal * 2); n++) {
      const X = -6.15 + r() * 26, Z = -15.6 + r() * 22
      if (!TOMTEN.some(([a, b, c, d]) => X > a && X < b && Z > c && Z < d)) continue
      const g = y.mark(X, Z)
      if (y.putta(X, Z, g + 0.05, 0.05, -1)) continue
      // Tätast på uppfarten och framsidan, där man ser det, och i drivor längs väggar, murar och häckar
      const f = flack(X, Z)
      if (r() > (X < 0 && Z > 0 ? 1 : X > 3.9 && X < 6.2 && Z > 0.6 ? 0.7 : Z > -0.5 ? 0.25 : X > 14 ? 0.27 : 0.11) * (0.12 + 1.5 * f) + 0.4 * (0.3 + f) * y.la(X, Z, g + 0.05)) continue
      mark.push(X, Z, g + 0.1)
    }
    for (let n = 0; n < 60000 && tak.length < 3 * min(3200, this.antal * 1.5); n++) {
      const X = -4.2 + r() * 19, Z = -14.2 + r() * 17.8
      y.golv(X, Z, 99, 0)
      if (y.pa < 0 || y.putta(X, Z, y.y + 0.03, 0.05, y.pa)) continue
      const h = y.y, t = y.tak[y.pa], han = y.pa < 2 || t.ranna, b = 0.22, kx = y.kx, kz = y.kz, l = sqrt(kx * kx + kz * kz) || 1
      let v = t.ranna ? 2.2 : 0.2 + 0.75 * flack(X, Z)
      if (!t.ranna) {
        // Lite längre ner: tar taket slut är det takfoten, och reser det sig ett annat tak eller en vägg är det en ränndal
        const nx = X - (kx / l) * b, nz = Z - (kz / l) * b
        y.golv(nx, nz, 99, 0); if (y.y < h - 1 || y.pa >= 0 && y.tak[y.pa].ranna) v += 0.55; else if (y.y > h - b * l * 0.6) v += 0.9; else if (y.golv(X - (kx / l) * 1.8, Z - (kz / l) * 1.8, 99, 0), y.y < h - 1.9) v += 0.25 // nedre halvan
        v += y.la(X, Z, h) * 0.6
      }
      if (r() < (v / 1.9) * (han ? 1 : 0.25)) tak.push(X, Z, h + 0.05)
    }
    return [mark, tak]
  }

  /** Till världen. */
  #skriv(i: number) {
    const D = this.data, d = i * 8, p = i * 3, q = i * 4, n = i * 7, u = i * 4, P = this.#p, Q = this.#q, N = this.#nu, l = this.#typ[i * 5], x = ram.ox + P[p] * ram.c - P[p + 2] * ram.s, z = ram.oz + P[p] * ram.s + P[p + 2] * ram.c, kx = N[n + 5], kz = N[n + 6], il = 1 / sqrt(1 + kx * kx + kz * kz)
    let y = P[p + 1], qx = Q[q], qy = Q[q + 1], qz = Q[q + 2], qw = Q[q + 3]
    const skak = this.#skakar[i]
    if (skak) { // fladdrar i utkanten av strålen men sitter kvar
      const f = this.slag[i * 3 + 2] * 40, a = (skak / 400) * (0.5 + 0.5 * sin(this.tid * (38 + f * 0.3) + f)) * 0.9, s = sin(a / 2), c = cos(a / 2), ax = cos(f) * s, az = sin(f) * s, tx = c * qx + ax * qw - az * qy, ty = c * qy + az * qx - ax * qz, tz = c * qz + az * qw + ax * qy, tw = c * qw - ax * qx - az * qz
      qx = tx; qy = ty; qz = tz; qw = tw; y += l * 0.45 * sin(a)
    }
    D[d] = x; D[d + 1] = y; D[d + 2] = z; D[d + 3] = l * N[n]
    // Ramens vridning kring lodlinjen läggs utanpå
    const { qy: ry, qw: rw } = ram
    D[d + 4] = rw * qx + ry * qz; D[d + 5] = rw * qy + ry * qw; D[d + 6] = rw * qz - ry * qx; D[d + 7] = rw * qw - ry * qy
    const O = this.under, nx = -kx * il, nz = -kz * il
    O[u] = y - N[n + 4]; O[u + 1] = nx * ram.c - nz * ram.s; O[u + 2] = nx * ram.s + nz * ram.c
  }
}
const NOLL = [0, 0] as const
/** Så stor del av löven ligger på marken. Resten ligger på taken. */
const PAMARK = 0.5
/** Tomten på 7, som rutor i husets ram [X0, X1, Z0, Z1]: uppfarten, framsidan, gången ut, vänster om garaget, baksidan och högra gräsmattan. Häckar, väggar och stenar tas bort efteråt. */
const TOMTEN: readonly (readonly [number, number, number, number])[] = [[-6.1, 0, -0.2, 6.1], [0, 19.4, 0, 4.7], [3.95, 6.15, 4.6, 6.2], [-6.1, -3.5, -14.4, 0.1], [-5.6, 18.6, -15.5, -10.2], [14, 19.9, -13.4, 4.7]]
