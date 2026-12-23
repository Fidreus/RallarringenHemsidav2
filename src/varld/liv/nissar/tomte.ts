/** Tomten över gatan: när den kommer, vilken runda den tar, hur renar och släde hänger ihop i svängarna, och spåret av snö och ljus efter den. */
import { Group } from 'three/webgpu'
import { hojd } from '../../gata/hojd'
import { uNatt, uSno, uTid } from '../../miljo'
import { slump } from '../../slump'
import type { Kvalitet, Sammanhang } from '../../typer'
import type { Tomte } from '../typer'
import { Bana, BANOR } from './banor'
import { steg } from './form'
import { PARAVSTAND, Ren, renform } from './ren'
import { FASTE, Slade, sladform } from './slade'
import { mot } from './skelett'
import { FLINGA, GLITTER, kroppsmaterial, RUND, Sken, Skock, VARM } from './yta'

const NIVA: Record<Kvalitet, { par: number; ren: number; slade: number; bitar: number; takt: number }> = { hog: { par: 4, ren: 0.8, slade: 0.85, bitar: 1000, takt: 150 }, mellan: { par: 3, ren: 0.59, slade: 0.61, bitar: 560, takt: 105 }, lag: { par: 2, ren: 0.45, slade: 0.45, bitar: 170, takt: 34 } }
/** Lite större än i verkligheten, så att den syns från gatan. */
const SKALA = 1.2, FORST = 25, MINST = 90, MEST = 150, TILLRENEN = 3.95, SIDA = 0.66
/** Så nära får den komma en kamera som hänger i luften. */
const FRITT = 17
const { sin, cos, max, min, abs, hypot, atan } = Math

export function skapaTomte(ctx: Sammanhang): Tomte & { /** Ställer den s meter in på en bana, för studion. */ till(bana: number, s: number, kamera: { x: number; y: number; z: number }): void; langd(bana: number): number } {
  const N = NIVA[ctx.kvalitet], hog = ctx.kvalitet === 'hog', m = kroppsmaterial(ctx.kvalitet), grupp = new Group(), rnd = slump(1224 + (Date.now() % 9973))
  const renar = Array.from({ length: N.par * 2 }, (_, i) => new Ren(i)), slade = new Slade(), rs = new Skock(renform(N.ren).klar(), m, 'renar', hog), ss = new Skock(sladform(N.slade).klar(), m, 'slade', hog), sken = new Sken(4, N.bitar, 'tomtespar', hog)
  grupp.name = 'tomte'
  grupp.add(rs.mesh, ss.mesh, sken.mesh)
  const banor: (Bana | undefined)[] = BANOR.map(() => undefined), hamta = (i: number) => (banor[i] ??= new Bana(i)), plats = { x: 0, y: 200, z: 0, yaw: 0, flyger: false }
  const p = new Float64Array(3), led = new Float64Array(3), a = new Float64Array(3), L = new Float64Array(3), undan = new Float64Array(3), mal = new Float64Array(3), kam0 = new Float64Array(3)
  let bana: Bana | null = null, s = 0, vantar = FORST, tid = 0, galopp = 0, roll = 0, rollfart = 0, kast = 0, kastfart = 0, forr = -1, skuld = 0, kamfart = 0, harKam = false, forraV = 10, gas = 0, bit = 0
  rs.antal = ss.antal = 0; sken.mesh.visible = false

  function valj(k: { x: number; y: number; z: number }) {
    // En ny bana varje gång. Från marken hellre en som spanar i närheten, från luften en som håller sig ifrån kameran.
    let bast = 0, minst = 1e9
    const uppe = k.y - hojd(k.x, k.z) > 10
    for (let i = 0; i < BANOR.length; i++) {
      const b = hamta(i)
      let nara = 1e9
      for (let q = 0; q < b.langd; q += 4) { const o = q * 4, d = hypot(b.d[o] - k.x, b.d[o + 1] - k.y, b.d[o + 2] - k.z); if (d < nara) nara = d }
      const v = (uppe ? abs(nara - 34) * 1.2 + max(0, 24 - nara) * 5 : max(18, nara)) + rnd() * 45 + (i === forr ? 400 : 0)
      if (v < minst) { minst = v; bast = i }
    }
    return bast
  }
  function borja(i: number) { bana = hamta(i); forr = i; s = 0; roll = rollfart = kast = kastfart = 0; undan.fill(0); forraV = bana.fart(0); gas = 0; slade.borja(); vantar = MINST + rnd() * (MEST - MINST); plats.flyger = true }
  function sluta() { bana = null; plats.flyger = false; rs.antal = ss.antal = 0 }
  /** Väjer för kameran: hela ekipaget glider åt sidan i god tid. En kamera som själv följer med släden får komma hur nära den vill. */
  function vaj(dt: number, k: { x: number; y: number; z: number }, foljd: boolean) {
    mal.fill(0)
    if (bana && !foljd && kamfart < 7 && k.y - hojd(k.x, k.z) > 10) {
      let nara = 1e9, bs = 0
      for (let q = -14; q < 75; q += 4) { bana.plats(s + q, a); const d = hypot(a[0] - k.x, a[1] - k.y, a[2] - k.z); if (d < nara) { nara = d; bs = s + q } }
      if (nara < FRITT) {
        bana.plats(bs, a); bana.led(bs, led)
        const tx = sin(led[0]), tz = cos(led[0]), dx = a[0] - k.x, dy = a[1] - k.y + 2, dz = a[2] - k.z, f = dx * tx + dz * tz, ux = dx - tx * f, uz = dz - tz * f, l = hypot(ux, dy, uz)
        if (l > 1.5) { const q = (FRITT - nara) / l; mal[0] = ux * q; mal[1] = max(-4, dy * q); mal[2] = uz * q } else mal[1] = FRITT - nara
      }
    }
    for (let i = 0; i < 3; i++) undan[i] = mot(undan[i], mal[i], 1.1, dt)
  }
  /** Platsen o meter framför släden, lat meter åt vänster. */
  function stall(o: number, lat: number) {
    bana!.led(s + o, led); bana!.plats(s + o, p)
    p[0] += undan[0] + cos(led[0]) * lat; p[1] += undan[1]; p[2] += undan[2] - sin(led[0]) * lat
  }
  function rita(dt: number, k: { x: number; y: number; z: number }) {
    const b = bana!, v = b.fart(s), natt = uNatt.value, syn = b.synlig(s), S = SKALA, langs = steg(13.5, 10.5, v)
    galopp = (galopp + dt * (1.25 + v * 0.055)) % 1000
    // Släden först: den lutar i svängen, kränger ut och svänger tillbaka som en pendel
    b.led(s - 1, led)
    const vill = -max(-0.62, min(0.62, atan((v * v * led[2]) / 9.8) * 1.15)), h = min(dt, 0.05)
    if (dt > 0) gas = mot(gas, (v - forraV) / dt, 4, dt)
    forraV = v
    rollfart += ((vill - roll) * 13 - rollfart * 3.1) * h; roll += rollfart * h
    kastfart += ((vill * 1.5 - kast) * 7 - kastfart * 2.1) * h; kast += kastfart * h
    const skak = sin(galopp * 6.283) * 0.5 + sin(galopp * 12.57 + 1) * 0.25, trav = -led[1] * 0.85 + skak * 0.018 - max(-0.1, min(0.1, gas * 0.01))
    stall(0, kast)
    const yaw = led[0] - kast * 0.07 + rollfart * 0.05, sx = p[0], sy = p[1] + skak * 0.05, sz = p[2]
    // Spanar över husen: lutar sig ut mot den sida där gatan ligger, och vinkar ibland
    const inat = cos(yaw) * (-20 - sx) - sin(yaw) * (-5 - sz) > 0 ? 1 : -1, puls = (tid * 0.16) % 1
    slade.rakna(dt, tid, sx, sy, sz, yaw, trav, roll, S, langs * inat * (puls < 0.78 ? 0.95 : 0.25), langs * steg(0.4, 0.46, puls) * steg(0.76, 0.7, puls), skak)
    slade.sk.punkt(0, 0, 1.72, 0.98, L)
    ss.borja(); slade.skriv(ss.ben, 0, L[0], L[1], L[2], 0.42, 1); ss.antal = 1
    plats.x = sx; plats.y = sy + 1.2; plats.z = sz; plats.yaw = yaw
    rs.borja()
    const n = renar.length
    for (let i = n - 1; i >= 0; i--) { // det bakersta paret först: nästa par framför drar i dem
      const par = i >> 1, y = i % 2 ? -1 : 1, o = (TILLRENEN + (N.par - 1 - par) * PARAVSTAND) * S, r = renar[i]
      stall(o, y * SIDA * S + sin(tid * 0.9 + i * 1.7) * 0.06)
      const rv = -max(-0.55, min(0.55, atan((v * v * led[2]) / 9.8) * 1.05))
      r.rakna(galopp, tid, p[0], p[1] + sin(tid * 1.7 + i * 2.1) * 0.05 + 0.12, p[2], led[0], -led[1] * 0.8, rv, S, max(-1, min(1, led[2] * 14)))
      if (par === N.par - 1) r.drag(slade.sk, 0, y * FASTE[0], FASTE[1], FASTE[2]); else r.dragren(renar[i + 2])
      r.skriv(rs.ben, i, L[0], L[1], L[2], 2, 1)
    }
    rs.antal = n
    // Sken: ett stort svagt runt släden, ett runt lyktorna och ett rött vid nosen
    const nos = renar[0].nos, g = syn * natt, bl = 0.93 + 0.07 * sin(tid * 9)
    const kx = sx - k.x, ky = sy - k.y, kz = sz - k.z, kl = 2.6 / max(4, hypot(kx, ky, kz)) // bakom släden sett från kameran, så att den inte beslöjas
    sken.satt(0, sx + kx * kl, sy + 1.1 * S + ky * kl, sz + kz * kl, VARM[0] * 0.058 * g, VARM[1] * 0.055 * g, VARM[2] * 0.05 * g, 0, 9.5, 9.5, RUND)
    slade.sk.punkt(0, 0.6, 1.31, 0.86, a); sken.satt(1, a[0], a[1], a[2], VARM[0] * 0.42 * g * bl, VARM[1] * 0.38 * g * bl, VARM[2] * 0.32 * g * bl, 0, 0.72, 0.72, RUND)
    slade.sk.punkt(0, -0.6, 1.31, 0.86, a); sken.satt(2, a[0], a[1], a[2], VARM[0] * 0.42 * g * bl, VARM[1] * 0.38 * g * bl, VARM[2] * 0.32 * g * bl, 0, 0.72, 0.72, RUND)
    sken.satt(3, nos[0], nos[1], nos[2], 0.85 * g, 0.07 * g, 0.03 * g, 0, 0.62, 0.62, RUND)
    spar(dt, v, syn, natt, k)
  }
  /** Glitter ur medarna och snöpuffar vid klövarna. */
  function spar(dt: number, v: number, syn: number, natt: number, k: { x: number; y: number; z: number }) {
    const nara = hypot(plats.x - k.x, plats.y - k.y, plats.z - k.z), fx = sin(plats.yaw), fz = cos(plats.yaw)
    skuld += dt * N.takt * syn * min(1.4, v / 9)
    for (let q = 0; skuld > 1 && q < 40; q++) {
      skuld--
      const sida = rnd() < 0.5 ? 1 : -1, bak = rnd()
      slade.sk.punkt(0, sida * 0.47 + (rnd() - 0.5) * 0.12, 0.05 + rnd() ** 3 * 0.8, -1.35 - bak * v * dt * 0.8, a)
      const guld = rnd() < 0.62, l = 1 + rnd() * 2, st = 0.024 + rnd() ** 3 * 0.055
      sken.ny(a[0], a[1], a[2], fx * v * 0.22 + (rnd() - 0.5) * 1.3, (rnd() - 0.4) * 0.8, fz * v * 0.22 + (rnd() - 0.5) * 1.3, 2.8 + rnd() * 3.6, (guld ? 1.5 : 0.95) * l, (guld ? 0.92 : 1.05) * l, (guld ? 0.42 : 1.3) * l, 0, st, st, GLITTER, rnd())
      // Under glittret en tunn slöja av yrsnö
      if (++bit % 6 === 0) { const t = (0.035 + rnd() * 0.035) * syn, w = 0.62 - 0.2 * natt; sken.ny(a[0], a[1], a[2], fx * v * 0.3 + (rnd() - 0.5), (rnd() - 0.2) * 0.6, fz * v * 0.3 + (rnd() - 0.5), 2.4 + rnd() * 2, t * w, t * w * 0.98, t * w * 1.04, t, 0.4, 1.8 + rnd() * 1.5, FLINGA, rnd()) }
    }
    if (nara > 110) return
    for (let i = 0; i < renar.length; i++) for (let j = 0; j < 4; j++) {
      // En klöv som just sträckts bakåt lämnar en puff
      const f = (galopp + i * 0.13 + j * 0.27) % 1
      if (f < dt * (1.25 + v * 0.055) && j < (hog ? 2 : 1)) for (let c = renar[i].klovar, k = 0, w = 0.62 - 0.2 * natt; k < 4; k++) {
        const mjuk = k === 0, t = mjuk ? 0.1 : 0.45
        sken.ny(c[j * 3], c[j * 3 + 1], c[j * 3 + 2], fx * v * 0.45 + (rnd() - 0.5) * 1.6, 0.2 + rnd() * 0.7, fz * v * 0.45 + (rnd() - 0.5) * 1.6, 0.7 + rnd() * 0.6, t * w, t * w, t * w * 1.06, t, mjuk ? 0.1 : 0.02, mjuk ? 0.6 : 0.05 + rnd() * 0.05, FLINGA, rnd())
      }
    }
  }
  const natt = () => uSno.value > 0.5 && uNatt.value > 0.4
  return {
    grupp, plats,
    uppdatera(dt, t, kamera, foljd = false) {
      tid = t
      if (harKam && dt > 0.001) kamfart = mot(kamfart, min(60, hypot(kamera.x - kam0[0], kamera.y - kam0[1], kamera.z - kam0[2]) / dt), 3, dt)
      kam0[0] = kamera.x; kam0[1] = kamera.y; kam0[2] = kamera.z; harKam = true
      if (!natt()) { if (bana) sluta(); vantar = max(vantar, 12); if (sken.mesh.visible) { sken.skicka(); sken.mesh.visible = false } return }
      vantar -= dt
      if (!bana && vantar <= 0) borja(valj(kamera))
      if (bana) {
        s += bana.fart(s) * dt
        vaj(dt, kamera, foljd)
        if (s >= bana.langd) sluta(); else rita(dt, kamera)
      } else for (let i = 0; i < 4; i++) sken.satt(i, 0, -999, 0, 0, 0, 0, 0, 0, 0, RUND)
      if ((sken.mesh.visible = !!bana || sken.lever)) sken.skicka()
    },
    kom() { if (!bana && natt()) borja(valj({ x: kam0[0], y: kam0[1], z: kam0[2] })) },
    till(i, till, kamera) {
      // Klockan ställs tillbaka så att spåret får rätt ålder
      borja(i)
      const fran = max(0, till - 60), nu = uTid.value, b = bana!
      let n = 0
      for (s = fran; s < till; n++) s += b.fart(s) / 30
      s = fran; uTid.value = nu - n / 30
      for (let q = 0; q < n; q++) { uTid.value += 1 / 30; this.uppdatera(1 / 30, nu - (n - q) / 30, kamera) }
      uTid.value = nu
    },
    langd: (i) => hamta(i).langd,
    kasta() { rs.kasta(); ss.kasta(); sken.kasta(); m.dispose() }
  }
}
