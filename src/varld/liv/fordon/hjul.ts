/** Hjul. Axeln längs x. Varje hörn bär hjulets nav i `led`, rullningen och styrningen sköts i shadern. */
import { LED, SLAG, flytt, v3, type Bygge, type P3, type Yta } from './form'

const GUMMI: Yta = { f: 0x131315, ra: 0.86, slag: SLAG.dack }, MORK: Yta = { f: 0x0b0b0c, ra: 0.8, ao: 0.5 }

/** Lättmetallfälg med däck. */
export function bilhjul(b: Bygge, h: { x: number; z: number; r: number; b: number; falg: number; ekrar: number; styr: boolean }, niva: number) {
  const { r, falg } = h, H = h.b / 2, alu: Yta = { f: 0xa9adb2, ra: 0.28, me: 0.95 }, n = [12, 22, 34][niva]
  b.med(flytt(h.x, r, h.z), [h.x, r, h.z, h.styr ? LED.styrhjul : LED.hjul], () => {
    b.svarv([[falg, -H + 0.02], [r - 0.03, -H + 0.003], [r - 0.004, -H + 0.022], [r, -H + 0.045], [r, H - 0.045], [r - 0.004, H - 0.022], [r - 0.03, H - 0.003], [falg + 0.02, H - 0.004], [falg, H - 0.014]], n, GUMMI, 1, undefined, [-1, -0.95, -0.7, -0.5, 0.5, 0.7, 0.95, 1, 1])
    if (!niva) { b.svarv([[falg, H - 0.014], [falg * 0.8, H - 0.035], [0, H - 0.03]], n, { ...alu, ao: 0.6, f: 0x7d8185 }); return }
    b.svarv([[falg + 0.004, H - 0.008], [falg - 0.012, H - 0.012]], n, alu)
    b.svarv([[falg - 0.012, H - 0.012], [falg - 0.028, H - 0.05], [falg - 0.034, -0.02], [0, -0.02]], n, MORK)
    b.svarv([[0.135, 0], [0.06, 0.002]], n, { f: 0x77706a, ra: 0.35, me: 0.9, ao: 0.6 })
    for (let i = 0; i < h.ekrar; i++) {
      const v = (i / h.ekrar) * Math.PI * 2, c = Math.cos(v), s = Math.sin(v), p = (rr: number, x: number): P3 => [x, rr * c, rr * s]
      b.ror([p(0.03, H - 0.040), p(falg * 0.55, H - 0.030), p(falg - 0.010, H - 0.022)], (t) => 0.034 - 0.006 * Math.sin(t * 3.14) + (t > 0.9 ? 0.004 : 0), 6, alu, { platt: 0.5, upp: v3(1, 0, 0) })
    }
    b.svarv([[0.068, H - 0.055], [0.06, H - 0.024], [0.03, H - 0.018], [0, H - 0.017]], 12, alu)
  })
}

/**
 * Lastarhjul 20.5 R25 med däck av typ L3: grova block tvärs över hela banan, böjda som en liggande våg, med smala djupa spår emellan. Djup gul fälg med bultring.
 * `led` är hjulets led i maskinens mått. Däcket plattas mot marken i shadern, därför är radien större än navets höjd.
 */
export function lastarhjul(b: Bygge, h: { x: number; y: number; z: number; r: number; b: number; led: readonly [number, number, number, number]; gul: Yta }, d: { sidor: number; block: number; bult: number; enkel: boolean }) {
  const { r, gul } = h, H = h.b / 2, falg = 0.363, grov = d.block > 0, rc = grov ? r - 0.036 : r - 0.006, n = d.sidor, gummi: Yta = { f: 0x151516, ra: 0.88, slag: SLAG.dack }, block: Yta = { f: 0x1b1b1c, ra: 0.84, slag: SLAG.dack }, djup: Yta = { ...gul, ao: 0.62 }
  b.med(flytt(h.x, h.y, h.z), h.led, () => {
    const t = grov ? 1 : 0.7
    if (d.enkel) b.svarv([[falg, -H + 0.05], [0.52, -H], [r - 0.09, -H + 0.015], [rc, -H + 0.07], [rc, H - 0.07], [r - 0.09, H - 0.015], [0.52, H], [falg - 0.004, H - 0.045]], n, gummi, 1.2, undefined, [1.3, 1.15, 0.9, t, t, 0.9, 1.15, 1.3])
    else b.svarv([[falg, -H + 0.06], [falg + 0.05, -H + 0.012], [0.52, -H], [r - 0.10, -H + 0.012], [r - 0.052, -H + 0.035], [rc, -H + 0.07], [rc, H - 0.07], [r - 0.052, H - 0.035], [r - 0.10, H - 0.012], [0.52, H], [falg + 0.05, H - 0.012], [falg - 0.004, H - 0.045]], n, gummi, 1.2, undefined, [1.35, 1.3, 1.15, 0.95, 0.85, t, t, 0.85, 0.95, 1.15, 1.3, 1.35])
    if (grov) {
      const sv = (Math.PI * 2) / d.block, fin = d.block > 23, B = H - 0.012
      // Vågen tvärs över banan: [läge, hur långt fram i delar av delningen, radie]
      const st: [number, number, number][] = fin
        ? [[-B - 0.004, 0.02, r - 0.105], [-B + 0.008, 0.06, r - 0.03], [-0.80 * B, 0.18, r - 0.004], [-0.45 * B, 0.44, r], [-0.10 * B, 0.20, r], [0.25 * B, -0.20, r], [0.55 * B, -0.42, r], [0.82 * B, -0.20, r - 0.004], [B - 0.008, -0.06, r - 0.03], [B + 0.004, -0.02, r - 0.105]]
        : [[-B, 0.02, r - 0.10], [-0.86 * B, 0.12, r - 0.008], [-0.45 * B, 0.44, r], [0.55 * B, -0.42, r], [0.86 * B, -0.12, r - 0.008], [B, -0.02, r - 0.10]]
      for (let i = 0; i < d.block; i++) {
        const v0 = i * sv
        b.duk(st.length, 4, (a, q, ut) => {
          const [x, dv, rr] = st[a], topp = q === 1 || q === 2, v = v0 + (dv + (q < 2 ? 1 : -1) * (topp ? 0.315 : 0.37)) * sv, R = topp ? rr : Math.min(rr, rc) - 0.012
          ut.set(x, R * Math.cos(v), R * Math.sin(v))
        }, block, { skarpJ: [1, 2], mitt: v3(0, (rc - 0.2) * Math.cos(v0), (rc - 0.2) * Math.sin(v0)), uv: () => [v0, 1] })
      }
    }
    // Fälgen: kant, djup bana in till skivan, bultring och nav
    if (d.enkel) b.svarv([[falg + 0.004, H - 0.03], [falg - 0.022, H - 0.03], [0.292, H - 0.10], [0.275, H - 0.155], [0.170, H - 0.140], [0.145, H - 0.070], [0, H - 0.050]], n, (i) => (i === 3 ? djup : gul), 0.5)
    else b.svarv([[falg + 0.006, H - 0.052], [falg + 0.002, H - 0.024], [falg - 0.018, H - 0.022], [falg - 0.030, H - 0.062], [0.300, H - 0.085], [0.288, H - 0.165], [0.262, H - 0.170], [0.250, H - 0.140], [0.176, H - 0.140], [0.160, H - 0.085], [0.140, H - 0.070], [0.082, H - 0.066], [0.076, H - 0.046], [0, H - 0.046]], n, (i) => (i > 3 && i < 7 ? djup : gul), 0.5)
    if (grov) b.svarv([[falg - 0.06, 0], [falg, -H + 0.06]], n, MORK)
    for (let i = 0; i < d.bult; i++) { const v = (i / d.bult) * Math.PI * 2; b.lada(0.03, 0.030, 0.030, flytt(H - 0.130, 0.213 * Math.cos(v), 0.213 * Math.sin(v), v), { f: 0x9a978c, ra: 0.45, me: 0.6, ao: 0.6 }) }
  })
}

/** Cykelhjul med ekrar, reflexring och nav. */
export function cykelhjul(b: Bygge, h: { x: number; z: number; r: number; b: number; led: number; nav: number }, niva: number) {
  const { r } = h, t = h.b / 2, n = [12, 22, 32][niva], eker: Yta = { f: 0xb7bbc0, ra: 0.3, me: 0.9 }, falg: Yta = { f: 0xc2c5c9, ra: 0.28, me: 0.95 }, dack: Yta = { f: 0x101011, ra: 0.85, slag: SLAG.dack }
  b.med(flytt(h.x, r, h.z), [h.x, r, h.z, h.led], () => {
    b.svarv([[r - t * 1.7, -t * 0.7], [r - t, -t], [r - t * 0.35, -t * 0.72], [r, 0], [r - t * 0.35, t * 0.72], [r - t, t], [r - t * 1.7, t * 0.7]], n, dack, 1.6, undefined, [1, 0.95, 0.6, 0, 0.6, 0.95, 1])
    b.svarv([[r - t * 1.7, t * 0.6], [r - t * 2.3, t * 0.55], [r - t * 2.6, 0], [r - t * 2.3, -t * 0.55], [r - t * 1.7, -t * 0.6]], n, falg, 1.2)
    b.ror([[-h.nav, 0, 0], [h.nav, 0, 0]], 0.022, 8, falg, { lock: true })
    if (niva) for (const s of [1, -1]) b.svarv(s > 0 ? [[r - t * 1.05, t + 0.001], [r - t * 1.35, t + 0.001]] : [[r - t * 1.35, -t - 0.001], [r - t * 1.05, -t - 0.001]], n, { f: 0xd8dadc, ra: 0.4, slag: SLAG.reflex })
    const antal = [8, 18, 28][niva]
    for (let i = 0; i < antal; i++) {
      const v = (i / antal) * Math.PI * 2, s = i % 2 ? 1 : -1, w = v + (i % 4 < 2 ? 0.55 : -0.55)
      b.ror([[s * h.nav * 0.7, 0.02 * Math.cos(w), 0.02 * Math.sin(w)], [0, (r - t * 2.4) * Math.cos(v), (r - t * 2.4) * Math.sin(v)]], niva ? 0.0017 : 0.003, 3, eker)
    }
    b.lada(0.012, 0.07, 0.022, flytt(0, r * 0.55, 0), { f: 0xe06a10, ra: 0.25, slag: SLAG.reflex })
  })
}
