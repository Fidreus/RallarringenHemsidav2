/**
 * Hjullastaren som plogar gatan: en 938M på 16,4 ton med vikplogen VB400 på vintern och skopa på sommaren.
 * Hytt, motor och motvikt sitter på bakvagnen. Allt framför midjan (hjul, armar, redskap, strålkastare) vrids i hörnshadern, se LED och FRAMFOR i form.ts.
 *
 * Mått i meter ur måttbladet och uppmätta på foton rakt från sidan, framifrån, bakifrån och ovanifrån. z räknas här från MIDJAN, framåt är plus:
 *   hjulbas 3,05, axlar ±1,525, axelhöjd 0,685, däck 1,47 x 0,53, spårvidd 2,065, över däcken 2,60, över skärmarna 2,70
 *   hyttak 3,34, varningsljus 3,67, hytt 1,50 bred från z 0,0 till -1,20, golv 1,72, framruta ut till 0,22, svart nos ut till 0,52
 *   huv 1,14 bred, 2,49 hög fram och 2,27 bak, galler -3,16 till -3,40, motvikt till -3,49 och 2,22 bred, plattform 1,70 hög och 2,36 bred
 *   lyftarmens led z 0,72 y 2,04, redskapets tapp z 2,84 y 0,35, tiltarmens topp z 2,43 y 2,34, armarna ±0,48
 *   skopa 2,75 bred ut till 4,29. Plogens led z 3,73, vingar 2,0 långa, 1,0 höga i mitten och 1,3 ytterst
 */
import { Matrix4, Object3D } from 'three/webgpu'
import { uSno } from '../../miljo'
import type { Sammanhang } from '../../typer'
import type { Fordon } from '../typer'
import { FRAMFOR, LAMPA, LED, SLAG, flytt, lerp, mjuk, tabell, v3, type Bygge, type P3, type Par, type Yta } from './form'
import { gloria, maskin, rok } from './fordon'
import { lastarhjul } from './hjul'

/** Midjans z från fordonets origo, som ligger mitt i längden med plogen i V. */
const M = -0.565, AXEL = 1.525, NAV = 0.685, R = 0.735, SPAR = 1.0325, GOLV = 1.72, SATE = -0.60
/** Lyftarmens led, redskapets tapp, plogens led och hur mycket armen vrids när redskapet är lyft. */
const ARM = { z: 0.72, y: 2.04 }, TAPP = { z: 2.84, y: 0.35 }, PLOG = { z: 3.73, l: 1.97 }, LYFT = 0.175
/** Cylindern som vrider en vinge: här sitter den i fästet, och här på vingens baksida. */
const CYL = { x: 0.30, y: 0.50, z: 3.10 }, ORA = { x: 1.0, z: PLOG.z - 0.22 }
/** Skopan bärs tippad bakåt så här mycket, och ligger plant när den är nere på marken. */
const TILT = 0.42
const GUL: Yta = { f: 0xdb9e22, ra: 0.42, slag: SLAG.maskin }, GULM: Yta = { ...GUL, ao: 0.6 }, SVART: Yta = { f: 0x131416, ra: 0.5, slag: SLAG.maskin }, MATT: Yta = { f: 0x0b0b0c, ra: 0.8, ao: 0.6 }, PLAST: Yta = { f: 0x1a1b1d, ra: 0.62, slag: SLAG.maskin }
const KROM: Yta = { f: 0xc4c8cc, ra: 0.14, me: 1 }, STAL: Yta = { f: 0x8f8b80, ra: 0.42, me: 0.7 }, SLANG: Yta = { f: 0x0c0c0d, ra: 0.55 }, GALLER: Yta = { f: 0x17181a, ra: 0.55, slag: SLAG.galler }
const BLA: Yta = { f: 0x1d2f55, ra: 0.36, slag: SLAG.maskin }, BLAM: Yta = { ...BLA, f: 0x17264a, ao: 0.65 }, SKAR: Yta = { f: 0xe8a912, ra: 0.5, slag: SLAG.maskin }
const SNO: Yta = { f: 0xffffff, ra: 0.9, slag: SLAG.sno, lampa: LAMPA.vinter }, LINS: Yta = { f: 0xdfe4ea, ra: 0.12, me: 0.3 }

type ZY = readonly [number, number]
type Led = readonly [number, number, number, number]
const fram = (slag: number, x = 0, y = 0, z = 0): Led => [x, y, z + M, slag + FRAMFOR]
const FRAMVAGN = fram(LED.kaross), LYFTARM = fram(LED.arm, 1, ARM.y, ARM.z), REDSKAP = fram(LED.redskap), VINGE = fram(LED.vinge, 1)
/** Plan plåt: konturen [z, x] på höjden y. */
const plat = (b: Bygge, pkt: readonly ZY[], y: number, tjock: number, yt: Yta) => b.med(flytt(0, 0, 0, 0, 0, Math.PI / 2), null, () => b.skiva(pkt.map(([z, x]): ZY => [z, -x]), y, tjock, yt))
/** Vrider kring en punkt i sidled: plus = det som är ovanför går framåt. */
const kring = (y: number, z: number, v: number) => flytt(0, y, z, v).multiply(new Matrix4().makeTranslation(0, -y, -z))

/** Bokstäver och siffror av raka streck med snedskurna hörn, i en ruta 1 x 1. */
const TECKEN: Record<string, readonly (readonly ZY[])[]> = {
  9: [[[1, 0.47], [0.2, 0.47], [0, 0.62], [0, 0.86], [0.2, 1], [0.8, 1], [1, 0.86], [1, 0.14], [0.8, 0], [0, 0]]], 3: [[[0, 1], [0.8, 1], [1, 0.86], [1, 0.64], [0.82, 0.51], [1, 0.38], [1, 0.14], [0.8, 0], [0, 0]], [[0.3, 0.51], [0.82, 0.51]]],
  8: [[[0.18, 0.51], [0, 0.64], [0, 0.86], [0.2, 1], [0.8, 1], [1, 0.86], [1, 0.64], [0.82, 0.51], [1, 0.38], [1, 0.14], [0.8, 0], [0.2, 0], [0, 0.14], [0, 0.38], [0.18, 0.51], [0.82, 0.51]]], M: [[[0, 0], [0, 1], [0.5, 0.35], [1, 1], [1, 0]]],
  V: [[[0, 1], [0.5, 0], [1, 1]]], B: [[[0, 0], [0, 1], [0.8, 1], [0.97, 0.87], [0.97, 0.64], [0.8, 0.52], [1, 0.39], [1, 0.13], [0.82, 0], [0, 0]], [[0, 0.52], [0.8, 0.52]]], 4: [[[0.75, 0], [0.75, 1], [0, 0.3], [1.05, 0.3]]], 0: [[[0.2, 0], [0, 0.14], [0, 0.86], [0.2, 1], [0.8, 1], [1, 0.86], [1, 0.14], [0.8, 0], [0.2, 0]]]
}
/** Skriver på en yta. `plats` ger punkten u meter åt läshållet och v meter upp. */
function skriv(b: Bygge, text: string, hojd: number, plats: (u: number, v: number, ut: ReturnType<typeof v3>) => void, bakom: ReturnType<typeof v3>, y: Yta, fet = 0.085) {
  const bredd = hojd * 0.56, t = hojd * fet
  ;[...text].forEach((c, i) => {
    const x0 = i * (bredd + hojd * 0.27), w = c === 'M' ? bredd * 1.15 : bredd
    for (const s of TECKEN[c]) for (let k = 0; k < s.length - 1; k++) {
      const [ax, ay] = [s[k][0] * w, s[k][1] * hojd], [bx, by] = [s[k + 1][0] * w, s[k + 1][1] * hojd], l = Math.hypot(bx - ax, by - ay), dx = ((bx - ax) / l) * t, dy = ((by - ay) / l) * t
      b.duk(2, 2, (p, q, ut) => plats(x0 + (p ? bx + dx : ax - dx) - (q ? dy : -dy), (p ? by + dy : ay - dy) + (q ? dx : -dx), ut), y, { mitt: bakom })
    }
  })
}
/** Snö som ligger på något platt: tunn och ojämn i kanten. */
function driva(b: Bygge, x0: number, x1: number, z0: number, z1: number, y: number, h: number, n: number, m: number, fall = 0) {
  b.duk(n, m, (i, j, ut) => {
    const u = i / (n - 1), v = j / (m - 1), rand = Math.sqrt(Math.max(0, Math.min(1, Math.min(u, 1 - u) * 5, Math.min(v, 1 - v) * 5))), p = Math.sin(u * 9 + v * 5) * Math.sin(v * 11 - u * 4)
    ut.set(lerp(x0, x1, u) + 0.02 * Math.sin(v * 13) * (1 - rand), y - 0.004 + h * rand * (0.75 + 0.25 * p) - fall * v, lerp(z0, z1, v) + 0.03 * Math.sin(u * 17) * (1 - rand))
  }, SNO, { mitt: v3((x0 + x1) / 2, y - 3, (z0 + z1) / 2) })
}

/** Plogens vinge i genomskärning: [bakåt eller framåt, upp] i mitten och ytterst. Den rullar framåt upptill, mest i änden. */
const NARA: ZY[] = [[0.015, 0.16], [-0.055, 0.30], [-0.105, 0.46], [-0.115, 0.62], [-0.085, 0.78], [-0.02, 0.90], [0.07, 0.975], [0.13, 0.985]], YTTERST: ZY[] = [[0.015, 0.16], [-0.075, 0.32], [-0.145, 0.54], [-0.165, 0.78], [-0.12, 1.00], [-0.01, 1.17], [0.15, 1.28], [0.27, 1.295]]
/** Punkten på vingen: u = 0 vid leden till 1 ytterst, k = var i genomskärningen. */
const vinge = (u: number, k: number, ut = v3(), bak = 0) => {
  const i = Math.min(NARA.length - 2, Math.floor(k)), t = k - i, f = (q: 0 | 1) => lerp(lerp(NARA[i][q], NARA[i + 1][q], t), lerp(YTTERST[i][q], YTTERST[i + 1][q], t), u)
  return ut.set(0.035 + u * (PLOG.l - 0.035), f(1), PLOG.z + f(0) - bak)
}

function plog(tat: Bygge, val: <T>(...v: [T, T, T, T]) => T) {
  const fin = val(0, 1, 1, 2), n = val(2, 5, 7, 9), N = NARA.length
  tat.spegla((s) => {
    tat.med(null, VINGE, () => {
      const mitt = (fr: boolean) => v3(1, 0.7, PLOG.z + (fr ? -9 : 9))
      tat.duk(n, N, (i, j, ut) => vinge(i / (n - 1), j, ut), BLA, { mitt: mitt(true), skarpJ: [2, 4, 6], uv: (_, j) => [j > 5 ? 0.9 : 0.1, 0] })
      tat.duk(n, N, (i, j, ut) => vinge(i / (n - 1), j, ut, 0.014), BLAM, { mitt: mitt(false) })
      // Änden är en egen plåt som följer rundningen, och kanten upptill är omvikt
      tat.duk(2, N, (i, j, ut) => { vinge(1, j, ut); ut.x += 0.012; ut.z -= i * (0.05 + 0.035 * Math.sin((j / (N - 1)) * Math.PI)) }, BLA, { mitt: v3(0, 0.7, PLOG.z - 0.1) })
      tat.ror([vinge(0.02, N - 1), vinge(0.5, N - 1), vinge(1, N - 1)], 0.018, val(4, 5, 6, 8), BLA, { lock: true })
      // Skäret: två delar med skruvar, ytterst ett slitstål
      for (const [a, b] of [[0.03, 0.985], [0.995, PLOG.l + 0.02]]) tat.lada(b - a, 0.215, 0.022, flytt((a + b) / 2, 0.115, PLOG.z + 0.028, -0.10), SKAR, 0.004)
      if (fin) {
        for (let i = 0; i < 6; i++) tat.lada(0.032, 0.032, 0.014, flytt(0.17 + i * 0.325, 0.135, PLOG.z + 0.042, -0.10), { f: 0x1b1a18, ra: 0.5, me: 0.5 })
        tat.lada(0.34, 0.09, 0.02, flytt(PLOG.l - 0.17, 0.135, PLOG.z + 0.046, -0.10), SKAR, 0.004)
      }
      skriv(tat, 'VB400', 0.115, (u, v, ut) => { const x = s > 0 ? 1.02 + u : 1.45 - u; vinge(x / PLOG.l, 2.1 + v * 6.5, ut); ut.z += val(0.02, 0.006, 0.006, 0.006) }, v3(1.2, 0.6, PLOG.z - 9), { f: 0xe3b21c, ra: 0.5, ao: 0.6 })
      // Baksidan: böjda spant som sticker upp som öron, en lådbalk och fästet för cylindern
      for (const u of val([0.98], [0.27, 0.62, 0.98], [0.27, 0.62, 0.98], [0.27, 0.45, 0.72, 0.98])) {
        const kant: ZY[] = []
        // Framkanten har bladets egna knutar, annars skär den igenom där bladet är urgröpt
        for (let i = 0; i < N; i++) { const p = vinge(u, i); kant.push([p.z - (u < 0.9 ? 0.05 : 0.02), p.y]) }
        for (let i = N - 1; i >= 0; i -= i === N - 1 || !fin ? 1 : 2) { const p = vinge(u, i), h = i / (N - 1); kant.push([p.z - 0.10 - 0.07 * Math.sin(h * Math.PI) - (h > 0.99 ? 0.03 : 0), p.y + (h > 0.99 ? 0.05 : h > 0.8 ? 0.045 : 0)]) }
        tat.skiva(kant, 0.035 + u * (PLOG.l - 0.035), 0.016, BLA, { sno: 0 })
      }
      tat.lada(1.38, 0.12, 0.11, flytt(1.24, 0.30, PLOG.z - 0.172), BLAM, 0.012)
      if (fin) tat.lada(1.36, 0.07, 0.08, flytt(1.20, 0.80, PLOG.z - 0.222, 0, 0, 0.09), BLAM)
      // Örat för cylindern
      if (fin) { for (const x of [-0.05, 0.05]) tat.skiva([[PLOG.z - 0.13, 0.40], [PLOG.z - 0.16, 0.62], [PLOG.z - 0.25, 0.56], [PLOG.z - 0.27, 0.50], [PLOG.z - 0.25, 0.44]], ORA.x + x, 0.018, BLA, { sno: 0 }); tat.ror([[ORA.x - 0.075, CYL.y, ORA.z], [ORA.x + 0.075, CYL.y, ORA.z]], 0.022, val(5, 6, 8, 12), STAL, { lock: true }) }
      // Ledens rör och gummit över den
      tat.ror([[0.02, 0.17, PLOG.z + 0.02], [0.02, 0.90, PLOG.z + 0.02]], 0.044, val(5, 7, 8, 12), { ...BLAM, ao: 0.8 }, { lock: true })
      tat.duk(val(3, 4, 5, 7), 5, (i, j, ut) => { const u = i / (val(3, 4, 5, 7) - 1), h = j / 4, sadel = Math.cos(u * 1.4); ut.set(u * 0.40, lerp(0.80 + 0.10 * u, 0.985 + 0.045 * u, Math.sin(h * 1.5)) + 0.05 * sadel * Math.sin(h * 3.1), PLOG.z + lerp(-0.075, 0.145, h * h) + 0.03 * sadel * h) }, { f: 0x14161a, ra: 0.75 }, { mitt: v3(0.2, 0.7, PLOG.z - 9) })
      // Slitsula på en skruv
      if (fin) tat.ror([[1.15, 0.03, PLOG.z - 0.30], [1.15, 0.52, PLOG.z - 0.30]], 0.022, val(4, 5, 6, 8), STAL)
      if (fin) tat.med(flytt(1.15, 0.012, PLOG.z - 0.30, 0, 0, Math.PI / 2), null, () => tat.svarv([[0.10, 0], [0.115, 0.012], [0.05, 0.034], [0, 0.034]], val(6, 8, 12, 18), { f: 0x3a3d40, ra: 0.5, me: 0.5 }))
      tat.lada(0.09, 0.22, 0.09, flytt(1.15, 0.42, PLOG.z - 0.29), BLA, 0.01)
      // Markeringslampan ytterst, på en kort arm som lutar bakåt
      const t = vinge(0.97, N - 1), l = v3(t.x + 0.03, t.y + 0.25, t.z - 0.12)
      tat.ror([[t.x, t.y - 0.01, t.z - 0.13], [t.x, t.y + 0.13, t.z - 0.13], [l.x, l.y - 0.02, l.z]], 0.014, val(3, 4, 5, 7), SLANG)
      tat.lada(0.075, 0.075, 0.05, flytt(l.x, l.y, l.z), SVART, 0.02)
      tat.klot([0.03, 0.03, 0.008], val(0, 0, 1, 1), flytt(l.x, l.y, l.z + 0.026), { f: 0xe6e9ec, ra: 0.15, lampa: LAMPA.fram, ao: 0.12 })
      if (fin) tat.klot([0.03, 0.03, 0.008], val(0, 0, 1, 1), flytt(l.x, l.y, l.z - 0.026), { f: 0xb01010, ra: 0.2, slag: SLAG.reflex })
      // Snö längs överkanten, på balken och i vecken där den fastnar
      const sn = val(4, 9, 13, 19)
      tat.duk(sn, 4, (i, j, ut) => { const h = i / (sn - 1), r = Math.min(1, Math.min(h, 1 - h) * 7), v = (j / 3) * Math.PI; vinge(lerp(0.2, 0.97, h), N - 1 - 0.35, ut); ut.y += 0.012 + Math.sin(v) * r * (0.05 + 0.025 * Math.sin(h * 23 + s)); ut.z += -0.03 - Math.cos(v) * (0.07 + 0.03 * h) * r }, SNO, { mitt: v3(1, 0.6, PLOG.z) })
      if (fin) driva(tat, 0.60, 1.88, PLOG.z - 0.226, PLOG.z - 0.119, 0.357, 0.03, 9, 3)
    })
    // Snön framför: en våg som rullar längs vingen. Hur stor den är i mitten och ytterst styrs av hur vingarna står
    tat.med(null, fram(LED.vinge, 1, 0.03, PLOG.z + 0.05), () => {
      const a = val(7, 12, 21, 30), m = val(5, 7, 10, 12), bula = (x: number, v: number) => Math.sin(x * 4.1 + s + Math.sin(v * 1.9) * 1.2) * Math.sin(v * 2.6 + x * 2.3)
      tat.duk(a, m, (i, j, ut) => {
        const h = i / (a - 1), v = lerp(-0.45, 2.85, j / (m - 1)), r = 0.46 * Math.sqrt(Math.min(1, (1 - h) * 3.2 + 0.012)) * (1 + (j && i ? 0.13 * bula(h * 2.2, v) + 0.06 * bula(h * 5.2 + 5, v * 1.8) : 0))
        ut.set(h * (PLOG.l + 0.35), 0.02 + r * (0.85 + 0.95 * Math.sin(v - 0.25)), PLOG.z + 0.10 - 0.3 * mjuk(0.75, 1, h) + r * (0.55 + 1.1 * Math.cos(v - 0.25)))
      }, { f: 0xffffff, ra: 0.9, slag: SLAG.sno, lampa: LAMPA.rulle }, { mitt: v3(1, 0.2, PLOG.z + 0.2) })
      if (fin) for (let i = 0; i < val(0, 5, 9, 14); i++) { const h = (i * 0.618 + 0.2) % 1, r = 0.03 + 0.11 * ((i * 0.377) % 1) ** 2; tat.klot([r * 1.2, r, r * 1.1], val(0, 0, 0, 1), flytt(h * PLOG.l, r * 0.6, PLOG.z + 0.80 + 0.75 * ((i * 0.71 + (s > 0 ? 0 : 0.4)) % 1)), { f: 0xffffff, ra: 0.9, slag: SLAG.sno, lampa: LAMPA.rulle }) }
    })
  })
  // Fästet mot lastaren: en låda med två krokar som smalnar av framåt, så att vingarna får plats bakåt, och två öron ut till leden
  tat.med(null, REDSKAP, () => {
    plat(tat, [[3.05, 0.49], [3.13, 0.49], [3.23, 0.38], [3.39, 0.17], [3.39, -0.17], [3.23, -0.38], [3.13, -0.49], [3.05, -0.49]], 0.58, 0.50, BLA)
    for (const [y, z] of [[0.225, 3.72], [0.40, 3.52], [0.76, 3.52], [0.875, 3.72]]) if (fin || y < 0.3) plat(tat, [[3.34, 0.16], [z - 0.18, 0.085], [z, 0.03], [z, -0.03], [z - 0.18, -0.085], [3.34, -0.16]], y, 0.035, BLAM)
    tat.lada(0.30, 0.68, 0.06, flytt(0, 0.55, 3.36), BLAM)
    tat.spegla(() => {
      if (fin) tat.skiva([[3.02, 0.25], [3.02, 0.86], [2.94, 0.90], [2.90, 1.00], [2.96, 1.06], [3.07, 1.03], [3.16, 0.90], [3.17, 0.25]], 0.40, 0.03, BLA)
      // Cylindern pekar alltid mot örat på vingen, och stången går in i den
      const in_ = v3(CYL.x, CYL.y, CYL.z), ut = v3(ORA.x, CYL.y, ORA.z), p = (t: number) => in_.clone().lerp(ut, t), led = (a: number, b: number) => (t: number): Led => fram(LED.vinge, lerp(a, b, t), ORA.x, ORA.z)
      tat.ror([p(0), p(0.58)], 0.046, val(5, 7, 8, 12), SVART, { lock: true, led: led(0, 0.58) })
      tat.ror([p(0.5), p(1)], 0.026, val(4, 6, 8, 12), KROM, { led: led(0.5, 1) })
      if (fin) for (const d of [0, 0.05]) tat.ror([[0.08 + d, 0.82, 3.22], [0.12 + d, 1.02, 3.18], [0.24 + d, 1.02, 3.14], [0.32 + d * 0.5, 0.84, 3.16], [0.33, 0.62, 3.25]], 0.012, 5, d ? SLANG : { f: 0xd9a512, ra: 0.5 })
    })
    if (fin) driva(tat, -0.40, 0.40, 3.05, 3.20, 0.83, 0.05, 7, 3)
  })
}

/** Skopan: 2,75 bred, svart, med slitna skär. Buren lågt och tippad bakåt. */
function skopa(tat: Bygge, val: <T>(...v: [T, T, T, T]) => T) {
  const B = 1.355, inne: ZY[] = [[4.26, 0.055], [3.60, 0.075], [3.24, 0.10], [3.09, 0.22], [3.05, 0.45], [3.07, 0.72], [3.14, 0.98], [3.24, 1.16]], JARN: Yta = { f: 0x101112, ra: 0.5, slag: SLAG.maskin }, IN: Yta = { f: 0x191817, ra: 0.42, me: 0.35 }
  tat.duk(2, inne.length, (i, j, ut) => ut.set(i ? B : -B, inne[j][1], inne[j][0]), IN, { mitt: v3(0, 0.6, 9), skarpJ: [1] })
  tat.duk(2, inne.length, (i, j, ut) => ut.set(i ? B : -B, inne[j][1] - (j < 3 ? 0.035 : 0), inne[j][0] - (j < 3 ? 0 : 0.035)), JARN, { mitt: v3(0, 0.6, 3.6), skarpJ: [1] })
  // Gavlarna, skvättkanten och skäret
  tat.spegla(() => {
    tat.skiva([[4.22, 0.05], [4.12, 0.30], [3.98, 0.60], [3.80, 0.90], [3.62, 1.13], [3.50, 1.24], [3.24, 1.17], [3.08, 0.95], [3.02, 0.62], [3.03, 0.36], [3.10, 0.14], [3.22, 0.05]], B, 0.035, JARN, { sno: 0 })
    tat.skiva([[4.18, 0.06], [4.10, 0.30], [3.98, 0.24], [3.96, 0.06]], B + 0.028, 0.02, JARN)
    tat.lada(0.026, 0.05, 0.10, flytt(B + 0.03, 0.62, 3.4), JARN)
  })
  tat.duk(4, 2, (i, j, ut) => { const x = [-0.95, -0.42, 0.42, 0.95][i]; ut.set(x, j ? (Math.abs(x) < 0.5 ? 1.42 : 1.36) : 1.15, j ? 3.68 : 3.24) }, JARN, { mitt: v3(0, 0, 3.6) })
  tat.lada(B * 2 + 0.04, 0.026, 0.27, flytt(0, 0.045, 4.17, 0.04), { f: 0x55524c, ra: 0.36, me: 0.8 })
  tat.lada(B * 2, 0.09, 0.10, flytt(0, 1.16, 3.19), JARN, 0.02)
  tat.lada(1.1, 0.5, 0.05, flytt(0, 0.55, 3.0), JARN)
  if (val(0, 1, 1, 1)) for (let i = 0; i < 8; i++) tat.lada(0.045, 0.02, 0.045, flytt(lerp(-1.24, 1.24, i / 7), 0.066, 4.12), STAL)
}

export function bygg({ tat, glas }: Par, niva: 0 | 1 | 2, lag: boolean, jul: boolean) {
  const val = <T>(...v: [T, T, T, T]): T => v[niva === 0 ? 0 : lag ? 1 : niva + 1], fin = niva > 0, rs = val(4, 6, 8, 12)
  const tapp = (x0: number, x1: number, y: number, z: number, r: number, yt: Yta = GUL) => tat.ror([[x0, y, z], [x1, y, z]], r, val(5, 7, 12, 18), yt, { lock: true })
  const nog = fin && !lag, slang = (p: P3[], r = 0.016) => { if (nog) tat.ror(p, r, val(3, 4, 5, 7), SLANG) }
  const glesa = (k: ZY[]) => (fin ? k : k.filter((_, i) => i % 2 === 0))

  tat.minstaFas = val(0.05, 0.03, 0, 0)
  // --- Hjulen ---
  const detalj = { sidor: val(12, 20, 30, 44), block: val(0, 20, 26, 26), bult: val(0, 8, 16, 16), enkel: !fin || lag }
  tat.spegla(() => { for (const s of [1, -1]) lastarhjul(tat, { x: SPAR, y: NAV, z: s * AXEL, r: R, b: 0.53, led: [SPAR, NAV, s * AXEL + M, LED.tunghjul + (s > 0 ? FRAMFOR : 0)], gul: GUL }, detalj) })

  // ================= Framvagnen =================
  const tilt = jul ? 0 : TILT, vip = jul ? 0 : 0.28 // skopan bärs tippad bakåt: tiltarmen vrids framåt upptill
  tat.med(null, FRAMVAGN, () => {
    tapp(-0.8, 0.8, NAV, AXEL, 0.15, GULM)
    if (fin) tat.klot([0.26, 0.27, 0.30], 1, flytt(0, NAV, AXEL), GULM)
    // Ramen: två kraftiga plåtar, golvet mellan dem och tornen som bär armarna
    tat.lada(0.78, 0.44, 1.5, flytt(0, 0.98, 1.16), GULM, 0.05)
    tat.lada(0.80, 0.85, 0.05, flytt(0, 1.45, 0.62, -0.08), GULM)
    tat.lada(0.70, 0.08, 0.40, flytt(0, 0.50, 0.24), GUL, 0.01)
    tat.lada(0.46, 0.08, 0.40, flytt(0, 1.29, 0.24), GUL, 0.01)
    tat.spegla((s) => {
      const torn: ZY[] = [[0.85, 2.07], [0.81, 2.14], [0.75, 2.17], [0.57, 2.17], [0.56, 1.63], [0.52, 1.41], [0.41, 1.10], [0.33, 0.90], [0.33, 0.43], [0.59, 0.43], [0.62, 0.89], [0.70, 1.17], [0.79, 1.38], [0.84, 1.63], [0.86, 1.85]]
      tat.skiva(glesa(torn), 0.585, 0.045, GUL); if (fin) tat.skiva(torn, 0.36, 0.04, GUL)
      tat.skiva([[0.40, 0.43], [0.62, 0.43], [0.95, 0.62], [1.95, 0.72], [2.02, 1.02], [1.75, 1.30], [1.0, 1.30], [0.55, 1.25]], 0.42, 0.05, GULM)
      tapp(0.34, 0.65, ARM.y, ARM.z, 0.10)
      if (fin) { tapp(0.64, 0.665, ARM.y, ARM.z, 0.045, STAL); tapp(0.60, 0.63, 0.53, 0.44, 0.075); tat.skiva([[1.05, 1.49], [0.72, 1.50], [0.62, 1.42], [0.66, 1.30], [0.80, 1.19], [0.98, 1.34]], 0.66, 0.03, GUL) }
      // Lyftcylindern på utsidan av armen
      tat.ror([[0.545, 0.53, 0.44], [0.545, 1.28, 0.962]], 0.062, rs, SVART, { lock: true })
      // Skärmen: grå plast som viks ner i ytterkanten
      const S: readonly (readonly [number, number, number])[] = [[-0.06, 0.83, 0], [0.02, 0.862, 1], [0.30, 0.85, 1], [0.60, 0.835, 1], [0.90, 0.85, 1], [1.16, 0.865, 1], [1.28, 0.865, 1]], N = val(4, 6, 7, 10)
      const rad = (h: number, r: number, x: number, ner: number, ut: ReturnType<typeof v3>) => { const v = lerp(-0.07, 1.42, h), rr = tabell(S.map((q) => [q[0] + 0.02, q[1]] as const), v) + r; return ut.set(x, NAV + rr * Math.cos(v) - ner * Math.cos(v * 0.9), AXEL - rr * Math.sin(v)) }
      const prof: readonly (readonly [number, number, number])[] = [[0.645, 0.012, 0], [1.14, 0.012, 0], [1.32, -0.002, 0.055], [1.345, -0.01, 0.09], [1.335, -0.02, 0.15]]
      tat.duk(N, prof.length, (i, j, ut) => rad(i / (N - 1), prof[j][1], prof[j][0], prof[j][2], ut), PLAST, { mitt: v3(1, NAV, AXEL), skarpJ: [1], uv: (_, j) => [j < 3 ? 0.9 : 0.1, 0] })
      tat.duk(N, 3, (i, j, ut) => rad(i / (N - 1), -0.03, [0.645, 1.14, 1.33][j], [0, 0, 0.1][j], ut), MATT, { mitt: v3(1, 9, AXEL - 6) })
      tat.duk(2, prof.length, (i, j, ut) => rad(0, prof[j][1] - (i ? 0.045 : 0), prof[j][0], prof[j][2], ut), PLAST, { mitt: v3(1, 1.4, AXEL - 1) })
      if (jul) tat.duk(val(4, 6, 8, 11), val(3, 4, 5, 6), (i, j, ut) => { const n = val(4, 6, 8, 11) - 1, m = val(3, 4, 5, 6) - 1, h = i / n, t = j / m, r = Math.sqrt(Math.max(0, Math.min(1, Math.min(h, 1 - h) * 5, Math.min(t, 1 - t) * 4))); rad(lerp(0.0, 0.62, h), 0.012, lerp(0.67, 1.31, t), t > 0.75 ? (t - 0.75) * 0.2 : 0, ut); ut.y += r * (0.055 + 0.015 * Math.sin(h * 9 + s)) * Math.max(0.2, 1 - h * 0.7) - 0.004 }, SNO, { mitt: v3(1, NAV, AXEL) })
      // Strålkastaren på sin stolpe
      tat.ror([[0.62, 1.78, 0.79], [0.72, 1.86, 0.85], [0.90, 2.00, 1.0]], 0.027, val(4, 5, 6, 8), SVART)
      tat.lada(0.25, 0.145, 0.10, flytt(0.985, 2.04, 1.02), SVART, 0.035)
      tat.lada(0.215, 0.11, 0.012, flytt(0.985, 2.04, 1.074), { ...LINS, lampa: LAMPA.fram }, 0.004)
      tat.lada(0.055, 0.10, 0.03, flytt(1.135, 2.04, 1.045), { f: 0xb35a10, ra: 0.2, lampa: s > 0 ? LAMPA.vanster : LAMPA.hoger }, 0.008)
    })
    // Tiltcylinderns fäste, slangar och kardan ut mot midjan
    tapp(-0.14, 0.14, 1.91, 1.01, 0.07)
    tat.spegla(() => { tat.skiva([[0.62, 1.55], [0.62, 1.95], [0.95, 2.02], [1.09, 1.98], [1.12, 1.86], [1.0, 1.55]], 0.13, 0.04, GUL); slang([[0.16, 1.62, 1.5], [0.22, 1.74, 1.2], [0.24, 1.98, 0.85], [0.22, 2.10, 0.62], [0.18, 1.95, 0.42], [0.16, 1.55, 0.36]], 0.022) })
    tapp(-0.05, 0.05, 0.93, 0.0, 0.05, MATT)
    if (jul && fin) driva(tat, -0.30, 0.30, 1.3, 1.85, 1.20, 0.04, 6, 5)
  })
  tat.spegla(() => slang([[0.10, 1.05, 0.5], [0.18, 1.10, 0.15], [0.12, 1.02, -0.25]], 0.024))
  if (fin) tat.ror([[0, 0.86, 0.45], [0, 0.88, -0.3]], 0.045, rs, MATT)
  // --- Armarna ---
  tat.med(null, LYFTARM, () => {
    const topp: ZY[] = [[0.64, 1.97], [0.65, 2.09], [0.73, 2.145], [0.94, 2.175], [1.11, 2.165], [1.29, 2.115], [1.47, 2.01], [1.61, 1.89], [1.82, 1.68], [2.00, 1.48], [2.17, 1.26], [2.30, 1.06], [2.44, 0.88], [2.58, 0.71], [2.72, 0.55], [2.87, 0.47], [2.94, 0.36], [2.86, 0.25], [2.76, 0.26]], under: ZY[] = [[2.45, 0.41], [2.22, 0.55], [2.07, 0.68], [1.89, 0.88], [1.71, 1.07], [1.54, 1.25], [1.36, 1.41], [1.24, 1.51], [1.13, 1.63], [1.09, 1.73], [1.00, 1.82], [0.87, 1.86], [0.76, 1.87]]
    tat.spegla(() => {
      tat.skiva([...glesa(topp), ...glesa(under)], 0.48, 0.06, GUL)
      // Tjockare gods kring lederna
      if (fin) { tat.skiva([[1.02, 1.80], [1.12, 1.95], [1.32, 1.86], [1.36, 1.62], [1.24, 1.54], [1.12, 1.62]], 0.505, 0.04, GUL); tapp(0.44, 0.60, 1.62, 1.20, 0.075, SVART); tapp(0.43, 0.56, TAPP.y, TAPP.z, 0.085) }
      // Lyftcylinderns stång går hela vägen ner i cylindern, som sitter på framvagnen
      tat.ror([[0.545, 1.18, 0.892], [0.545, 1.62, 1.20]], 0.036, rs, KROM, { led: (t) => (t < 0.5 ? FRAMVAGN : LYFTARM) })
    })
    // Tvärröret mellan armarna, med fästet för tiltarmen
    tat.ror([[-0.46, 1.50, 1.74], [0.46, 1.50, 1.74]], 0.125, val(6, 10, 14, 20), GUL)
    tat.spegla(() => tat.skiva([[2.30, 1.76], [2.10, 1.84], [1.93, 1.86], [1.70, 1.74], [1.60, 1.50], [1.74, 1.38], [2.05, 1.38], [2.38, 1.50], [2.44, 1.62]], 0.17, 0.035, GUL))
    tapp(-0.215, 0.215, 1.61, 2.35, 0.075)
    if (fin) { tapp(-0.23, 0.23, 1.61, 2.35, 0.038, STAL); for (const x of [0.40, 0.43]) slang([[x, 1.95, 1.1], [x, 1.55, 1.75], [x, 1.1, 2.12], [x, 0.80, 2.42], [x - 0.05, 0.62, 2.70]], 0.013) }
    // Tiltarmen: två böjda plåtar med ögat i toppen, och stången ner till redskapsfästet
    tat.med(kring(1.61, 2.35, vip), null, () => {
      const arm: ZY[] = [[2.37, 2.31], [2.43, 2.345], [2.49, 2.32], [2.525, 2.23], [2.555, 2.05], [2.575, 1.85], [2.565, 1.66], [2.52, 1.48], [2.45, 1.33], [2.37, 1.19], [2.28, 1.07], [2.20, 0.93], [2.12, 0.92], [2.07, 1.00], [2.07, 1.20], [2.08, 1.40], [2.11, 1.52], [2.16, 1.71], [2.23, 1.91], [2.30, 2.12]]
      tat.spegla(() => tat.skiva(glesa(arm), 0.105, 0.05, GUL))
      tapp(-0.08, 0.08, 2.25, 2.43, 0.075, SVART); tapp(-0.15, 0.15, 2.25, 2.43, 0.035, STAL); tapp(-0.14, 0.14, 0.99, 2.14, 0.05)
    })
    const topp2 = v3(0, 0.80, 2.77).applyMatrix4(kring(TAPP.y, TAPP.z, -tilt)), nere = v3(0, 0.99, 2.14).applyMatrix4(kring(1.61, 2.35, vip))
    tat.ror([nere, topp2], 0.052, val(4, 6, 8, 10), GUL, { platt: 0.8, led: (t) => (t < 0.5 ? LYFTARM : REDSKAP) })
  })
  // --- Tiltcylindern: den enda stora, mitt ovanpå ---
  const TILTCYL = fram(LED.arm, 1.15, 1.91, 1.01)
  tat.med(null, TILTCYL, () => {
    const a = v3(0, 1.91, 1.01), b = v3(0, 2.25, 2.43).applyMatrix4(kring(1.61, 2.35, vip)), p = (t: number) => a.clone().lerp(b, t)
    tat.ror([p(0.02), p(0.66)], 0.088, val(8, 12, 16, 24), SVART, { lock: true })
    tat.ror([p(0.655), p(0.685)], 0.096, val(6, 12, 16, 24), PLAST, { lock: true })
    tat.ror([p(0.5), p(0.985)], 0.046, val(6, 10, 14, 20), KROM, { led: (t) => (t < 0.5 ? TILTCYL : LYFTARM) })
    if (fin) for (const x of [0.07, -0.07]) slang([[x, p(0.63).y - 0.07, p(0.63).z], [x * 1.6, p(0.55).y - 0.13, p(0.55).z], [x * 1.8, p(0.3).y - 0.12, p(0.3).z]], 0.018)
  })
  // --- Redskapsfästet ---
  tat.med(null, REDSKAP, () => tat.med(kring(TAPP.y, TAPP.z, -tilt), null, () => {
    tat.spegla(() => {
      const kind: ZY[] = [[3.04, 0.96], [2.96, 1.01], [2.86, 0.97], [2.79, 0.86], [2.755, 0.74], [2.76, 0.60], [2.74, 0.38], [2.80, 0.19], [2.88, 0.16], [3.03, 0.20], [3.01, 0.36], [2.97, 0.48], [2.97, 0.74], [3.03, 0.89]]
      tat.skiva(glesa(kind), 0.555, 0.04, GUL); if (fin) tat.skiva(kind, 0.40, 0.04, GUL)
      if (fin) { tapp(0.54, 0.60, TAPP.y, TAPP.z, 0.06); tapp(0.59, 0.61, TAPP.y, TAPP.z, 0.03, STAL); tat.ror([[0.20, 0.42, 2.93], [0.52, 0.42, 2.93]], 0.035, rs, SVART) }
    })
    tat.ror([[-0.56, 0.93, 2.93], [0.56, 0.93, 2.93]], 0.06, val(5, 8, 10, 14), GUL)
    tat.lada(0.82, 0.13, 0.10, flytt(0, 0.26, 2.93), GUL, 0.02)
    if (fin) tat.spegla(() => tat.skiva([[2.70, 0.80], [2.77, 0.88], [2.95, 0.98], [2.98, 0.82], [2.80, 0.72]], 0.085, 0.035, GUL))
    if (!jul) skopa(tat, val)
  }))
  if (jul) plog(tat, val)

  // ================= Bakvagnen =================
  tat.lada(0.56, 0.07, 0.38, flytt(0, 0.60, -0.16), GUL, 0.01); tat.lada(0.42, 0.07, 0.34, flytt(0, 1.19, -0.14), GUL, 0.01)
  tat.ror([[0, 0.40, 0], [0, 0.70, 0]], 0.075, rs, GUL, { lock: true }); tat.ror([[0, 1.10, 0], [0, 1.38, 0]], 0.065, rs, GUL, { lock: true })
  tapp(-0.8, 0.8, NAV, -AXEL, 0.15, GULM)
  if (fin) tat.klot([0.26, 0.27, 0.30], 1, flytt(0, NAV, -AXEL), GULM)
  // Ramen med motor och låda, mörkt innanför plåtarna
  tat.lada(0.88, 0.86, 0.95, flytt(0, 0.94, -0.62), MATT, 0.04)
  tat.skiva([[-0.86, 1.66], [-2.04, 1.66], [-2.30, 1.22], [-3.20, 1.22], [-3.20, 0.94], [-2.69, 0.68], [-2.50, 0.54], [-2.26, 0.54], [-2.10, 0.95], [-1.75, 1.22], [-1.30, 1.22], [-0.95, 1.0]], 0, 1.04, GULM)
  tat.spegla((s) => {
    // Sidoplåten med luckan där filter och slangar syns
    tat.skiva([[-0.13, 1.42], [-0.13, 0.46], [-0.80, 0.44], [-0.98, 0.62], [-1.02, 1.42]], 0.555, 0.035, GUL, { hal: [[[-0.42, 1.10], [-0.42, 0.68], [-0.55, 0.58], [-0.78, 0.58], [-0.82, 1.10]]] })
    if (fin) { tat.ror([[0.49, 0.72, -0.52], [0.49, 1.05, -0.52]], 0.06, rs, { f: 0x77797c, ra: 0.5 }, { lock: true }); slang([[0.52, 0.7, -0.7], [0.55, 0.85, -0.62], [0.52, 1.05, -0.72]], 0.02) }
    // Plattformen: låg vid hytten, ett steg upp över bakhjulen
    plat(tat, [[-0.02, 0.60], [-0.02, 0.94], [-0.60, 1.06], [-0.83, 1.10], [-0.83, 0.60]], 1.43, 0.045, GUL)
    plat(tat, [[-0.92, 0.50], [-0.92, 1.18], [-1.81, 1.18], [-2.04, 0.93], [-2.04, 0.50]], 1.68, 0.045, GUL)
    tat.duk(2, 2, (i, j, ut) => ut.set(j ? 1.12 : 0.60, i ? 1.70 : 1.44, i ? -0.945 : -0.835), GUL, { mitt: v3(0.8, 1.5, -2) })
    if (fin) { tat.lada(0.05, 0.10, 1.12, flytt(1.165, 1.655, -1.37), GUL); tat.lada(0.6, 0.10, 0.03, flytt(0.87, 1.635, -0.945), GUL) }
    // Skärmen över bakhjulet: svart plast ovanpå plattformens ytterkant, ett knä framtill och ner bakom hjulet
    const stig: readonly (readonly [number, number, number])[] = fin ? [[-0.825, 1.46, 1.08], [-0.915, 1.69, 1.08], [-0.99, 1.717, 1.08], [-1.80, 1.717, 1.08], [-2.02, 1.68, 0.92], [-2.17, 1.52, 0.58], [-2.29, 1.28, 0.58], [-2.345, 1.06, 0.58]] : [[-0.825, 1.46, 1.08], [-0.93, 1.717, 1.08], [-1.90, 1.717, 1.0], [-2.17, 1.52, 0.58], [-2.345, 1.06, 0.58]], ns = stig.length
    const kant: readonly ZY[] = [[0, 0], [1.29, 0], [1.33, 0.015], [1.345, 0.05], [1.338, 0.115]], over = (i: number, j: number, ut: ReturnType<typeof v3>) => {
      const [z, y, x0] = stig[i], a = stig[Math.max(0, i - 1)], b = stig[Math.min(ns - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), [x, ner] = kant[j]
      ut.set(j ? x : x0, y - (ner * (a[0] - b[0])) / l, z - (ner * (b[1] - a[1])) / l)
    }
    tat.duk(ns, kant.length, over, PLAST, { mitt: v3(1, NAV, -AXEL), skarpJ: [1], uv: (i, j) => [j < 3 && i < ns - 3 ? 0.9 : 0.1, 0] })
    // Motvikten: ett horn på varje sida om gallret, rundat i ytterkanten
    const plan: ZY[] = [[0.60, -3.20], [1.105, -3.20], [1.11, -3.36], [1.085, -3.445], [1.01, -3.488], [0.60, -3.50], [0.60, -3.20]], hy: readonly (readonly [number, number])[] = [[0.955, 0.10], [1.04, 0.03], [1.12, 0], [1.42, 0], [1.455, 0.03]], cx = 0.86, cz = -3.35
    tat.duk(plan.length, hy.length + 1, (i, j, ut) => { const [x, z] = plan[i], [y, inat] = hy[Math.min(j, hy.length - 1)]; if (j === hy.length) ut.set(cx, y, cz); else ut.set(x - Math.sign(x - cx) * inat, y, z - Math.sign(z - cz) * inat) }, GUL, { mitt: v3(cx, 1.2, cz), skarpI: [1, 5], skarpJ: [5], uv: (_, j) => [j >= 4 ? 0.9 : 0, 0] })
    tat.skiva([[-2.69, 1.20], [-3.22, 1.20], [-3.22, 1.07], [-2.69, 1.07]], 0.80, 0.50, GUL)
    tat.skiva([[-2.69, 1.07], [-3.22, 1.07], [-3.22, 0.96], [-2.69, 0.70]], 0.74, 0.38, GUL)
    if (fin) { tat.ror([[1.045, 1.135, -2.95], [1.06, 1.135, -2.95]], 0.04, rs, { f: 0xc07a10, ra: 0.25, slag: SLAG.reflex }, { lock: true }); if (nog) for (const x of [0.30, 0.50, 0.69]) tat.ror([[x, 1.105, -3.47], [x, 1.105, -3.512]], 0.032, 6, STAL, { lock: true }) }
    // Bakljusen: stor rund med blinkers i mitten, liten röd ovanför
    tat.med(flytt(0.96, 1.20, -3.50, 0, Math.PI / 2), null, () => {
      if (fin) tat.svarv([[0.082, -0.03], [0.082, 0.014], [0.070, 0.016]], val(8, 12, 16, 24), SVART)
      tat.svarv([[0.070, 0.010], [0.058, 0.020], [0, 0.022]], val(8, 12, 16, 24), { f: 0x7a0508, ra: 0.15, lampa: LAMPA.bak })
      tat.lada(0.012, 0.036, 0.10, flytt(0.022, 0, 0), { f: 0xb35a10, ra: 0.2, lampa: s > 0 ? LAMPA.vanster : LAMPA.hoger })
    })
    if (fin) tat.klot([0.034, 0.034, 0.012], val(0, 0, 1, 1), flytt(1.0, 1.37, -3.498), { f: 0x7a0508, ra: 0.15, lampa: LAMPA.stopp })
    if (jul) { driva(tat, 0.62, 1.07, -3.45, -3.21, 1.455, 0.05, val(3, 5, 6, 8), val(3, 4, 4, 6)); driva(tat, 0.62, 1.04, -3.18, -2.71, 1.20, 0.055, val(3, 5, 6, 8), val(3, 4, 5, 7)); driva(tat, 0.60, 1.31, -1.96, -0.96, 1.715, 0.055, val(3, 5, 7, 9), val(3, 5, 7, 9)) }
  })
  tat.skiva([[-3.20, 1.22], [-3.44, 1.22], [-3.49, 1.16], [-3.49, 1.00], [-3.42, 0.93], [-3.20, 0.93]], 0, 1.24, GUL)
  if (fin) for (const y of [1.03, 1.125]) tat.lada(0.24, 0.028, 0.10, flytt(0, y, -3.53), GUL)
  // --- Motorhuven: en duk längs z, sluttar bakåt i en svag båge ---
  const HZ = fin ? [-1.17, -1.50, -1.89, -2.04, -2.05, -2.30, -2.68, -2.95, -3.19] : [-1.17, -1.89, -2.04, -2.30, -3.19], ht: ZY[] = [[-3.19, 2.262], [-2.95, 2.318], [-2.68, 2.372], [-2.29, 2.438], [-1.89, 2.476], [-1.49, 2.492], [-1.17, 2.488]], hv: ZY[] = [[-3.19, 2.08], [-2.84, 2.16], [-2.50, 2.23], [-2.0, 2.29], [-1.17, 2.33]], hu: ZY[] = [[-3.19, 1.20], [-2.30, 1.20], [-2.05, 1.60], [-2.04, 1.70], [-1.17, 1.70]]
  tat.spegla(() => {
    tat.duk(HZ.length, 8, (i, j, ut) => {
      const z = HZ[i], t = tabell(ht, z), v = tabell(hv, z), u = tabell(hu, z)
      ut.set([0.573, 0.573, 0.573, 0.566, 0.535, 0.475, 0.26, 0][j], [u, lerp(u, v, 0.55), v - 0.03, v + 0.02, lerp(v, t, 0.62), t - 0.022, t - 0.004, t][j], z)
    }, GUL, { mitt: v3(0, 1.8, -2.2), uv: () => [0.28, 0] })
    // Den öppna gluggen med nät, svart ram runt om
    const glugg: ZY[] = [[-2.31, 2.10], [-2.62, 2.08], [-2.88, 2.00], [-2.92, 1.49], [-2.47, 1.49], [-2.35, 1.68]]
    tat.skiva(glugg, 0.574, 0.012, SVART)
    tat.skiva(glugg.map(([z, y]): ZY => [lerp(-2.62, z, 0.90), lerp(1.80, y, 0.90)]), 0.580, 0.010, GALLER)
    if (nog) {
      // Skarvar, handtag och gångjärn
      const linje = (p: P3[]) => tat.ror(p, 0.005, 3, MATT)
      linje(HZ.map((z): P3 => [0.574, tabell(hv, z), z])); linje([[0.575, 2.29, -2.0], [0.575, 1.70, -2.03], [0.575, 1.60, -2.05], [0.575, 1.24, -2.29]])
      tat.lada(0.02, 0.07, 0.15, flytt(0.578, 1.38, -2.64), SVART, 0.008); tat.lada(0.024, 0.18, 0.03, flytt(0.578, 2.18, -1.23), SVART, 0.008)
    }
  })
  // Det svarta bandet högst upp på huven närmast hytten, snett avskuret bak, med beteckningen i vitt
  tat.spegla(() => tat.skiva([[-1.21, 2.27], [-1.93, 2.27], [-1.83, 2.02], [-1.21, 2.02]], 0.574, 0.012, { ...SVART, ra: 0.36 }, { sno: 0 }))
  if (fin) for (const s of [1, -1]) skriv(tat, '938M', 0.13, (u, v, ut) => ut.set(s * 0.582, 2.08 + v, s > 0 ? -1.38 - u : -1.80 + u), v3(0, 2.1, -1.6), { f: 0xe8e8e4, ra: 0.45 }, 0.1)
  // Gallret längst bak: en svart ram med avfasade hörn, nätet en bit in
  {
    const yttre: ZY[] = [[0, 2.255], [0.44, 2.255], [0.573, 2.12], [0.573, 1.25], [0, 1.25]], inre: ZY[] = [[0, 2.04], [0.42, 2.04], [0.455, 2.0], [0.455, 1.34], [0, 1.34]], bak = (y: number) => -3.32 - (2.23 - y) * 0.10
    tat.spegla(() => {
      tat.duk(5, 5, (i, j, ut) => { const k = i < 3 ? yttre[j] : inre[j], in_ = [0, 0, 0.02, 0, 0.015][i]; ut.set(Math.max(0, k[0] - (j && j < 4 ? in_ : 0)), k[1] - (j < 2 ? in_ : 0), i === 0 ? -3.17 : bak(k[1]) + [0, 0.02, 0, 0, 0.035][i]) }, SVART, { mitt: v3(0, 1.75, -3.0), skarpI: [1, 3], uv: (i) => [i < 2 ? 0.6 : 0, 0] })
      tat.duk(2, 2, (i, j, ut) => { const y = j ? 2.03 : 1.35; ut.set(i * 0.445, y, bak(y) + 0.03) }, GALLER, { mitt: v3(0, 1.7, 0), uv: (i, j) => [i * 0.445, j * 0.68] })
      tat.med(flytt(0.39, 2.155, bak(2.155) - 0.002, 0, Math.PI / 2), null, () => { if (fin) tat.svarv([[0.05, -0.02], [0.05, 0.012], [0.042, 0.014]], val(6, 10, 14, 20), SVART); tat.svarv([[0.042, 0.010], [0, 0.014]], val(6, 10, 14, 20), { ...LINS, lampa: LAMPA.arbete }) })
    })
    if (fin) { for (const y of [1.56, 1.80]) tat.lada(0.88, 0.02, 0.012, flytt(0, y, bak(y) + 0.02), SVART); tat.lada(0.20, 0.15, 0.06, flytt(0, 1.46, bak(1.46) + 0.01), SVART, 0.02); tat.lada(0.24, 0.12, 0.05, flytt(0.33, 1.40, bak(1.40) + 0.005), PLAST, 0.02) }
  }
  // --- Avgasrör, luftfiltrets hatt, lock ---
  tat.ror([[0, 2.45, -1.89], [0, 2.62, -1.89], [0, 2.64, -1.89], [0, 2.95, -1.895], [0, 3.05, -1.92], [0, 3.20, -2.02]], (t) => (t < 0.3 ? 0.088 : 0.072), val(8, 12, 16, 24), { f: 0x17181a, ra: 0.5, slag: SLAG.maskin })
  tat.med(flytt(0, 2.40, -2.34, 0, 0, Math.PI / 2), null, () => tat.svarv([[0.05, 0], [0.05, 0.13], [0.115, 0.14], [0.135, 0.17], [0.135, 0.24], [0.12, 0.295], [0.07, 0.31], [0, 0.312]], val(8, 12, 18, 26), (i) => (i < 1 ? GUL : SVART), 0.5))
  if (fin) { tat.ror([[0, 2.47, -1.33], [0, 2.525, -1.33]], 0.06, rs, STAL, { lock: true }); tat.ror([[0.2, 2.47, -1.32], [0.2, 2.53, -1.32]], 0.045, rs, { f: 0xc8480f, ra: 0.5 }, { lock: true }); tat.lada(0.19, 0.012, 0.28, flytt(0.30, 2.440, -2.35, 0.06), GUL, 0.004) }

  // ================= Hytten =================
  const NEDRE: Yta = { f: 0, slag: SLAG.glas, ra: 0.13 }, TAK = 3.25, X = 0.735, bada = (gor: (s: number) => void) => { tat.spegla((s) => { glas.sx = s; gor(s) }); glas.sx = 1 }
  tat.skiva([[0.03, 1.72], [0.03, 1.45], [-1.07, 1.45], [-1.20, 1.60], [-1.20, 1.72]], 0, 1.10, SVART)
  tat.lada(1.40, 0.05, 1.20, flytt(0, GOLV - 0.03, -0.60), MATT)
  bada((s) => {
    // Sidan i ett stycke med hål för dörrens båda rutor och den bakre
    const ovre: ZY[] = [[-0.09, 3.14], [-0.12, 3.17], [-0.60, 3.17], [-0.63, 3.14], [-0.64, 2.36], [-0.09, 2.31]], nedre: ZY[] = [[-0.09, 2.22], [-0.70, 2.27], [-0.70, 2.10], [-0.62, 1.80], [-0.58, 1.77], [-0.09, 1.77]], bakre: ZY[] = [[-0.83, 3.15], [-1.04, 3.15], [-1.09, 2.42], [-1.06, 2.37], [-0.80, 2.37], [-0.79, 2.45], [-0.82, 2.95]]
    tat.skiva([[0.02, TAK], [0.02, 1.62], [-0.05, 1.45], [-1.05, 1.45], [-1.20, 1.62], [-1.20, 2.28], [-1.235, 2.50], [-1.16, TAK]], X, 0.06, SVART, { hal: [ovre, nedre, bakre], sno: 0 })
    const ruta = (k: ZY[], frost: number) => glas.skiva(k, X, 0.004, { f: frost ? 0xffffff : 0, slag: SLAG.glas, ra: 0.13 })
    ruta(ovre, 0); ruta(nedre, 0); ruta(bakre, 0)
    if (fin) {
      // Dörrens tätning, handtag och de båda räckena
      const L: ZY[] = [[-0.03, 3.19], [-0.05, 3.215], [-0.66, 3.215], [-0.695, 3.18], [-0.73, 2.20], [-0.64, 1.73], [-0.05, 1.71], [-0.03, 1.74]]
      tat.ror([...L, L[0]].map(([z, y]): P3 => [X + 0.03, y, z]), 0.014, val(3, 3, 4, 6), { f: 0x222427, ra: 0.4 }, { ring: true })
      tat.ror([[X + 0.03, 2.98, -0.62], [X + 0.085, 2.96, -0.62], [X + 0.085, 2.05, -0.655], [X + 0.03, 2.03, -0.655]], 0.014, val(3, 5, 6, 8), SVART)
      if (s > 0) tat.ror([[X + 0.03, 2.66, 0.05], [0.88, 2.65, 0.05], [0.93, 2.45, 0.04], [1.0, 1.95, 0.02], [1.02, 1.45, 0.0]], 0.016, val(3, 5, 6, 8), SVART)
      if (s > 0) tat.ror([[X, 3.26, 0.05], [X + 0.11, 3.31, -0.05], [X + 0.11, 3.31, -1.24], [X, 3.28, -1.30]], 0.014, val(3, 5, 6, 8), SVART)
    }
    // Speglar på långa armar
    tat.ror([[X, 3.19, 0.04], [1.12, 3.20, 0.11], [1.16, 3.17, 0.12], [1.16, 2.96, 0.12]], 0.014, val(3, 5, 6, 8), SVART)
    if (fin) tat.ror([[X, 2.71, 0.04], [0.90, 2.72, 0.08], [1.0, 2.92, 0.11], [1.10, 2.94, 0.12]], 0.012, val(3, 4, 6, 8), SVART)
    tat.lada(0.205, 0.36, 0.075, flytt(1.12, 2.97, 0.10, 0, -0.12), SVART, 0.03)
    tat.lada(0.175, 0.31, 0.004, flytt(1.117, 2.98, 0.061, 0, -0.12), { f: 0xaab4c0, ra: 0.05, me: 1 })
    // Arbetslampor i överkanten: fyra fram och två bak
    for (const [x, z, ut] of [[0.58, 0.175, 1], [0.443, 0.185, 1], [0.53, -1.255, -1]] as const) if (fin || x > 0.5) tat.med(flytt(x, 3.215, z, 0, (-ut * Math.PI) / 2), null, () => { tat.svarv(nog ? [[0, -0.05], [0.035, -0.05], [0.048, 0], [0.048, 0.014], [0.042, 0.016]] : [[0, -0.05], [0.048, 0], [0.042, 0.016]], val(4, 7, 12, 18), SVART); tat.svarv([[0.042, 0.012], [0, 0.018]], val(5, 7, 12, 18), { ...LINS, lampa: LAMPA.arbete }) })
  })
  // Den svarta nosen under framrutan, smalare framåt och in under golvet. I sidan sitter en liten ruta där man ser ner till marken vid hjulet
  const nos: ZY[] = [[0.22, 2.32], [0.335, 2.235], [0.455, 2.12], [0.488, 2.05], [0.52, 1.80], [0.515, 1.72], [0.49, 1.66], [0.36, 1.60], [0.03, 1.45]], nx = val(4, 6, 8, 12)
  bada(() => {
    const nosen = (i: number, j: number, ut: ReturnType<typeof v3>) => { const t = i / (nx - 1), f = 1 - mjuk(0.38, 1, t) ** 1.25; ut.set(t * (X + 0.02), nos[j][1] - (j < 2 ? 0.02 * t : 0), nos[j][0] * f) }, ruta = (i: number, j: number) => j === 3 && i / (nx - 1) > 0.5 && (i + 1) / (nx - 1) < 0.95
    tat.duk(nx, nos.length, nosen, (i, j) => (ruta(i, j) ? null : SVART), { mitt: v3(0, 1.9, -0.6), uv: (_, j) => [j < 3 ? 0.75 : 0.2, 0] })
    glas.duk(nx, nos.length, nosen, (i, j) => (ruta(i, j) ? NEDRE : null), { mitt: v3(0, 1.9, -0.6), uv: () => [0.5, 0.5] })
    // Framrutan är välvd och går ner till nosen
    const gx = val(4, 5, 7, 10), gy = val(2, 3, 4, 5), pil: ZY[] = [[2.30, 0.225], [2.80, 0.15], [3.24, 0.095]]
    glas.duk(gx, gy, (i, j, ut) => { const t = i / (gx - 1), y = lerp(2.30, 3.22, j / (gy - 1)); ut.set(t * (X - 0.01), y, tabell(pil, y) * (1 - t ** 3.2) + 0.012) }, { f: 0x707070, slag: SLAG.glas, ra: 0.10 }, { mitt: v3(0, 2.7, -0.6), uv: (i, j) => [0.5 + (i / (gx - 1)) * 0.5, j / (gy - 1)] })
    // Bakrutan ovanför huven
    glas.duk(2, 2, (i, j, ut) => ut.set(i * 0.66, j ? 3.17 : 2.52, j ? -1.165 : -1.22), { f: 0x707070, slag: SLAG.glas, ra: 0.12 }, { mitt: v3(0, 2.7, -0.6), uv: (i, j) => [0.5 + i * 0.5, j] })
    // Balken i framrutans över- och underkant och de svarta ytorna bakom huven
    tat.duk(nx, 2, (i, j, ut) => { const t = i / (nx - 1); ut.set(t * X, j ? 3.27 : 3.175, 0.10 * (1 - t ** 3.2) + 0.022) }, SVART, { mitt: v3(0, 2.7, -1) })
    tat.lada(0.08, 0.80, 0.05, flytt(0.695, 2.86, -1.19, 0.07), SVART)
  })
  tat.lada(1.46, 0.90, 0.05, flytt(0, 2.05, -1.18), SVART)
  tat.lada(1.40, 0.07, 0.05, flytt(0, 3.21, -1.16), SVART)
  // Taket: en tunn gul skiva med uppvikt fram- och bakkant, svart under
  const TZ = [0.205, 0.17, 0.0, -0.55, -1.15, -1.30, -1.335], TB = [0.70, 0.775, 0.785, 0.78, 0.785, 0.775, 0.70], TH = [3.30, 3.335, 3.338, 3.345, 3.338, 3.325, 3.295]
  tat.spegla(() => {
    tat.duk(TZ.length, 5, (i, j, ut) => ut.set(TB[i] * [1, 1, 0.965, 0.5, 0][j], j === 0 ? 3.262 : TH[i] - [0, 0.022, 0, -0.004, -0.006][j], TZ[i]), GUL, { mitt: v3(0, 3.0, -0.56), uv: () => [0.95, 0] })
    tat.duk(2, 2, (i, j, ut) => ut.set(j * 0.70, i ? 3.262 : TH[0], TZ[0]), GUL, { mitt: v3(0, 3.28, -1) })
    tat.duk(2, 2, (i, j, ut) => ut.set(j * 0.70, i ? 3.262 : TH[6], TZ[6]), GUL, { mitt: v3(0, 3.28, 0) })
  })
  tat.lada(1.50, 0.03, 1.46, flytt(0, 3.25, -0.565), SVART)
  if (jul) driva(tat, -0.71, 0.71, -1.27, 0.10, 3.34, 0.085, val(5, 8, 11, 15), val(4, 7, 10, 14))
  if (fin) { tat.ror([[-0.55, 3.33, -0.05], [-0.55, 3.62, -0.05]], 0.005, 3, SLANG); tat.ror([[0.34, 3.30, 0.10], [0.36, 3.26, 0.20], [0.20, 2.72, 0.20], [0.06, 2.40, 0.235]], 0.009, 4, SLANG) }
  // Lådan på högra sidan bakom hytten, och stegen på den vänstra
  tat.lada(0.34, 0.60, 0.76, flytt(-0.935, 2.00, -0.81), SVART, 0.07)
  tat.lada(0.30, 0.10, 0.62, flytt(-0.92, 1.72, -0.81), PLAST)
  for (const z of [-0.20, -0.575]) { tat.lada(0.20, 0.62, 0.022, flytt(1.05, 1.13, z), GUL, 0.006); tat.lada(0.11, 0.46, 0.022, flytt(1.10, 0.64, z), SVART) }
  for (const [y, x] of [[1.12, 1.07], [0.78, 1.10], [0.43, 1.12]]) tat.lada(0.17, 0.03, 0.37, flytt(x, y, -0.39), SVART)
  if (fin) tat.ror([[1.02, 1.08, -0.60], [1.06, 1.28, -0.605], [1.06, 1.36, -0.64], [1.02, 1.32, -0.68], [1.0, 1.08, -0.67]], 0.016, val(3, 5, 6, 8), GUL)
  // Stol, ratt, spakar och skärm
  const TYG: Yta = { f: 0x1c1d20, ra: 0.9 }
  tat.lada(0.52, 0.13, 0.50, flytt(0, GOLV + 0.385, SATE - 0.02), TYG, 0.04)
  tat.lada(0.48, 0.66, 0.11, flytt(0, GOLV + 0.74, SATE - 0.29, -0.13), TYG, 0.04)
  tat.lada(0.28, 0.17, 0.09, flytt(0, GOLV + 1.19, SATE - 0.36, -0.08), TYG, 0.03)
  tat.lada(0.36, 0.34, 0.36, flytt(0, GOLV + 0.17, SATE - 0.03), MATT)
  const rx = SATE + 0.40, ry = GOLV + 0.83, rn = val(6, 10, 14, 20)
  tat.ror(Array.from({ length: rn + 1 }, (_, i): P3 => { const v = (i / rn) * Math.PI * 2; return [0.185 * Math.sin(v), ry + 0.185 * Math.cos(v) * Math.cos(0.55), rx + 0.185 * Math.cos(v) * Math.sin(0.55)] }), 0.015, val(3, 4, 5, 7), MATT, { ring: true })
  tat.ror([[0, ry - 0.01, rx + 0.005], [0, ry - 0.35, rx + 0.18], [0, GOLV, rx + 0.24]], 0.04, val(4, 5, 6, 8), MATT)
  if (fin) { tat.lada(0.16, 0.42, 0.44, flytt(-0.40, GOLV + 0.42, SATE + 0.02), MATT, 0.03); tat.ror([[-0.40, GOLV + 0.6, SATE + 0.16], [-0.40, GOLV + 0.76, SATE + 0.19]], 0.02, 5, MATT); tat.lada(0.20, 0.14, 0.03, flytt(-0.52, 2.90, -0.06, 0, 0.5), MATT, 0.01); tat.lada(0.20, 0.13, 0.004, flytt(-0.512, 2.90, -0.076, 0, 0.5), { f: 0x29405a, ra: 0.2 }) }
  // Varningsljuset på taket, bak till vänster
  const VX = 0.52, VZ = -1.12, VY = 3.35
  tat.med(flytt(VX, VY, VZ, 0, 0, Math.PI / 2), null, () => {
    tat.svarv([[0.085, 0], [0.085, 0.05], [0.07, 0.10], [0, 0.10]], val(8, 10, 14, 20), SVART, 0.4)
    tat.svarv([[0.066, 0.10], [0.072, 0.125], [0.069, 0.215], [0.05, 0.255], [0, 0.268]], val(8, 10, 14, 20), { f: 0xff7a08, ra: 0.12, lampa: LAMPA.varning })
  })

  // ================= Det genomskinliga =================
  const Rv = 10.5, ring = [0, 0.18, 0.42, 0.7, 1], sekt = val(12, 14, 16, 20)
  let fore: number[] = []
  for (const r of ring) {
    const rad = Array.from({ length: sekt + 1 }, (_, i) => { const v = (i / sekt) * Math.PI * 2, x = Math.sin(v) * r, z = Math.cos(v) * r; return glas.horn(v3(x * Rv, 0.004, z * Rv + VZ), v3(0, 1, 0), x, z, { f: 0, slag: SLAG.varnpol }) })
    fore.forEach((a, i) => { if (i) { glas.tri(fore[i - 1], rad[i - 1], rad[i]); glas.tri(fore[i - 1], rad[i], a) } })
    fore = rad
  }
  rok(glas, v3(0, 3.24, -2.06), v3(0, 1.0, -0.35), val(4, 7, 9, 12), { f: 0x77797e, tat: 0.20, stor: 0.62, liv: 1.9 })
  glas.spegla(() => {
    gloria(glas, v3(0.985, 2.04, 1.10), v3(0, 0, 1), 0xffe9c8, 0.30, 0.6, LAMPA.fram)
    gloria(glas, v3(0.51, 3.215, 0.22), v3(0, -0.12, 1), 0xfff0d8, 0.30, 0.5)
    gloria(glas, v3(0.53, 3.215, -1.30), v3(0, -0.12, -1), 0xfff0d8, 0.26, 0.4)
  })
  gloria(glas, v3(VX, VY + 0.2, VZ), v3(), 0xff7008, 0.5, 1, LAMPA.varning)
  if (!jul) return
  // Snöstänk: puder längs skären och en fontän vid spetsen av den vinge som pekar bakåt. Shadern vrider källan med vingen och vänder kastet
  const antal = val(6, 24, 44, 70), S: Yta = { f: 0, slag: SLAG.stank, lampa: LAMPA.fram }
  glas.spegla((s) => {
    for (let i = 0; i < antal; i++) {
      const a = (i * 0.618 + (s > 0 ? 0 : 0.31)) % 1, klump = i % 5 === 0, h = i % 3 ? 1 - a * a * 0.5 : a, ut = mjuk(0.5, 1, h), sl = (i * 0.377) % 1
      glas.flinga(v3(0.08 + h * PLOG.l, 0.15 + (0.3 + 0.65 * h) * sl, PLOG.z + 0.60), v3(s * (0.7 + ut * (2.4 + sl * 1.9)), 0.5 + ut * 1.9 + sl * 0.9, 0.8 + ut * 1.1 - sl * 0.4), [a, 0.6 + ut * 0.4 + sl * 0.25, klump ? 0.022 : 0.16, klump ? 0.045 : 0.50 + ut * 0.45], { ...S, f: klump ? 0xffffff : 0x000000, ra: klump ? 0.95 : 0.5 })
    }
  })
}

/** Föraren sätts i `sate` med hållningen 'kora'. blad 0 = redskapet lyft, 1 = nere i snön. vingar = plogens vinklar. */
export function skapaLastare(ctx: Sammanhang): Fordon {
  const sate = new Object3D(), lag = ctx.kvalitet === 'lag'
  sate.position.set(0, GOLV, SATE + M)
  sate.userData.ratt = 0
  let blad = -1, lyft = 0, vh = 0, vv = 0, skott = 0, rokig = 0.2, skak = 0, forra = 0, nu = 0
  const f = maskin(ctx, {
    matt: { langd: 8.11, bredd: 2.68, hjulbas: AXEL * 2, hojd: 3.67, fram: AXEL + M, midja: AXEL, redskap: { bredd: 3.51, bak: 1.6 } },
    bak: M - 3.5, framme: 4.05, spar: SPAR, stral: 0.98, nar: 19, mjukhet: [0.0085, 0.0065], fjader: [30, 2.7, 34, 3.2], vid: 2, sate, radie: 21, grans: [lag ? 17 : ctx.kvalitet === 'mellan' ? 30 : 48, 190],
    utforande: () => (uSno.value > 0.5 ? 1 : 0), forst: ctx.lage === 'jul' ? 1 : 0,
    bygg(par, niva, jul) { par.tat.bas.makeTranslation(0, 0, M); par.glas.bas.makeTranslation(0, 0, M); bygg(par, niva, lag, jul === 1) },
    varje(l, dt, k) {
      const mal = 1 - (k.blad ?? 0), [v, h] = k.vingar ?? VILA
      if (blad < 0) { blad = mal; vv = v; vh = h }
      blad += Math.max(-dt / 1.5, Math.min(dt / 1.5, mal - blad)); vv += Math.max(-dt * 0.6, Math.min(dt * 0.6, v - vv)); vh += Math.max(-dt * 0.6, Math.min(dt * 0.6, h - vh))
      lyft = blad * blad * (3 - 2 * blad)
      // Nere i flytläge: plogen vilar på marken framför hjulen, och följer inte med när kroppen nickar och kränger
      const { kropp: q } = l, [upp, lut] = k.under ?? VILA, nere = 1 - lyft
      l.ror.z = lyft + (nere * (upp + q.x * (PLOG.z + M) - q.z)) / (LYFT * (TAPP.z - ARM.z)); l.ror.w = nere * (lut - q.y)
      l.tipp.x = uSno.value > 0.5 ? 0 : nere * TILT
      l.midja.x = vv; l.midja.y = vh
      // Snön kommer när plogen är nere och maskinen rullar framåt, och sjunker ihop när den stannar. En skopa full med snö ligger kvar framför
      const samlar = Math.max(0, Math.min(1, (vv + vh) * 1.2)), vill = lyft < 0.25 ? Math.min(1, Math.max(samlar * 0.55, (k.fart - 0.4) / 1.5)) * uSno.value : 0
      skott += (Math.max(0, vill) - skott) * (1 - Math.exp(-(vill > skott ? 1.6 : 1.1) * dt))
      l.extra.x = skott
      // Vallens storlek: växer dit snön rinner. a och b = 1 framåt, -1 bakåt
      const a = Math.max(-1, Math.min(1, vv * 2)), b = Math.max(-1, Math.min(1, vh * 2)), spets = (egen: number, andra: number) => 0.68 - 0.3 * egen + 0.18 * andra
      l.vall.x = 0.62 + 0.18 * (a + b); l.vall.y = spets(a, b); l.vall.z = spets(b, a)
      l.extra.z = (l.extra.z + dt * 9.4) % (Math.PI * 2)
      l.extra.w += ((k.ljus > 0.05 || Math.abs(k.fart) > 0.1 ? 1 : 0) - l.extra.w) * (1 - Math.exp(-7 * dt))
      // Motorn: ryker mest när den tar i, och skakar lite i hela maskinen
      const gas = Math.max(0, Math.min(1, ((k.fart - forra) / Math.max(dt, 1e-3)) * (k.fart < 0 ? -1 : 1) * 0.9)); forra = k.fart; nu += dt
      rokig += (Math.min(1, 0.22 + gas + skott * 0.35) - rokig) * (1 - Math.exp(-(gas > rokig ? 4 : 0.9) * dt))
      l.extra.y *= rokig
      skak = (skak + dt * 61) % (Math.PI * 2)
      l.kropp.z += (l.syns.x > 0.5 ? 0.0011 : 0) * Math.sin(skak)
      if (skott > 0.05) { l.kropp.x += 0.0028 * skott * Math.sin(nu * 7.3) * Math.sin(nu * 3.1); l.kropp.y += 0.003 * skott * Math.sin(nu * 5.7) }
      sate.userData.ratt = Math.max(-0.7, Math.min(0.7, l.ror.y * 1.2))
      sate.rotation.set(l.kropp.x, 0, l.kropp.y)
      sate.position.y = GOLV + l.kropp.z - l.kropp.x * (SATE + M)
    }
  })
  const { lagen: l } = f
  l.mark.w = LYFT
  l.midja.set(0, 0, M, PLOG.z + M); l.arm.set(ARM.z + M, ARM.y, TAPP.z + M, TAPP.y); l.vall.set(0.5, 0.6, 0.6, PLOG.l); l.tipp.set(0, CYL.x, CYL.z + M, 0)
  return f
}
const VILA: readonly [number, number] = [0, 0]
