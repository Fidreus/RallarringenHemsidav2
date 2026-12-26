/**
 * Fåglarnas mått, art för art: kroppens form, vingar, stjärt, ben och hur de håller sig. Ren räkning utan three, så att både kroppen (kropp.ts), hållningen (pose.ts) och livet (sim.ts) läser samma tal.
 * Kroppen är beskriven vågrät som i flykten: +z framåt, y uppåt, origo i tyngdpunkten. Vänster är +x. Allt i meter och radianer.
 */
export type Art = 'koltrast' | 'koltrasthona' | 'skata' | 'talgoxe' | 'gråsparv' | 'gråsparvhona' | 'kaja' | 'tornseglare' | 'domherre' | 'domherrehona'
export type P3 = readonly [number, number, number]

export interface Matt {
  /** Näbb till stjärt. */
  langd: number
  /** Tvärsnitt från stjärtroten till näbbroten: [z, mittens y, halva bredden, uppåt, nedåt]. */
  ringar: readonly (readonly [number, number, number, number, number])[]
  /** Halsen: där huvudet börjar vridas och där det är helt med, och leden. */
  hals: readonly [fran: number, till: number]; led: P3
  nabb: { l: number; h: number; b: number; /** Hur mycket spetsen böjer nedåt. */ krok: number }
  /** Ögat: z, y och radie. */
  oga: readonly [number, number, number]
  vinge: {
    axel: P3; /** Axel till handled, och handled till handens slut. */ arm: number; hand: number
    /** Längsta handpennan, armpennornas längd, och en pennas bredd. */
    penna: number; armpenna: number; bredd: number
    antal: readonly [hand: number, arm: number]
    /** Yttersta pennans riktning utåt från rakt bakåt, och hur mycket kortare den är än den längsta. Seglaren: spetsig, de yttersta längst. */
    ut: number; /** Den innersta handpennans. */ inre?: number; kort: number; langst: number
    /** Hopfälld: framkantens z, armpennornas och handpennornas spets i z, och kanterna runt kroppen från ryggen (radianer). */
    fram: number; spets: readonly [arm: number, hand: number]; runt: readonly [over: number, under: number]
  }
  stjart: { l: number; b: number; /** Yttersta pennan mot den mittersta: 1 = rak, mindre = trappad som skatans, mer = kluven. */ form: number; /** Hur vitt den slås ut, radianer åt var sida. */ ut: number; rot: P3 }
  ben: { hoft: P3; lar: number; tars: number; ta: number; tjock: number }
  /** Kroppens mitt över marken när den står, och kroppens lutning uppåt: lugn och vaksam. */
  hojd: number; lut: readonly [lugn: number, vaksam: number]
  /** Vingslag i sekunden, utslaget i radianer upp och ner, och hur mycket vingen fälls ihop på väg upp. */
  slag: { hz: number; upp: number; ner: number; vik: number }
}

const TRAST: Matt = {
  langd: 0.25,
  ringar: [[-0.06, 0.004, 0.006, 0.005, 0.005], [-0.052, 0.002, 0.012, 0.01, 0.011], [-0.036, 0, 0.0215, 0.017, 0.02], [-0.014, 0, 0.0285, 0.0235, 0.027], [0.01, 0.001, 0.0305, 0.0262, 0.0295], [0.031, 0.004, 0.0285, 0.025, 0.028], [0.047, 0.0095, 0.0225, 0.0208, 0.0225], [0.06, 0.0145, 0.0182, 0.0188, 0.0176], [0.073, 0.0175, 0.0172, 0.0186, 0.016], [0.0855, 0.0172, 0.0148, 0.0164, 0.0135], [0.0955, 0.0147, 0.0095, 0.0102, 0.0092], [0.1005, 0.0129, 0.0054, 0.0056, 0.0058]],
  hals: [0.02, 0.07], led: [0, 0.009, 0.045], nabb: { l: 0.0225, h: 0.0046, b: 0.0042, krok: 0.0022 }, oga: [0.085, 0.0205, 0.0036],
  vinge: { axel: [0.0215, 0.012, 0.03], arm: 0.056, hand: 0.026, penna: 0.097, armpenna: 0.066, bredd: 0.0165, antal: [9, 7], ut: 1.42, kort: 0.74, langst: 0.66, fram: 0.047, spets: [-0.062, -0.086], runt: [0.5, 1.7] },
  stjart: { l: 0.105, b: 0.016, form: 0.95, ut: 0.5, rot: [0, 0.004, -0.05] },
  ben: { hoft: [0.0115, -0.012, 0.002], lar: 0.031, tars: 0.034, ta: 0.0205, tjock: 0.0015 },
  hojd: 0.06, lut: [0.36, 0.72], slag: { hz: 6.4, upp: 0.95, ner: 0.75, vik: 0.42 }
}
const MES: Matt = {
  langd: 0.14,
  ringar: [[-0.036, 0.003, 0.004, 0.0032, 0.0034], [-0.031, 0.0015, 0.0082, 0.007, 0.0076], [-0.02, 0, 0.0152, 0.0125, 0.0145], [-0.005, 0, 0.0208, 0.0172, 0.0202], [0.009, 0.001, 0.0212, 0.018, 0.0205], [0.0205, 0.0038, 0.0184, 0.0165, 0.0178], [0.0295, 0.0072, 0.0152, 0.0146, 0.0148], [0.0385, 0.0094, 0.0143, 0.0148, 0.0138], [0.0475, 0.0092, 0.0125, 0.013, 0.012], [0.0545, 0.0076, 0.0084, 0.0086, 0.0082], [0.0585, 0.0066, 0.0042, 0.0042, 0.0042]],
  hals: [0.006, 0.042], led: [0, 0.006, 0.026], nabb: { l: 0.0112, h: 0.0032, b: 0.0029, krok: 0.0008 }, oga: [0.0478, 0.0118, 0.0025],
  vinge: { axel: [0.0145, 0.0085, 0.019], arm: 0.031, hand: 0.014, penna: 0.061, armpenna: 0.047, bredd: 0.0108, antal: [9, 6], ut: 1.4, kort: 0.66, langst: 0.55, fram: 0.0285, spets: [-0.036, -0.047], runt: [0.52, 1.72] },
  stjart: { l: 0.057, b: 0.0085, form: 0.96, ut: 0.48, rot: [0, 0.003, -0.03] },
  ben: { hoft: [0.0078, -0.008, 0.001], lar: 0.02, tars: 0.0205, ta: 0.0125, tjock: 0.00095 },
  hojd: 0.0365, lut: [0.42, 0.75], slag: { hz: 14, upp: 1.1, ner: 0.85, vik: 0.55 }
}
const SPARV: Matt = {
  ...MES, langd: 0.15,
  ringar: [[-0.039, 0.003, 0.0045, 0.0036, 0.0038], [-0.033, 0.0015, 0.0095, 0.008, 0.0088], [-0.021, 0, 0.0172, 0.0142, 0.0165], [-0.005, 0, 0.0228, 0.019, 0.0222], [0.01, 0.001, 0.0232, 0.0198, 0.0226], [0.022, 0.0038, 0.0205, 0.0182, 0.0198], [0.0315, 0.0072, 0.017, 0.0158, 0.0162], [0.041, 0.0095, 0.0157, 0.0152, 0.0148], [0.0508, 0.0092, 0.0138, 0.0128, 0.013], [0.0585, 0.0072, 0.0096, 0.0084, 0.0094], [0.063, 0.006, 0.0058, 0.0056, 0.0062]],
  hals: [0.006, 0.045], led: [0, 0.006, 0.0275], nabb: { l: 0.0128, h: 0.0056, b: 0.0048, krok: 0.0012 }, oga: [0.0512, 0.0116, 0.0024],
  vinge: { ...MES.vinge, axel: [0.016, 0.0095, 0.0205], arm: 0.032, penna: 0.062, armpenna: 0.049, bredd: 0.0112, fram: 0.031, spets: [-0.036, -0.0495], runt: [0.5, 1.75] },
  stjart: { l: 0.055, b: 0.0095, form: 0.97, ut: 0.46, rot: [0, 0.003, -0.032] },
  ben: { hoft: [0.0084, -0.0088, 0.001], lar: 0.0205, tars: 0.0195, ta: 0.0128, tjock: 0.00108 }, hojd: 0.0375, lut: [0.38, 0.7], slag: { hz: 13, upp: 1.05, ner: 0.85, vik: 0.5 }
}
const DOM: Matt = {
  ...MES, langd: 0.16,
  ringar: [[-0.041, 0.003, 0.0048, 0.0038, 0.004], [-0.035, 0.0015, 0.0105, 0.0088, 0.0098], [-0.022, 0, 0.0195, 0.0162, 0.019], [-0.005, 0, 0.0262, 0.022, 0.0258], [0.011, 0.001, 0.0272, 0.0232, 0.0268], [0.0245, 0.0035, 0.0248, 0.0218, 0.0242], [0.0355, 0.0068, 0.021, 0.0196, 0.0202], [0.0455, 0.009, 0.0178, 0.0176, 0.0168], [0.0545, 0.0088, 0.0148, 0.0142, 0.0136], [0.0612, 0.0068, 0.0106, 0.0094, 0.0098], [0.0648, 0.0054, 0.0072, 0.0068, 0.0072]],
  hals: [0.004, 0.052], led: [0, 0.006, 0.031], nabb: { l: 0.0104, h: 0.0072, b: 0.0064, krok: 0.0034 }, oga: [0.0556, 0.0104, 0.0024],
  vinge: { ...MES.vinge, axel: [0.0185, 0.011, 0.0225], arm: 0.036, hand: 0.016, penna: 0.069, armpenna: 0.052, bredd: 0.0122, fram: 0.0325, spets: [-0.043, -0.06], runt: [0.48, 1.55] },
  stjart: { l: 0.063, b: 0.01, form: 0.96, ut: 0.46, rot: [0, 0.003, -0.034] },
  ben: { hoft: [0.0092, -0.0105, 0.001], lar: 0.0215, tars: 0.0178, ta: 0.0125, tjock: 0.00105 }, hojd: 0.0395, lut: [0.62, 0.92], slag: { hz: 11.5, upp: 1.05, ner: 0.85, vik: 0.55 }
}
const KAJA: Matt = {
  langd: 0.33,
  ringar: [[-0.085, 0.006, 0.009, 0.007, 0.008], [-0.073, 0.003, 0.0185, 0.0155, 0.017], [-0.05, 0, 0.033, 0.027, 0.031], [-0.018, 0, 0.043, 0.036, 0.042], [0.016, 0.001, 0.0455, 0.0395, 0.0445], [0.046, 0.005, 0.042, 0.037, 0.04], [0.069, 0.0125, 0.0335, 0.031, 0.0325], [0.0885, 0.0205, 0.0288, 0.0288, 0.0275], [0.106, 0.025, 0.0275, 0.029, 0.0255], [0.1235, 0.0247, 0.024, 0.0256, 0.0218], [0.1375, 0.0215, 0.0162, 0.0158, 0.0158], [0.1452, 0.019, 0.0098, 0.0096, 0.0104]],
  hals: [0.045, 0.096], led: [0, 0.013, 0.068], nabb: { l: 0.0315, h: 0.0084, b: 0.0068, krok: 0.0045 }, oga: [0.1235, 0.0292, 0.0052],
  vinge: { axel: [0.031, 0.019, 0.043], arm: 0.104, hand: 0.05, penna: 0.178, armpenna: 0.122, bredd: 0.031, antal: [9, 8], ut: 1.4, kort: 0.66, langst: 0.62, fram: 0.07, spets: [-0.1, -0.158], runt: [0.46, 1.7] },
  stjart: { l: 0.142, b: 0.025, form: 0.93, ut: 0.46, rot: [0, 0.006, -0.071] },
  ben: { hoft: [0.0175, -0.019, 0.003], lar: 0.05, tars: 0.0455, ta: 0.032, tjock: 0.00285 },
  hojd: 0.0885, lut: [0.42, 0.72], slag: { hz: 4.7, upp: 0.72, ner: 0.62, vik: 0.22 }
}
const SKATA: Matt = {
  ...KAJA, langd: 0.46,
  ringar: [[-0.08, 0.006, 0.008, 0.0065, 0.007], [-0.069, 0.003, 0.0165, 0.0138, 0.0155], [-0.047, 0, 0.0305, 0.0248, 0.029], [-0.017, 0, 0.0398, 0.0335, 0.039], [0.015, 0.001, 0.042, 0.0365, 0.0412], [0.043, 0.005, 0.0385, 0.034, 0.0372], [0.0645, 0.012, 0.031, 0.0295, 0.03], [0.082, 0.0188, 0.0265, 0.0268, 0.0252], [0.0985, 0.0226, 0.0252, 0.0265, 0.0232], [0.1145, 0.0222, 0.0218, 0.0232, 0.0198], [0.1275, 0.0192, 0.0148, 0.0146, 0.0142], [0.1345, 0.0166, 0.0088, 0.0086, 0.0092]],
  hals: [0.042, 0.09], led: [0, 0.012, 0.0635], nabb: { l: 0.0325, h: 0.0092, b: 0.0072, krok: 0.0056 }, oga: [0.1145, 0.0258, 0.0046],
  vinge: { axel: [0.0285, 0.0175, 0.04], arm: 0.083, hand: 0.039, penna: 0.142, armpenna: 0.108, bredd: 0.027, antal: [9, 8], ut: 1.42, kort: 0.5, langst: 0.52, fram: 0.066, spets: [-0.092, -0.118], runt: [0.5, 1.62] },
  stjart: { l: 0.262, b: 0.02, form: 0.5, ut: 0.34, rot: [0, 0.006, -0.066] },
  ben: { hoft: [0.0162, -0.018, 0.003], lar: 0.0505, tars: 0.0495, ta: 0.031, tjock: 0.0026 },
  hojd: 0.0885, lut: [0.24, 0.55], slag: { hz: 5.6, upp: 0.85, ner: 0.7, vik: 0.3 }
}
const SEGLARE: Matt = {
  langd: 0.17,
  ringar: [[-0.054, 0.002, 0.0045, 0.0035, 0.0035], [-0.045, 0.001, 0.0095, 0.007, 0.0075], [-0.028, 0, 0.0165, 0.0125, 0.0138], [-0.006, 0, 0.0208, 0.0162, 0.018], [0.014, 0.0005, 0.0216, 0.017, 0.0188], [0.031, 0.0015, 0.0202, 0.0162, 0.0172], [0.0445, 0.0025, 0.0182, 0.0148, 0.015], [0.056, 0.003, 0.0158, 0.0126, 0.0124], [0.0655, 0.0024, 0.0112, 0.0086, 0.0084], [0.0705, 0.0016, 0.006, 0.0042, 0.0044]],
  hals: [0.03, 0.052], led: [0, 0.001, 0.038], nabb: { l: 0.0052, h: 0.0022, b: 0.0034, krok: 0.0016 }, oga: [0.0588, 0.0052, 0.0034],
  vinge: { axel: [0.0165, 0.0065, 0.026], arm: 0.023, hand: 0.026, penna: 0.158, armpenna: 0.044, bredd: 0.0158, antal: [9, 5], inre: 0.7, ut: 1.16, kort: 0.99, langst: 0.94, fram: 0.034, spets: [-0.035, -0.125], runt: [0.4, 1.5] },
  stjart: { l: 0.052, b: 0.0085, form: 1.42, ut: 0.36, rot: [0, 0.002, -0.044] },
  ben: { hoft: [0.007, -0.008, -0.004], lar: 0.008, tars: 0.008, ta: 0.006, tjock: 0.001 },
  hojd: 0.022, lut: [0, 0], slag: { hz: 8, upp: 0.62, ner: 0.55, vik: 0.06 }
}
export const MATT: Record<Art, Matt> = { koltrast: TRAST, koltrasthona: TRAST, skata: SKATA, talgoxe: MES, 'gråsparv': SPARV, 'gråsparvhona': SPARV, kaja: KAJA, tornseglare: SEGLARE, domherre: DOM, domherrehona: DOM }
export const ARTERNA = Object.keys(MATT) as Art[]

/** Ringen vid z, mjukt mellan de uppmätta (Catmull-Rom efter z). Svarar i `ut`: y, halva bredden, uppåt, nedåt. */
export function ringen(m: Matt, z: number, ut: number[] = []) {
  const R = m.ringar, n = R.length
  let i = 0
  while (i < n - 2 && R[i + 1][0] < z) i++
  const a = R[Math.max(0, i - 1)], b = R[i], c = R[i + 1], d = R[Math.min(n - 1, i + 2)], h = c[0] - b[0], t = Math.min(1, Math.max(0, (z - b[0]) / h)), t2 = t * t, t3 = t2 * t
  for (let k = 1; k < 5; k++) {
    const mb = i ? ((c[k] - a[k]) / (c[0] - a[0])) * h : c[k] - b[k], mc = i < n - 2 ? ((d[k] - b[k]) / (d[0] - b[0])) * h : c[k] - b[k]
    ut[k - 1] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * mb + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * mc
  }
  return ut
}
/** Punkten på kroppens yta vid z, `v` radianer från ryggen mot buken på vänster sida, och normalen (utan lutning längs z). `lyft` = meter utanför ytan. */
export function paKroppen(m: Matt, z: number, v: number, lyft = 0, ut = { p: [0, 0, 0] as [number, number, number], n: [0, 0, 0] as [number, number, number] }) {
  const [z0] = m.ringar[0], q = ringen(m, Math.max(z, z0), R_), bak = z < z0 ? Math.exp((z - z0) * 14) : 1, s = Math.sin(v), c = Math.cos(v), ry = c > 0 ? q[2] : q[3], rx = q[1]
  let nx = s / rx, ny = c / ry
  const l = Math.sqrt(nx * nx + ny * ny); nx /= l; ny /= l
  ut.p[0] = s * rx * bak + nx * lyft; ut.p[1] = q[0] + c * ry * bak + ny * lyft; ut.p[2] = z; ut.n[0] = nx; ut.n[1] = ny; ut.n[2] = 0
  return ut
}
const R_: number[] = []
