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

/** Traktorhjul: grova ribbor i V, djup fälg och snökedjor som bara finns på vintern. */
export function traktorhjul(b: Bygge, h: { x: number; z: number; r: number; b: number; falg: number; ribbor: number; styr: boolean; kedja: boolean }, niva: number) {
  const { r, falg } = h, H = h.b / 2, D = r * 0.055, rc = r - D, n = [14, 24, 36][niva], falgyta: Yta = { f: 0xb9bab4, ra: 0.5, me: 0.2, slag: SLAG.plat }, gummi: Yta = { ...GUMMI, slag: SLAG.dack }, ribba: Yta = { f: 0x19191a, ra: 0.8, slag: SLAG.dack }
  b.med(flytt(h.x, r, h.z), [h.x, r, h.z, h.styr ? LED.styrhjul : LED.hjul], () => {
    b.svarv([[falg, -H + 0.05], [falg + 0.05, -H + 0.012], [(falg + rc) / 2, -H], [rc - 0.05, -H + 0.02], [rc - 0.01, -H + 0.07], [rc, 0], [rc - 0.01, H - 0.07], [rc - 0.05, H - 0.02], [(falg + rc) / 2, H], [falg + 0.05, H - 0.012], [falg, H - 0.05]], n, gummi, 1.2, undefined, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])
    // Ribborna: spetsen i mitten går först i marken
    const sv = (Math.PI * 2) / h.ribbor, st = niva ? [[0.02, 0, 0], [H * 0.62, -0.62, 0], [H - 0.005, -1.05, 0.03], [H + 0.004, -1.12, 0.10]] : [[0.02, 0, 0], [H, -1.05, 0.03]], bred = (r * 0.052) / r, p = v3()
    for (let i = 0; i < h.ribbor; i++) for (const s of [1, -1]) {
      const v0 = (i + (s > 0 ? 0 : 0.5)) * sv
      b.duk(st.length, 4, (a, q, ut) => {
        const [x, dv, ner] = st[a], topp = q === 1 || q === 2, v = v0 + dv * sv * 0.95 + (q < 2 ? 1 : -1) * bred * (topp ? 0.72 : 1.25), rr = topp ? r - ner : rc - 0.02 - ner
        ut.set(s * (x + (topp ? 0 : 0.004)), rr * Math.cos(v), rr * Math.sin(v))
      }, ribba, { skarpJ: [1, 2], mitt: p.set(0, (rc - 0.12) * Math.cos(v0), (rc - 0.12) * Math.sin(v0)).clone(), uv: () => [v0, 1] })
    }
    b.svarv([[falg + 0.012, H - 0.045], [falg - 0.01, H - 0.05], [falg - 0.035, H - 0.10], [falg - 0.05, 0.02], [falg * 0.62, -0.01], [falg * 0.52, 0.045], [0.15, 0.05], [0.13, 0.12], [0, 0.13]], n, (i) => (i === 2 || i === 3 ? { ...falgyta, ao: 0.7 } : falgyta), 0.5)
    b.svarv([[falg - 0.05, -0.02], [falg, -H + 0.05]], n, MORK)
    if (niva) for (let i = 0; i < 8; i++) { const v = (i / 8) * Math.PI * 2; b.klot([0.016, 0.018, 0.018], 0, flytt(0.055, falg * 0.42 * Math.cos(v), falg * 0.42 * Math.sin(v)), { f: 0x55585a, ra: 0.5, me: 0.7 }) }
    if (!h.kedja || !niva) return
    const lank: Yta = { f: 0x9a9ea3, ra: 0.38, me: 0.95, slag: SLAG.snokedja }, tag = Math.round((niva === 2 ? 20 : 14) * Math.min(1, r / 0.8)), si = niva === 2 ? 4 : 3
    for (const fas of [0, 1]) b.ror(Array.from({ length: tag * 4 + 1 }, (_, i): P3 => { const v = (i / (tag * 4)) * Math.PI * 2, q = (i + fas * 2) % 4, rr = r + (q % 2 ? 0.012 : -0.028); return [[1, 0, -1, 0][q] * (H - 0.015), rr * Math.cos(v), rr * Math.sin(v)] }), 0.0125, si, lank, { ring: true })
    for (const s of [1, -1]) b.ror(Array.from({ length: tag + 1 }, (_, i): P3 => { const v = (i / tag) * Math.PI * 2; return [s * (H + 0.012), (r - 0.13) * Math.cos(v), (r - 0.13) * Math.sin(v)] }), 0.012, 3, lank, { ring: true })
    for (let i = 0; i < tag; i++) for (const s of [1, -1]) { const v = (i / tag) * Math.PI * 2, p1 = (rr: number, x: number): P3 => [s * x, rr * Math.cos(v), rr * Math.sin(v)]; if ((i & 1) === (s > 0 ? 0 : 1)) b.ror([p1(r - 0.13, H + 0.012), p1(r - 0.02, H + 0.008), p1(r - 0.028, H - 0.015)], 0.011, 3, lank) }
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
