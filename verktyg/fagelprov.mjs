// Provar fåglarna utan webbläsare: samma liv som på sidan (varld/liv/vilt/faglar/sim.ts) i låg, mellan och hög, sommar och vinter, i 60 och 5 bilder i sekunden.
//   node verktyg/fagelprov.mjs [minuter]
// Kontrollerar att ingen fågel är i ett hus, under marken eller framför en bil på gatan, att ingen hoppar i läget, att de står på nocken, planket eller gräset med rätt höjd,
// att de lyfter, landar och blir skrämda lagom ofta, att lopp och nyår håller dem borta, och vad räkningen kostar.
// Sedan samma sak med det riktiga livet på gatan (regi.ts): att de håller undan för katterna, folket, bilarna, klipparen på 12 och lövblåsen på 7, och hur stor del av tiden det syns en fågel från nr 66 och när kameran följer Sigge.
// Allt tar några sekunder och körs därför i ett svep. En längre körning: node verktyg/fagelprov.mjs 60
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const rot = resolve(dirname(fileURLToPath(import.meta.url)), '..'), MIN = Number(process.argv[2] ?? 6)
// Egen cache: annars rensas den för en utvecklingsserver som är igång
const server = await createServer({ root: rot, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: `${rot}/node_modules/.vite-fagelprov` })
globalThis.self ??= globalThis; globalThis.window ??= globalThis
const las = (f) => server.ssrLoadModule(`/src/varld/${f}`)
const { Fagelsim, kartorna, fagellista } = await las('liv/vilt/faglar/sim.ts'), { hojd } = await las('gata/hojd.ts'), { MATT } = await las('liv/vilt/faglar/arter.ts'), { SLINGA } = await las('liv/vagar.ts'), { slump } = await las('slump.ts')
let fel = 0
const prov = (namn, ok, vad = '') => { if (!ok) fel++; console.log(`${ok ? 'ok ' : 'FEL'} ${namn}${vad !== '' ? `: ${vad}` : ''}`) }
const t0 = performance.now(); kartorna('dag'); const t1 = performance.now(); kartorna('jul'); console.log(`kartorna: ${Math.round(t1 - t0)} ms sommar, ${Math.round(performance.now() - t1)} ms vinter`)
const tom = () => ({ alla: [], bilar: [], buller: null, kamera: { x: -46, y: 1.7, z: 24, foljd: false } })
/** Huset under en punkt, som en låda: takets höjd i platser.ts minus en marginal. */
const inne = (s, p) => { const t = s.platser.topp(p.x, p.z); return s.falt.fritt(p.x, p.z) <= 0 && p.y < t - 0.75 && t > hojd(p.x, p.z) + 2 }
/** En bil som kör varv på slingan, och en katt som går bredvid vägen. */
function trafik() {
  const P = SLINGA, l = [0]; for (let i = 1; i <= P.length; i++) l.push(l[i - 1] + Math.hypot(P[i % P.length][0] - P[i - 1][0], P[i % P.length][1] - P[i - 1][1]))
  const vid = (s) => { s %= l[P.length]; let i = 0; while (l[i + 1] < s) i++; const t = (s - l[i]) / (l[i + 1] - l[i]), a = P[i], b = P[(i + 1) % P.length]; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) } }
  return vid
}
const vid = trafik()

for (const lage of ['dag', 'jul']) for (const [kval, bps] of lage === 'dag' ? [['hog', 60], ['hog', 5], ['mellan', 30], ['lag', 30]] : [['hog', 60], ['hog', 5], ['lag', 30]]) {
  const s = new Fagelsim(lage, kval, hojd), dt = 1 / bps, o = tom(), namn = `${lage} ${kval} ${bps} bilder/s`, r = slump(5), med = s.alla.filter((f) => f.med), forra = med.map(() => null)
  let iHus = 0, under = 0, hopp = 0, varst = 0, framfor = 0, fot = 0, stannar = 0, ner = 0, tick = 0, kost = 0, dyrast = 0, vand = 0; const exempel = [], arter = {}, gor = {}, slag = {}
  const N = Math.round((MIN * 60) / dt)
  for (let i = 0; i < N; i++) {
    const t = i * dt, b = vid(t * 7), k = vid(t * 1.4 + 60), a = b.yaw
    o.bilar = [{ ...b, x: b.x + Math.cos(a) * 1.4, z: b.z - Math.sin(a) * 1.4, v: 7, syns: true }]
    o.alla = [{ x: k.x + Math.cos(k.yaw) * 6, z: k.z - Math.sin(k.yaw) * 6, y: null, syns: true, ror: { fart: 1.4 } }]
    // Kameran strövar, och klipper någon gång
    const kp = vid(t * 0.8 + (Math.floor(t / 90) % 3) * 70); o.kamera.x = kp.x; o.kamera.z = kp.z; o.kamera.y = hojd(kp.x, kp.z) + 1.7
    const p0 = performance.now(); s.uppdatera(dt, o, Math.sin(kp.yaw), Math.cos(kp.yaw), { x: Math.sin(kp.yaw), y: 0, z: Math.cos(kp.yaw), v: 0.42, h: 0.75 }); const ms = performance.now() - p0; if (i > 200) { kost += ms; dyrast = Math.max(dyrast, ms) }
    med.forEach((f, j) => {
      if (f.var === 'borta') return
      const p = f.p, g = hojd(p.x, p.z), F = forra[j]; tick++; gor[f.gor] = (gor[f.gor] ?? 0) + 1; slag[f.stang ? f.stang.slag : f.var] = (slag[f.stang ? f.stang.slag : f.var] ?? 0) + 1
      if (![p.x, p.y, p.z, p.yaw, p.lut, p.roll, p.vik, p.slag, p.hy, p.stj].every(Number.isFinite)) { fel++; console.log('FEL ogiltigt tal', f.art, f.gor); process.exit(1) }
      if (inne(s, p)) { iHus++; if (exempel.length < 4) exempel.push(`${f.art} ${f.gor} ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`) }
      if (p.y < g - 0.02) under++
      if (F && !f.ny) { const d = Math.hypot(p.x - F.x, p.y - F.y, p.z - F.z), hogst = 18.5 * dt + 0.05; if (d > hogst) { hopp++; varst = Math.max(varst, d) } const v = Math.abs(Math.atan2(Math.sin(p.yaw - F.yaw), Math.cos(p.yaw - F.yaw))); if (f.art === 'tornseglare' && v > 2.2 * dt) vand++ }
      forra[j] = { x: p.x, y: p.y, z: p.z, yaw: p.yaw }
      for (const q of o.bilar) if (Math.hypot(p.x - q.x, p.z - q.z) < 2 && p.y < hojd(q.x, q.z) + 1.7) framfor++
      if (f.var === 'uppe') { const S = f.stang, u = S.l < 0.01 ? 0 : ((p.x - S.ax) * (S.bx - S.ax) + (p.z - S.az) * (S.bz - S.az)) / S.l ** 2, y = S.ay + (S.by - S.ay) * u, l = Math.hypot(S.ax + (S.bx - S.ax) * u - p.x, S.az + (S.bz - S.az) * u - p.z); if (l > 0.02 || u < -0.001 || u > 1.001 || p.y < y - 0.005 || p.y > y + 0.12) fot++ }
      if (f.var === 'mark') { ner++; if (p.y < g - 0.005 || p.y > g + 0.12) fot++; if (s.falt.gata(p.x, p.z) < 0.6 || s.falt.fritt(p.x, p.z) < 0.4) { stannar++; if (exempel.length < 4) exempel.push(`${f.art} ${f.gor} ${p.x.toFixed(1)},${p.z.toFixed(1)} fritt ${s.falt.fritt(p.x, p.z).toFixed(2)} gata ${s.falt.gata(p.x, p.z).toFixed(2)}`) } }
      arter[f.art] = (arter[f.art] ?? 0) + 1
    })
  }
  const min = MIN * med.length, antal = med.length
  console.log(`--- ${namn}: ${antal} fåglar ---`)
  prov('antalet är lagom', lage === 'dag' ? (kval === 'hog' ? antal >= 16 && antal <= 22 : antal < 16) : (kval === 'hog' ? antal >= 6 && antal <= 8 : antal < 7), antal)
  prov('ingen är i ett hus', iHus === 0, `${iHus} av ${tick} ${exempel.join('; ')}`); prov('ingen är under marken', under === 0, under); prov('ingen hoppar i läget', hopp === 0, `${hopp}, som mest ${varst.toFixed(2)} m`)
  prov('ingen är framför bilen', framfor === 0, framfor); prov('fötterna är på nocken, planket eller marken', fot === 0, fot); prov('ingen går ut på gatan eller in i något', stannar === 0, `${stannar} ${stannar ? exempel.join('; ') : ''}`)
  if (lage === 'dag') prov('seglarna svänger mjukt', vand === 0, vand)
  const utan = med.filter((f) => f.art !== 'tornseglare').length * MIN
  prov('de lyfter och landar lagom ofta', s.lyft / utan > 0.7 && s.lyft / utan < 9 && Math.abs(s.lyft - s.landat) <= antal * 6, `${(s.lyft / utan).toFixed(1)} lyft per fågel och minut, ${s.lyft} upp och ${s.landat} ner, skrämda ${s.skramda} gånger`)
  prov('de är på marken ibland', ner / tick > 0.1, `${Math.round((ner / tick) * 100)} % av tiden`)
  prov('räkningen är billig', (kost / (N - 200)) < 0.2, `${(kost / (N - 200)).toFixed(3)} ms per bild, dyrast ${dyrast.toFixed(1)}`)
  const ut = (d) => Object.entries(d).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((v / tick) * 100)}`).join(', '); console.log(`    gör (%): ${ut(gor)}\n    var (%): ${ut(slag)}`)
}

{ // Skrämsel: en katt springer rakt mot varje flock
  const s = new Fagelsim('dag', 'hog', hojd), o = tom(); let lyfte = 0, forsok = 0, spridning = 0
  for (let t = 0; t < 8; t += 1 / 30) s.uppdatera(1 / 30, o)
  for (let varv = 0; varv < 24; varv++) {
    const f = s.alla.filter((q) => q.med && q.var === 'mark')[varv % 3]; for (let t = 0; t < 3; t += 1 / 30) s.uppdatera(1 / 30, o)
    if (!f || f.var !== 'mark') { for (let t = 0; t < 6; t += 1 / 30) s.uppdatera(1 / 30, o); continue }
    const flock = s.alla.filter((q) => q.med && q.flock === f.flock && q.var !== 'luft'), katt = { x: f.p.x + 9, z: f.p.z, y: null, syns: true, ror: { fart: 4 } }, tider = [], fore = s.skramda; o.alla = [katt]; forsok++
    for (let t = 0; t < 2.6; t += 1 / 30) { katt.x -= 4 / 30; s.uppdatera(1 / 30, o); if (s.skramda > fore) for (const q of flock) if (q.var === 'luft' && !tider.some((x) => x.q === q)) tider.push({ q, t }) }
    if (f.var === 'luft' || Math.hypot(f.p.x - katt.x, f.p.z - katt.z) > 4) lyfte++; else console.log('    kvar:', f.art, f.gor, f.vanta, f.p.x.toFixed(1), f.p.z.toFixed(1), 'katten', katt.x.toFixed(1), katt.z.toFixed(1), tider.map((x) => `${x.q.nr}@${x.t.toFixed(1)}`).join(' '))
    if (tider.length > 1) spridning = Math.max(spridning, tider.at(-1).t - tider[0].t)
    o.alla = []; for (let t = 0; t < 5; t += 1 / 30) s.uppdatera(1 / 30, o)
  }
  prov('de flyr från en katt', forsok > 5 && lyfte === forsok, `${lyfte} av ${forsok}`); prov('flocken lyfter nästan samtidigt', spridning < 1.2, `${spridning.toFixed(2)} s mellan första och sista`)
}
{ // Kameran: hängande still på håll stör inte, rusande gör det
  const s = new Fagelsim('dag', 'hog', hojd), o = tom(); for (let t = 0; t < 40; t += 1 / 30) s.uppdatera(1 / 30, o)
  const fore = s.skramda; for (let t = 0; t < 60; t += 1 / 30) s.uppdatera(1 / 30, o); prov('en kamera som hänger still skrämmer ingen', s.skramda === fore, s.skramda - fore)
  const f = s.alla.find((q) => q.med && q.var === 'mark'); if (f) { const x = f.p.x, z = f.p.z, a = Math.atan2(o.kamera.x - x, o.kamera.z - z); for (let d = Math.min(20, Math.hypot(o.kamera.x - x, o.kamera.z - z)); d > 1; d -= 6 / 30) { o.kamera.x = x + Math.sin(a) * d; o.kamera.z = z + Math.cos(a) * d; o.kamera.y = hojd(o.kamera.x, o.kamera.z) + 1.6; s.uppdatera(1 / 30, o) } prov('en kamera som rusar fram skrämmer', f.var === 'luft' || Math.hypot(f.p.x - x, f.p.z - z) > 3) }
}
{ // Lopp och nyår
  const s = new Fagelsim('dag', 'hog', hojd), o = tom(); for (let t = 0; t < 10; t += 1 / 30) s.uppdatera(1 / 30, o)
  s.lopp(true); let lagt = 0, n = 0; for (let t = 0; t < 120; t += 1 / 30) { s.uppdatera(1 / 30, o); if (t > 14) for (const f of s.alla) if (f.med) { n++; if (f.var === 'mark' || f.p.y < hojd(f.p.x, f.p.z) + 2.2) lagt++ } }
  prov('i ett lopp är ingen nere', lagt / n < 0.002, `${lagt} av ${n}`); s.lopp(false); for (let t = 0; t < 150; t += 1 / 30) s.uppdatera(1 / 30, o); prov('efteråt kommer de ner igen', s.alla.some((f) => f.var === 'mark'))
  s.borta(true); s.uppdatera(1 / 30, o); prov('på nyår är alla borta', s.alla.every((f) => f.var === 'borta')); s.borta(false); s.uppdatera(1 / 30, o); prov('och sedan tillbaka', s.alla.filter((f) => f.med).every((f) => f.var !== 'borta'), s.alla.filter((f) => f.med && f.var === 'borta').length)
}
{ // Byte av årstid och tillbaka
  const s = new Fagelsim('dag', 'hog', hojd), o = tom(); for (let t = 0; t < 5; t += 1 / 30) s.uppdatera(1 / 30, o)
  s.sattLage('jul'); s.uppdatera(1 / 30, o); const vinter = s.alla.filter((f) => f.var !== 'borta'); s.sattLage('dag'); s.uppdatera(1 / 30, o); const sommar = s.alla.filter((f) => f.var !== 'borta')
  prov('årstiden byts', vinter.length === 7 && sommar.length === 21 && !vinter.some((f) => f.art === 'tornseglare') && sommar.every((f) => f.ny), `${vinter.map((f) => f.art).join(', ')}`)
}
{ // Kameran åker iväg: de kommer efter
  const s = new Fagelsim('dag', 'hog', hojd), o = tom(); s.uppdatera(1 / 30, o); for (let t = 0; t < 120; t += 1 / 30) { o.kamera.x = -46 + Math.min(90, t * 1.2); o.kamera.z = 24 - Math.min(60, t); s.uppdatera(1 / 30, o) }
  const nara = s.alla.filter((f) => f.med && Math.hypot(f.p.x - o.kamera.x, f.p.z - o.kamera.z) < 75).length; prov('de följer med när kameran flyttar', nara > 15, `${nara} inom 75 m`)
}
// Den riktiga gatan: regin med katterna, grannarna och bilarna, och kameran på två ställen
{
  const { Regi } = await las('liv/regi.ts'), { tillVarld } = await las('plats.ts'), DT = 1 / 20, RAD = Math.PI / 180
  for (const lage of ['dag', 'jul']) for (const vy of ['gatan', 'sigge']) {
    const R = new Regi(lage, 'hog', {}, undefined, null, false), s = new Fagelsim(lage, 'hog', hojd), o = tom(), N = Math.round((Math.max(10, MIN) * 60) / DT), B = { x: 0, y: 0, z: 1, v: 1, h: 1 }, k = o.kamera, trangt = new Map(), nara = {}
    const fov = vy === 'gatan' ? 46 : 42; B.v = Math.tan((fov / 2) * RAD); B.h = (B.v * 16) / 9
    let vagen = 0, sett = 0, plats = 0, langst = 0, mest = ''
    for (let i = 0; i < N; i++) {
      // Som på sidan: kameran står på gatan framför 66, eller snett bakom Sigge en bit över marken
      const q = R.sigge, fran = vy === 'gatan' ? tillVarld(8.2, 1.65, 14.2) : { x: q.x - Math.sin(q.yaw - 0.7) * 3, y: hojd(q.x, q.z) + 1.1, z: q.z - Math.cos(q.yaw - 0.7) * 3 }, mot = vy === 'gatan' ? tillVarld(3, 2.4, 0.5) : { x: q.x, y: hojd(q.x, q.z) + 0.25, z: q.z }
      if (vy === 'gatan' || q.syns) { const dx = mot.x - fran.x, dy = mot.y - fran.y, dz = mot.z - fran.z, l = Math.hypot(dx, dy, dz) || 1; k.x = fran.x; k.y = fran.y; k.z = fran.z; B.x = dx / l; B.y = dy / l; B.z = dz / l }
      const plan = Math.hypot(B.x, B.z) || 1
      R.stega(DT, { x: k.x, y: k.y, z: k.z, sx: B.x, sz: B.z })
      const b = R.blas.styrka > 0.1 ? R.blas : R.klippning.syns && R.klippning.gar > 0.3 ? R.klippning : null
      o.alla = R.alla; o.bilar = R.bilar; o.buller = b && { x: b.x, z: b.z }
      s.uppdatera(DT, o, B.x / plan, B.z / plan, B)
      if (i < 400) continue
      let syns = false
      for (const f of s.alla) {
        if (f.var === 'borta') continue
        const p = f.p
        // Syns den, större än sex bildpunkter i 1920x1080 och utan hus, häck eller träd emellan?
        if (!syns && f.art !== 'tornseglare') {
          const dx = p.x - k.x, dy = p.y + 0.05 - k.y, dz = p.z - k.z, d = Math.hypot(dx, dy, dz), djup = dx * B.x + dy * B.y + dz * B.z
          if (djup > 1 && (f.m.langd * 540) / (B.v * d) > 6 && Math.abs(dz * B.x - dx * B.z) / plan < B.h * djup && Math.abs(dy * plan - (B.y * (dx * B.x + dz * B.z)) / plan) < B.v * djup) { syns = true; for (let u = 1; u < d - 1.2; u += 0.5) if (Math.max(s.platser.topp(k.x + (dx * u) / d, k.z + (dz * u) / d), hojd(k.x + (dx * u) / d, k.z + (dz * u) / d)) > k.y + (dy * u) / d) { syns = false; break } }
        }
        if (f.var === 'mark' && s.falt.gata(p.x, p.z) < 0.6) vagen++
        if (f.var !== 'mark') { trangt.delete(f); continue }
        // Hur nära kommer någon den som står på marken, och hur länge blir den kvar?
        let d = 99, vem = ''
        for (const a of R.alla) if (a.syns && a.y === null) { const e = Math.hypot(a.x - p.x, a.z - p.z); if (e < d) { d = e; vem = a.namn } }
        for (const a of R.bilar) if (a.syns && Math.abs(a.v) > 0.3) for (const q of a.delar) { const x = p.x - q.x, z = p.z - q.z, e = Math.hypot(Math.max(0, Math.abs(x * q.s + z * q.c) - q.l), Math.max(0, Math.abs(x * q.c - z * q.s) - q.b)); if (e < d) { d = e; vem = 'bil' } }
        nara[vem] = Math.min(nara[vem] ?? 99, d)
        const t = d < 1.5 ? (trangt.get(f) ?? 0) + DT : 0; trangt.set(f, t); if (t > langst) { langst = t; mest = `${f.art} intill ${vem}` }
      }
      plats++; if (syns) sett++
    }
    const del = sett / plats, minst = { gatan: { dag: 0.7, jul: 0.5 }, sigge: { dag: 0.15, jul: 0.12 } }[vy][lage], namn = `${lage}, den riktiga gatan, ${vy === 'gatan' ? 'kameran framför 66' : 'kameran följer Sigge'}`
    prov(`${namn}: ingen står i vägbanan`, vagen === 0, vagen); prov(`${namn}: ingen blir stående intill någon`, langst < 1.2, `längst ${langst.toFixed(1)} s inom 1,5 m ${mest}, närmast ${Object.entries(nara).filter(([, d]) => d < 5).map(([v, d]) => `${v} ${d.toFixed(1)}`).join(', ')}`)
    prov(`${namn}: ${vy === 'gatan' ? 'det syns fåglar' : 'det syns fåglar ibland, men inte jämt'}`, del > minst && (vy === 'gatan' || del < 0.7), `${Math.round(del * 100)} % av tiden`)
  }
}
// Nätet: samma ritning som på sidan, fast utan att något ritas. Kameran följer fåglarna på nära håll, och sedan står den en bit bort
const { skapaFaglar } = await las('liv/vilt/faglar/index.ts'), TAK = { hog: 14000, mellan: 7000, lag: 2500 }
for (const lage of ['dag', 'jul']) for (const kval of ['hog', 'mellan', 'lag']) {
  const F = skapaFaglar({ lage, kvalitet: kval }, hojd), o = tom(), nat = F.grupp.children[0], tri = { nara: [0, 0], langt: [0, 0] }; let byten = 0, forra = 0, ms = 0, n = 0
  for (let t = 0; t < 90; t += 1 / 30) {
    const nara = t < 45, f = F.sim.alla.filter((q) => q.var !== 'borta' && q.art !== 'tornseglare')[Math.floor(t / 9) % 4]
    o.kamera = nara && f ? { x: f.p.x + 0.8, y: f.p.y + 0.5, z: f.p.z + 0.8, foljd: true } : { x: -46, y: 9, z: 24, foljd: false }
    const p0 = performance.now(); F.uppdatera(1 / 30, t, o); ms += performance.now() - p0; n++
    const T = tri[nara ? 'nara' : 'langt'], b = nat.geometry.drawRange.count / 3; T[0] = Math.max(T[0], b); T[1] += b / (45 * 30); if (b !== forra) byten++; forra = b
  }
  prov(`${lage} ${kval}: trianglarna håller sig under taket`, Math.max(tri.nara[0], tri.langt[0]) <= TAK[kval], `nära högst ${tri.nara[0]} (snitt ${Math.round(tri.nara[1])}), på håll högst ${tri.langt[0]} (snitt ${Math.round(tri.langt[1])}), ${F.grupp.children.length} nät, ${(ms / n).toFixed(3)} ms per bild med ritningen`)
  F.kasta()
}
console.log(fel ? `${fel} fel` : 'allt gick bra'); await server.close(); process.exit(fel ? 1 : 0)
