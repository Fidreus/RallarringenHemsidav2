/**
 * Gräsklipparens form: kåpa, batterilucka, svart underdel, hjul, styre och uppsamlare i ett enda nät, i klipparens ram (se matt.ts).
 * Punkterna är avlästa på en bild av en liten batteriklippare, där styret är en meter högt. `r` sträcker dem så att hjulen, nosen och styret hamnar på måtten i KLIPPARE.
 */
import { Sphere, type BufferGeometry, type Vector3 } from 'three/webgpu'
import { Bygge, flytt, kurva, lerp, mjuk, tabell, v3, type P3, type Yta } from '../fordon/form'
import { KLIPPARE } from './matt'

/** Mönster som räknas i shadern (klippareyta.ts). fals = hjulsidan med hål, där hålen inte är riktiga hål. */
export const SLAG = { slat: 0, plast: 1, dack: 2, tyg: 3, lucka: 4, fals: 5 } as const
/** Hur delen rör sig. hjul: snurrar kring led.yz, bygel: vrids kring led.yz, tyg: buktar ut efter uv.x. */
export const LED = { kaross: 0, hjul: 1, bygel: 2, tyg: 3 } as const
/** Så långt bygeln fjädrar fram när man släpper den, radianer. */
export const SLAPPT = 0.47
/** 0 = på håll, 1 = låg, 2 = mellan, 3 = hög. */
export type Niva = 0 | 1 | 2 | 3

const yta = (f: number, ra: number, slag: number = SLAG.slat, o: { me?: number; ao?: number; glans?: number } = {}): Yta => ({ f, ra, slag, me: o.me, ao: o.ao, lampa: Math.round((o.glans ?? 0) * 255) }) // lampa bär klarlacken här
const GRON = yta(0x07676e, 0.5, SLAG.plast, { glans: 0.5 }), GRONSKUGGA = yta(0x07676e, 0.52, SLAG.plast, { ao: 0.62, glans: 0.3 }), SVART = yta(0x141618, 0.54, SLAG.plast, { glans: 0.25 }), INRE = yta(0x0c0d0e, 0.8, SLAG.slat, { ao: 0.35 })
const LUCKA = yta(0x14171d, 0.1, SLAG.lucka, { glans: 1 }), ROR = yta(0x121315, 0.3, SLAG.slat, { glans: 0.6 }), SKUM = yta(0x17181a, 0.86), KABEL = yta(0x111213, 0.5), ROD = yta(0xa3161c, 0.34, SLAG.slat, { glans: 0.5 })
const GUMMI = yta(0x17191a, 0.62, SLAG.dack), FALG = yta(0x151719, 0.5, SLAG.plast, { glans: 0.25 }), TYG = yta(0x101214, 0.8, SLAG.tyg), RAM = yta(0x151719, 0.66, SLAG.plast, { glans: 0.12 })

const yr = (y: number) => (y < 0.241 ? y * 1.2 : 0.2892 + (y - 0.241) * 0.93650), zr = (z: number) => (z > 0.302 ? 0.35 + (z - 0.302) * 1.5 : z > -0.151 ? 0.35 + (z - 0.302) * 1.3664 : -0.26898 + (z + 0.151) * 0.91)
/** Från bildens mått till klipparens. */
export const r = (x: number, y: number, z: number): P3 => [x * 1.2, yr(y), zr(z)]
type Rad = readonly (readonly [number, number])[]
const TAU = Math.PI * 2

/** Var ovansidan av kåpan har sina kanter, efter z: däcket i mitten, den upphöjda listen, hyllan med höjdspaken, sidans överkant och skarven mot det svarta. */
const K = {
  dy: [[-0.167, 0.245], [-0.107, 0.231], [0.05, 0.212], [0.1, 0.2], [0.222, 0.145]],
  ix: [[-0.11, 0.125], [0.067, 0.1], [0.153, 0.085], [0.222, 0.072]], iy: [[-0.167, 0.268], [-0.11, 0.257], [0.067, 0.22], [0.153, 0.193], [0.222, 0.152]],
  ox: [[-0.094, 0.13], [0.012, 0.112], [0.132, 0.096], [0.222, 0.08]], oy: [[-0.167, 0.262], [-0.094, 0.25], [0.012, 0.206], [0.132, 0.17], [0.222, 0.14]],
  hy: [[-0.064, 0.222], [-0.056, 0.189], [-0.012, 0.188], [0.004, 0.196], [0.055, 0.186], [0.168, 0.158], [0.222, 0.139]],
  ex: [[-0.083, 0.139], [-0.063, 0.149], [0.02, 0.151], [0.091, 0.15], [0.163, 0.145], [0.2, 0.138], [0.222, 0.126]], ey: [[-0.083, 0.223], [-0.063, 0.217], [-0.055, 0.203], [0.02, 0.189], [0.091, 0.168], [0.163, 0.16], [0.222, 0.143]],
  sx: [[-0.083, 0.14], [-0.063, 0.152], [-0.034, 0.156], [0.003, 0.159], [0.04, 0.16], [0.135, 0.158], [0.2, 0.15], [0.222, 0.138]], sy: [[-0.083, 0.222], [-0.063, 0.204], [-0.034, 0.165], [-0.015, 0.128], [0.003, 0.104], [0.04, 0.096], [0.082, 0.092], [0.222, 0.1]]
} satisfies Record<string, Rad>

/** Kåpan mellan hjulen, nosen framför och det svarta runt om. */
function kapa(b: Bygge, n: Niva) {
  const Z = [[0.222, 0.1, 0, -0.083], [0.222, 0.17, 0.09, 0.01, -0.04, -0.083], [0.222, 0.2, 0.163, 0.1, 0.03, 0.004, -0.012, -0.034, -0.055, -0.063, -0.083], [0.222, 0.212, 0.195, 0.163, 0.13, 0.091, 0.055, 0.02, 0.004, -0.012, -0.034, -0.055, -0.0575, -0.063, -0.073, -0.083]][n], inne = v3(...r(0, 0.1, 0.07)), p = (ut: Vector3, x: number, y: number, z: number) => ut.set(...r(x, y, z))
  const profil = (z: number): [number, number][] => {
    const t = (k: keyof typeof K) => tabell(K[k], z), ex = t('ex'), ey = t('ey'), sx = t('sx'), sy = t('sy'), ox = t('ox'), oy = t('oy'), hy = Math.min(t('hy'), z > -0.056 ? oy : 1)
    if (!n) return [[0, t('dy')], [t('ix'), t('iy')], [ox, oy], [ex, ey], [sx, sy]]
    const mx = Math.max(ex, sx) + 0.005 * mjuk(-0.083, -0.03, z), bul = (u: number): [number, number] => [lerp(lerp(ex, mx, Math.min(1, u * 2.4)), sx, mjuk(0.5, 1, u)), lerp(ey - 0.004, sy, u)]
    const ut: [number, number][] = [[0, t('dy')], [t('ix') - 0.004, t('dy')], [t('ix'), t('iy')], [ox, oy], [ox + 0.004, hy], [ex - 0.006, ey + 0.0015], [ex, ey - 0.002]]
    return n === 1 ? [...ut.slice(0, 6), bul(0.4), [sx, sy]] : n === 2 ? [...ut, bul(0.35), bul(0.7), [sx, sy]] : [...ut, bul(0.18), bul(0.42), bul(0.72), [sx, sy]]
  }
  const rader = Z.map(profil), m = rader[0].length
  // Första raden är framväggen ner mot nosen
  b.spegla(() => b.duk(Z.length + 1, m, (i, j, ut) => { const q = rader[Math.max(0, i - 1)][j]; p(ut, q[0], i ? q[1] : 0.06, Z[Math.max(0, i - 1)]) }, (_i, j) => (j === 0 && n > 1 ? GRONSKUGGA : GRON), { mitt: inne, skarpI: [1], skarpJ: n ? [1, 2, 3, 4] : [1, 2, 3] }))
  // Däcket bakåt till klaffens gångjärn, mellan fästena
  const B = [-0.083, -0.12, -0.167]
  b.spegla(() => b.duk(n > 1 ? 3 : 2, 5, (i, j, ut) => { const z = B[n > 1 ? i : i * 2], q = [[0, tabell(K.dy, z)], [0.121, tabell(K.dy, z)], [0.125, tabell(K.iy, z)], [0.1305, tabell(K.oy, z)], [0.136, 0.2]][j]; p(ut, q[0], q[1], z) }, (_i, j) => (j ? GRON : GRONSKUGGA), { mitt: inne, skarpJ: [1, 2, 3] }))

  // Nosen: platt ovansida med rundade kanter
  const N = n > 2 ? [0.353, 0.345, 0.33, 0.305, 0.27, 0.215] : n > 1 ? [0.353, 0.34, 0.31, 0.27, 0.215] : [0.353, 0.32, 0.215], sida: Rad = [[0.28, 0.112], [0.31, 0.102], [0.335, 0.085], [0.351, 0.062]], topp: Rad = [[0.2, 0.15], [0.246, 0.131], [0.305, 0.121], [0.353, 0.103]]
  b.spegla(() => b.duk(N.length, n > 1 ? 5 : 3, (i, j, ut) => {
    const z = N[i], x = tabell(sida, z), y = tabell(topp, z), q = n > 1 ? [[0, y], [x - 0.018, y], [x - 0.003, y - 0.003], [x, y - 0.01], [x + 0.001, 0.093]][j] : [[0, y], [x, y - 0.002], [x, 0.093]][j]
    p(ut, q[0], q[1], z)
  }, GRON, { mitt: v3(...r(0, 0.05, 0.25)), ...(n < 2 && { skarpJ: [1] }) }))

  // Den svarta stötfångaren runt nosen, med två klackar som går längre ner framför hjulen
  const I: Rad = [[0, 0.354], [0.035, 0.353], [0.056, 0.351], [0.0565, 0.351], [0.084, 0.337], [0.102, 0.313], [0.112, 0.28], [0.112, 0.225]], O: Rad = [[0, 0.384], [0.035, 0.382], [0.054, 0.378], [0.058, 0.381], [0.092, 0.374], [0.112, 0.354], [0.117, 0.32], [0.117, 0.225]]
  const kol = n > 1 ? [0, 1, 2, 3, 4, 5, 6, 7] : n ? [0, 2, 4, 5, 7] : [0, 4, 7], hojdled: Rad = n > 1 ? [[0, 0.1015], [0.5, 0.099], [0.86, 0.091], [1, 0.076], [1, 0]] : [[0, 0.1], [0.9, 0.093], [1, 0]]
  b.spegla(() => b.duk(kol.length, hojdled.length, (i, j, ut) => {
    const k = kol[i], [t, y] = hojdled[j]
    p(ut, lerp(I[k][0], O[k][0], t), y || (k > 2 ? 0.031 : 0.045), lerp(I[k][1], O[k][1], t))
  }, SVART, { mitt: v3(...r(0, 0.05, 0.25)), skarpI: n > 1 ? [2, 3] : [], ...(n < 2 && { skarpJ: [1] }) }))

  // Det svarta under skarven, som bak sveper upp mot styrets fäste. In = mot det gröna, ut = mot kjolens plåt
  const S: readonly (readonly [P3, P3])[] = [
    [[0.138, 0.1, 0.222], [0.15, 0.066, 0.226]], [[0.15, 0.099, 0.2], [0.166, 0.064, 0.205]], [[0.158, 0.094, 0.135], [0.171, 0.061, 0.15]], [[0.16, 0.092, 0.082], [0.172, 0.06, 0.09]], [[0.16, 0.096, 0.04], [0.172, 0.06, 0.03]],
    [[0.159, 0.104, 0.003], [0.172, 0.067, 0]], [[0.157, 0.128, -0.015], [0.172, 0.09, -0.024]], [[0.156, 0.165, -0.034], [0.172, 0.128, -0.044]], [[0.152, 0.204, -0.063], [0.172, 0.168, -0.072]], [[0.14, 0.225, -0.083], [0.172, 0.192, -0.098]], [[0.134, 0.265, -0.112], [0.171, 0.212, -0.128]]
  ]
  const s = n > 2 ? S.map((_, i) => i) : n > 1 ? [0, 1, 2, 3, 5, 6, 7, 8, 9, 10] : n ? [0, 1, 3, 5, 7, 8, 10] : [0, 5, 7, 10], tv = n > 2 ? [0, 0.12, 0.3, 0.55, 0.82, 1] : n > 1 ? [0, 0.14, 0.5, 1] : [0, 1]
  b.spegla(() => b.duk(s.length, tv.length, (i, j, ut) => {
    const [a, c] = S[s[i]], t = tv[j], bukt = Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.7 * 0.007 * (j ? 1 : 0)
    p(ut, lerp(a[0], c[0], t ** 0.7) + bukt, lerp(a[1], c[1], t) + bukt * 0.6, lerp(a[2], c[2], t))
  }, SVART, { mitt: inne, ...(n > 1 && { skarpJ: [1] }) }))
  // Kjolen: en slät skiva längs sidan, från framhjulet till bakhjulet och upp över det
  const kjol: Rad = n > 1
    ? [[0.203, 0.024], [0.192, 0.013], [-0.06, 0.019], [-0.067, 0.028], [-0.074, 0.069], [-0.078, 0.12], [-0.092, 0.158], [-0.12, 0.188], [-0.155, 0.202], [-0.196, 0.206], [-0.19, 0.216], [-0.128, 0.214], [-0.098, 0.193], [-0.072, 0.169], [-0.044, 0.129], [-0.024, 0.091], [0, 0.068], [0.03, 0.061], [0.15, 0.06], [0.192, 0.056], [0.202, 0.047]]
    : [[0.2, 0.014], [-0.064, 0.02], [-0.078, 0.12], [-0.12, 0.188], [-0.196, 0.21], [-0.098, 0.2], [-0.044, 0.129], [0, 0.066], [0.2, 0.057]], plat = kjol.map(([z, y]) => { const q = r(0, y, z); return [q[2], q[1]] as const })
  if (n) b.spegla(() => b.skiva(plat, 0.2065, 0.005, SVART, { kant: yta(0x0c0d0e, 0.95, SLAG.slat, { ao: 0.4 }) })) // blank blir kanten en streckad ljus linje på håll
  else b.spegla(() => { const id = plat.map(([z, y]) => b.horn(v3(0.2085, y, z), v3(1, 0, 0), 0, 0, SVART)); for (const [i, j, k] of [[0, 1, 7], [0, 7, 8], [1, 2, 7], [2, 6, 7], [2, 3, 6], [3, 5, 6], [3, 4, 5]]) b.tri(id[i], id[j], id[k]) })
  // Mörkret under och bakstycket mellan bakhjulen
  if (n) b.lada(0.27, 0.075, 0.60, flytt(0, 0.085, 0.075), INRE); b.lada(0.39, n ? 0.045 : 0.075, 0.42, flytt(0, n ? 0.066 : 0.08, 0.03), INRE); b.lada(0.33, 0.05, 0.12, flytt(0, 0.242, -0.29), INRE); b.lada(0.322, 0.085, n > 1 ? 0.028 : 0.1, flytt(0, 0.255, n > 1 ? -0.3 : -0.336), INRE); if (n) b.lada(0.3, 0.2, 0.02, flytt(0, 0.14, -0.292), SVART)
}

/** Den rökfärgade luckan över batteriet, och den gröna puckeln bakom som bärhandtaget sitter i. */
function lucka(b: Bygge, n: Niva) {
  // Kanten uppe på luckan (halva bredden, y, z), och foten där sidan möter kåpan
  const T: P3[] = [[0.035, 0.138, 0.299], [0.04, 0.193, 0.262], [0.044, 0.227, 0.212], [0.047, 0.2465, 0.153], [0.05, 0.2545, 0.089]], F: P3[] = [[0.041, 0.131, 0.293], [0.058, 0.141, 0.242], [0.076, 0.165, 0.194], [0.085, 0.187, 0.153], [0.09, 0.2, 0.124]]
  const steg = [1, 2, 2, 4][n], topp = kurva(T, steg), fot = kurva(F, steg), rad = topp.map((_, i) => i).filter((i) => n || i !== 1), mitt = v3(...r(0, 0.14, 0.15))
  // Tvärs över: välvd ovansida, tydlig men rundad kant, bukig sida
  const tvar = (a: Vector3, f: Vector3, j: number, ut: Vector3) => {
    const s = (u: number, w: number) => ut.set(...r(lerp(a.x, f.x, u) + w, lerp(a.y, f.y, u) + w * 0.7, lerp(a.z, f.z, u))), o = (u: number, h: number) => ut.set(...r(a.x * u, a.y + h, a.z + h * 0.3))
    if (n === 0) return [() => o(0, 0.002), () => s(0, 0), () => s(1, 0)][j]()
    if (n === 1) return [() => o(0, 0.003), () => o(0.85, 0.001), () => s(0.08, 0.003), () => s(0.45, 0.009), () => s(1, 0)][j]()
    return [() => o(0, 0.003), () => o(0.55, 0.002), () => o(0.9, 0), () => s(0.05, 0.0035), () => s(0.28, 0.0085), () => s(0.6, 0.0085), () => s(1, 0)][j]()
  }, m = [3, 5, 7, 7][n]
  b.spegla(() => b.duk(rad.length, m, (i, j, ut) => { tvar(topp[rad[i]], fot[rad[i]], j, ut) }, LUCKA, { mitt, uv: (i, j) => [i / (rad.length - 1), j / (m - 1)], ...(!n && { skarpJ: [1] }) }))
  // Puckeln bakom luckan, och ner mot däcket
  const PT: P3[] = [[0.0495, 0.2535, 0.0895], [0.0515, 0.2565, 0.088], [0.0515, 0.2565, 0.072], [0.046, 0.25, 0.055], [0.04, 0.213, 0.015]], PF: P3[] = [[0.0895, 0.198, 0.1245], [0.092, 0.2, 0.122], [0.093, 0.203, 0.104], [0.097, 0.214, 0.068], [0.09, 0.211, 0.025]]
  b.spegla(() => b.duk(n > 1 ? 5 : 3, m, (i, j, ut) => { const k = n > 1 ? i : [0, 2, 4][i]; tvar(v3(...PT[k]), v3(...PF[k]), j, ut) }, GRON, { mitt, skarpI: n > 1 ? [1, 3] : [1], ...(!n && { skarpJ: [1] }) }))
  if (n > 1) {
    // Kragen som luckan står i
    const G: P3[] = [[0, 0.124, 0.307], [0.041, 0.123, 0.304], [0.062, 0.133, 0.246], [0.081, 0.153, 0.198], [0.089, 0.17, 0.16]]
    b.spegla(() => b.duk(5, 3, (i, j, ut) => { const [x, y, z] = G[i], u = i ? 0.002 : 0; ut.set(...r(x - (j > 1 ? u * 3 : 0), y + [-0.008, 0.013, 0.0125][j], z - (j > 1 ? 0.012 : 0))) }, GRON, { mitt, skarpI: [1], skarpJ: [1] }))
    b.lada(0.03, 0.008, 0.02, flytt(...r(0, 0.261, 0.081), 0.1), SVART, n > 2 ? 0.002 : 0) // knappen som öppnar den
  }
  // Bärhandtaget: en båge längs kåpan med lång fot fram
  const H: P3[] = [[0, 0.238, 0.066], [0, 0.256, 0.034], [0, 0.27, -0.004], [0, 0.278, -0.045], [0, 0.275, -0.085], [0, 0.262, -0.112], [0, 0.236, -0.128]]
  b.ror(kurva((n > 1 ? H : n ? [H[0], H[3], H[4], H[6]] : [H[0], H[3], H[6]]).map((q) => r(...q)), n > 2 ? 2 : 1), (t) => 0.0135 + 0.006 * mjuk(0.25, 0, t) + 0.002 * mjuk(0.85, 1, t), [3, 4, 6, 8][n], SVART, { platt: 0.82, upp: v3(1, 0, 0) })
}

/** Höjdspaken på vänster sida: bara den runda svarta knoppen. En skena med hack såg ut som bokstäver på håll, och en slät flimrade mot kåpan. */
function hojdspak(b: Bygge, n: Niva) {
  b.klot([0.029, 0.021, 0.034], n > 2 ? 2 : n > 1 ? 1 : 0, flytt(...r(0.124, 0.189, 0.192), 0.35, 0.25, -0.2), SVART, n > 1 ? (p) => { if (p.z < 0) { p.z *= 0.5; p.x *= 1.06; p.y *= 1.06 } } : undefined)
}

/** Ett hjul: däck med klackar, och en skiva med sex hål. `R` = radien, `z` = axeln. */
function hjul(b: Bygge, n: Niva, R: number, z: number, B: number) {
  const x = KLIPPARE.spar, H = B / 2, varv = [7, 18, 16, 24][n]
  b.spegla(() => b.med(flytt(x, R, z), [x, R, z, LED.hjul], () => {
    if (n < 2) {
      b.svarv(n ? [[0, -H + 0.008], [R - 0.008, -H + 0.003], [R, -H + 0.008], [R, H - 0.008], [R - 0.008, H]] : [[0, -H + 0.005], [R, -H + 0.003], [R, H - 0.003]], varv, (i) => (i ? GUMMI : FALG), 0.7, undefined, n ? [0, 0, -1, 1, 1] : [0, -1, 1])
      b.svarv([[R - 0.008 * n, n ? H : H - 0.003], [0, H - 0.005]], varv, yta(FALG.f, FALG.ra!, SLAG.fals), 0.7, undefined, [1, 0])
      return
    }
    b.svarv([[R * 0.76, -H + 0.004], [R - 0.007, -H], [R, -H + 0.006], [R, H - 0.006], [R - 0.007, H], ...(n > 2 ? [[R * 0.84, H] as const] : []), [R * 0.79, H - 0.005]], varv, (i) => (i > 0 && i < 4 ? GUMMI : FALG), 0.9, undefined, [1, 1, -0.8, 0.8, 1, 1, 1])
    b.svarv([[R * 0.79, H - 0.012], [R * 0.76, -H + 0.004]], varv, INRE)
    const cirkel = (rr: number, m: number) => Array.from({ length: m }, (_, i) => [rr * Math.cos((i / m) * TAU), rr * Math.sin((i / m) * TAU)] as const), hal = Array.from({ length: 6 }, (_, i) => {
      const v = ((i + 0.5) / 6) * TAU, q = (rr: number, d: number) => [rr * R * Math.cos(v + d), rr * R * Math.sin(v + d)] as const
      return n > 2 ? [q(0.4, -0.25), q(0.62, -0.26), q(0.68, -0.19), q(0.68, 0.19), q(0.62, 0.26), q(0.4, 0.25)] : [q(0.4, -0.25), q(0.67, -0.24), q(0.67, 0.24), q(0.4, 0.25)]
    })
    b.skiva(cirkel(R * 0.795, varv), H - 0.0095, 0.009, FALG, { hal, kant: yta(FALG.f, 0.92, SLAG.slat, { ao: 0.45 }) })
    b.svarv([[R * 0.3, H - 0.006], [R * 0.25, H - 0.001], ...(n > 2 ? [[R * 0.15, H + 0.002] as const] : []), [R * 0.13, H + 0.005], [0, H + 0.005]], n > 2 ? 12 : 8, SVART, 0.7)
    // Mellan hålen en upphöjd rygg, som ekrarna på bilden
    if (n > 2) for (let i = 0; i < 6; i++) { const v = (i / 6) * TAU, q = (rr: number, ut: number): P3 => [H + ut, rr * R * Math.sin(v), rr * R * Math.cos(v)]; b.ror([q(0.2, -0.004), q(0.5, -0.003), q(0.79, -0.004)], (t) => 0.0075 - 0.002 * t, 4, FALG, { platt: 0.5, upp: v3(1, 0, 0) }) }
  }))
}

/** Styrets väg på vänster sida, från fästet till mitten av tvärröret. Allt i klipparens mått. */
const LEDEN: P3 = r(0.17, 0.241, -0.148), MOTE: P3 = r(0.158, 0.565, -0.577), KNUT: P3 = [0.204, 0.821, -0.973], SKUMMET: P3 = [0.197, 0.926, -1.031]
/** Bygelns axel. */
const AXEL: P3 = [0.2, 0.862, -0.968]
const spegel = (p: readonly P3[]): P3[] => [...p, ...p.slice(0, -1).reverse().map(([x, y, z]): P3 => [-x, y, z])]

/** Fästena bak på kåpan, det hopfällbara styret i två delar, skumgreppet, den röda bygeln, strömbrytaren och kabeln. */
function styre(b: Bygge, n: Niva) {
  const s = [3, 5, 6, 8][n], { y, z } = KLIPPARE.styre, mellan = (a: P3, c: P3, t: number): P3 => [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)]
  // Fästet: ett svart torn som kjolen sveper upp i, och det stora vredet utanpå
  const torn: Rad = n > 1 ? [[-0.063, 0.196], [-0.082, 0.227], [-0.11, 0.268], [-0.128, 0.282], [-0.158, 0.284], [-0.178, 0.268], [-0.188, 0.24], [-0.196, 0.207]] : [[-0.063, 0.196], [-0.12, 0.28], [-0.165, 0.28], [-0.196, 0.207]]
  if (n) b.spegla(() => {
    b.skiva(torn.map(([a, c]) => { const q = r(0, c, a); return [q[2], q[1]] as const }), 0.179, 0.034, SVART)
    b.med(flytt(0, LEDEN[1], LEDEN[2]), null, () => b.svarv(n > 1 ? [[0.040, 0.19], [0.040, 0.206], [0.037, 0.211], [0.029, 0.212], [0.027, 0.205], [0.011, 0.204], [0.009, 0.211], [0, 0.211]] : [[0.040, 0.19], [0.040, 0.21], [0, 0.206]], [0, 8, 10, 16][n], (i) => (n > 1 && i === 4 ? INRE : SVART), 0.6))
    if (n > 2) for (let i = 0; i < 5; i++) { const v = (i / 5) * TAU + 0.3; b.lada(0.006, 0.017, 0.005, flytt(0.207, LEDEN[1] + Math.cos(v) * 0.019, LEDEN[2] + Math.sin(v) * 0.019, v), SVART) }
    if (n > 1) b.ror([LEDEN, mellan(LEDEN, MOTE, 0.17)], 0.017, 6, SVART, { platt: 0.7, lock: true, upp: v3(1, 0, 0) }) // hylsan där röret går in
  })
  // Nedre delen är en båge: upp längs sidorna och tvärs över mellan vreden
  const H = r(0.108, 0.613, -0.634), nedre: P3[] = n > 1 ? [LEDEN, mellan(LEDEN, MOTE, 0.5), mellan(LEDEN, MOTE, 0.95), r(0.152, 0.59, -0.607), r(0.134, 0.608, -0.629), H, [0, H[1], H[2]]] : [LEDEN, MOTE, H, [0, H[1], H[2]]]
  if (n) b.ror(kurva(spegel(nedre), n > 2 ? 2 : 1), 0.0098, s, ROR)
  else b.spegla(() => b.ror([LEDEN, KNUT], 0.011, 3, ROR))
  // Övre delen sitter utanpå, böjer sig bakåt och går över i greppet
  const ned: P3 = r(0.171, 0.53, -0.531), krok: P3[] = [[0.207, 0.862, -1.018], [0.205, 0.896, -1.036]]
  b.spegla(() => b.ror(n > 1 ? kurva([ned, mellan(ned, KNUT, 0.5), KNUT, ...krok, SKUMMET], n > 2 ? 2 : 1) : n ? [ned, KNUT, krok[0], SKUMMET] : [KNUT, SKUMMET], 0.0105, s, ROR, { lock: n > 0 }))
  const horn: P3[] = n > 1 ? [SKUMMET, [0.184, 0.962, -1.009], [0.168, 0.988, -0.99], [0.152, 0.9985, -0.981], [0.136, y, z], [0, y, z]] : n ? [SKUMMET, [0.17, 0.987, -0.991], [0.14, y, z], [0, y, z]] : [SKUMMET, [0.15, y, z], [0, y, z]]
  b.ror(n > 2 ? kurva(spegel(horn), 2) : spegel(horn).map((q) => v3(...q)), 0.0155, [3, 5, 8, 10][n], SKUM, { lock: n > 1 })
  // Dödmansbygeln, i det läge där den är intryckt mot greppet
  const by: P3[] = n > 1 ? [AXEL, [0.202, 0.9, -0.986], [0.196, 0.93, -0.996], [0.18, 0.963, -0.985], [0.16, 0.985, -0.967], [0.138, 0.9905, -0.9605], [0, 0.9905, -0.9605]] : [AXEL, [0.196, 0.93, -0.994], [0.152, 0.99, -0.961], [0, 0.99, -0.961]]
  b.med(null, [0, AXEL[1], AXEL[2], LED.bygel], () => b.ror(n > 2 ? kurva(spegel(by), 2) : spegel(n ? by : [by[0], by[2], by[3]]).map((q) => v3(...q)), n > 1 ? 0.0042 : 0.0055, [3, 3, 5, 6][n], ROD))
  // Längs röret: x inåt från röret, höjden vinkelrätt upp från det, och riktningen
  const dir = v3(0, KNUT[1] - ned[1], KNUT[2] - ned[2]).normalize(), lut = Math.atan2(-dir.y, dir.z), fas = n > 2 ? 0.008 : 0
  const vid = (p: P3, x: number, upp: number, langs: number) => flytt(x, p[1] + dir.z * -upp + dir.y * langs, p[2] + dir.y * upp + dir.z * langs, lut)
  // Strömbrytarlådan på höger sida, och den lilla på vänster som bygeln också sitter i
  b.lada(0.05, 0.072, 0.15, vid(KNUT, -0.2, 0.012, -0.012), SVART, n > 1 ? 0.014 : 0)
  if (n) b.lada(0.042, 0.05, 0.062, vid(KNUT, 0.202, 0.008, 0.012), SVART, n > 1 ? 0.01 : 0)
  if (n > 1) {
    // Sidan inåt: den röda knappen och skyddet runt den. Inga lappar på klipparen: de ser ut som märken på håll
    b.med(vid(KNUT, 0, 0.012, 0.024), null, () => { b.svarv([[0.012, -0.176], [0.012, -0.169], [0.009, -0.167], [0, -0.167]], n > 2 ? 12 : 8, ROD); b.lada(0.012, 0.034, 0.007, flytt(-0.171, 0.002, -0.017, 0.25), SVART, fas / 4) })
    b.spegla(() => b.ror([[0.2, AXEL[1] - 0.02, AXEL[2]], [0.2, AXEL[1] + 0.018, AXEL[2] - 0.004]], 0.0085, 6, SVART, { lock: true }))
    // Vreden som låser den övre delen
    b.spegla(() => b.med(flytt(0, ...(r(0, 0.557, -0.57).slice(1) as [number, number])), null, () => b.svarv([[0, 0.158], [0.017, 0.158], [0.021, 0.162], [0.021, 0.176], [0.012, 0.182], [0.008, 0.2]], n > 2 ? 10 : 6, SVART, 0.7)))
    // Kabeln: två, längs röret, genom klämman, och sedan slappt ner till fästet
    const kl = r(-0.17, 0.419, -0.395), slut = r(-0.142, 0.25, -0.14)
    b.lada(0.034, 0.036, 0.022, flytt(kl[0], kl[1], kl[2], lut), SVART, fas / 2)
    for (const i of n > 2 ? [0, 1] : [0]) b.ror(kurva([[-0.2, KNUT[1] - 0.055, KNUT[2] + 0.062], [-0.211 + i * 0.012, lerp(kl[1], KNUT[1], 0.5) + 0.006, lerp(kl[2], KNUT[2], 0.5) + 0.017], [kl[0] - 0.004 + i * 0.01, kl[1] + 0.008, kl[2] + 0.014], r(-0.155 + i * 0.008, 0.345 - i * 0.012, -0.288), r(-0.147, 0.285, -0.19), slut], n > 2 ? 3 : 1), 0.0038, n > 2 ? 5 : 3, KABEL)
  }
}

/** Uppsamlaren: styv svart överdel med handtag, och tyg som buktar ut (uv.x = hur mycket). Framför den kåpans gröna klaff. */
function uppsamlare(b: Bygge, n: Niva) {
  const over = (z: number) => tabell([[-0.578, 0.476], [-0.5, 0.45], [-0.18, 0.268], [-0.14, 0.262]], z), inne = v3(...r(0, 0.28, -0.38))
  // Överdelen: en nedsänkt yta med hög rundad kant, bak rundad i hörnen
  const Z: Rad = n > 1 ? [[-0.145, 0.145], [-0.2, 0.154], [-0.27, 0.157], [-0.34, 0.16], [-0.497, 0.16], [-0.505, 0.16], [-0.535, 0.156], [-0.556, 0.142], [-0.57, 0.118], [-0.578, 0.08]] : n ? [[-0.145, 0.146], [-0.35, 0.16], [-0.53, 0.157], [-0.576, 0.1]] : [[-0.145, 0.15], [-0.555, 0.15]]
  b.spegla(() => b.duk(Z.length + 1, n > 1 ? 7 : 4, (i, j, ut) => {
    const [z, w] = Z[Math.min(i, Z.length - 1)], y = over(z), sank = n > 1 && i < 5 ? 0.011 : 0
    if (i === Z.length) { ut.set(...r(Math.min(w, [0, 0.06, 0.07, 0.08, 0.08, 0.08, 0.08][j]), y - 0.032, z - 0.002)); return }
    const q = n > 1 ? [[0, y - sank], [w - 0.052, y - sank], [w - 0.046, y], [w - 0.012, y], [w - 0.003, y - 0.004], [w, y - 0.012], [w - 0.001, y - 0.034]][j] : [[0, y], [w - 0.008, y], [w, y - 0.01], [w, y - 0.034]][j]
    ut.set(...r(q[0], q[1], i || j > 1 || (n < 2 && j) ? z : n > 1 ? -0.172 : -0.27))
  }, RAM, { mitt: inne, ...(n > 1 ? { skarpJ: [1, 2], skarpI: [4, 5] } : { skarpJ: [1] }) }))
  // Tyget: runt sidorna och baksidan i höjdled, med en kant nertill
  const V: readonly (readonly [number, number, number])[] = n > 1 ? [[0.146, -0.178, 0], [0.151, -0.28, 0.55], [0.154, -0.36, 1], [0.155, -0.44, 0.9], [0.153, -0.505, 0.45], [0.143, -0.538, 0.1], [0.115, -0.551, 0.35], [0.06, -0.554, 0.8], [0, -0.555, 1]] : n ? [[0.146, -0.178, 0], [0.153, -0.36, 1], [0.15, -0.53, 0.2], [0, -0.553, 1]] : [[0.148, -0.178, 0], [0.148, -0.545, 0], [0, -0.545, 0]]
  const ned = (z: number) => tabell([[-0.55, 0.167], [-0.28, 0.12], [-0.2, 0.115]], z), h = [2, 3, 5, 7][n]
  b.med(null, [0, 0, 0, LED.tyg], () => b.spegla(() => {
    b.duk(V.length, h, (i, j, ut) => { const [x, z, w] = V[i], t = j / (h - 1), bak = i > 4 && n > 1 ? 1 : 0; ut.set(...r(x && x + Math.sin(t * Math.PI) * 0.004 * w, lerp(over(z) - 0.03, ned(z), t), z + (bak ? 0.018 * (1 - t) : 0))) }, TYG, { mitt: inne, uv: (i, j) => [V[i][2] * Math.sin((j / (h - 1)) * Math.PI) ** 0.8, j / (h - 1)] })
    if (n > 1) b.duk(V.length, 3, (i, j, ut) => { const [x, z] = V[i], u = [0, 0.009, 0.001][j]; ut.set(...r(x && x + (i < 7 ? u : 0), ned(z) + [0.003, -0.002, -0.007][j], z - (i > 4 ? u : 0))) }, SVART, { mitt: inne })
    const id = V.map(([x, z]) => b.horn(v3(...r(x, ned(z) - 0.004, z)), v3(0, -1, 0), 0, 0, TYG)), m = b.horn(v3(...r(0, ned(-0.178) - 0.004, -0.178)), v3(0, -1, 0), 0, 0, TYG)
    for (let i = 1; i < V.length; i++) b.tri(m, id[i - 1], id[i])
  }))
  // Handtaget att lyfta den i
  const G: P3[] = [[0, 0.352, -0.318], [0, 0.394, -0.332], [0, 0.424, -0.368], [0, 0.44, -0.415], [0, 0.442, -0.448], [0, 0.424, -0.478]]
  if (n) b.ror(kurva((n > 1 ? G : [G[0], G[2], G[4], G[5]]).map((q) => r(...q)), n > 2 ? 2 : 1), 0.014, [0, 4, 6, 8][n], SVART, { platt: 0.7, upp: v3(1, 0, 0) })
  // Klaffen: gångjärnet nere, fasade sidor, och en uppvikt flik mitt på överkanten
  const L = [[-0.166, 0.254], [-0.176, 0.264], [-0.296, 0.346], [-0.305, 0.351]], X = n > 1 ? [0, 0.018, 0.037, 0.08, 0.092, 0.095] : [0, 0.09, 0.094]
  b.spegla(() => b.duk(n > 1 ? 5 : 3, X.length, (i, j, ut) => {
    const k = n > 1 ? Math.min(i, 3) : [0, 3, 3][i], z = L[k][0], y0 = L[k][1] + (n > 1 ? 0 : i ? 0.016 : -0.012), flik = n > 1 && k > 1 ? [0.01, 0.0095, 0, 0, 0, 0][j] * (k > 2 ? 1 : 0.35) : 0, ned2 = j === X.length - 1 ? 0.022 : 0, slut = i === (n > 1 ? 4 : 2)
    ut.set(...r(X[j], y0 + flik - ned2 - (slut ? 0.02 : 0), z - (flik ? 0.007 : 0)))
  }, GRON, { mitt: inne, skarpI: n > 1 ? [4] : [1], skarpJ: n > 1 ? [4] : [1] }))
  if (n > 1) {
    const [, gy, gz] = r(0, 0.249, -0.163)
    b.ror([[-0.108, gy, gz], [0.108, gy, gz]], 0.006, 5, GRON, { lock: true }); b.ror([[-0.022, gy + 0.002, gz + 0.002], [0.022, gy + 0.002, gz + 0.002]], 0.0058, 5, yta(0x565a5c, 0.4, SLAG.slat, { me: 0.9 }))
  }
}

export function byggKlippare(n: Niva): BufferGeometry {
  const b = new Bygge()
  kapa(b, n); lucka(b, n); hojdspak(b, n)
  hjul(b, n, 0.095, KLIPPARE.framhjul, 0.046); hjul(b, n, 0.1165, KLIPPARE.bakhjul, 0.05)
  if (n) for (const [R, z] of [[0.095, KLIPPARE.framhjul], [0.1165, KLIPPARE.bakhjul]]) b.ror([[-KLIPPARE.spar, R, z], [KLIPPARE.spar, R, z]], 0.007, 3, INRE)
  // Armarna som håller framhjulen, från kåpans framvägg
  if (n > 1) b.spegla(() => b.ror([[0.146, yr(0.114), 0.225], [0.146, yr(0.118), 0.29], [0.146, 0.095, KLIPPARE.framhjul]], 0.013, 4, SVART, { platt: 0.4, upp: v3(0, 0, 1) }))
  uppsamlare(b, n); styre(b, n)
  const g = b.klar(1, 0.5)
  g.boundingSphere = new Sphere(v3(0, 0.45, -0.28), 0.98)
  return g
}
