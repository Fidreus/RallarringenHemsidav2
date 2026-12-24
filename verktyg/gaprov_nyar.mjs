// Nyårsdelen av gaprov.mjs: kameran mot himlen, vid tolvslaget, hos grannarna, framför katterna i fönstren och bakom nissarna som busar.
// Figurerna är låtsade, men tablån, himlen och hela styrningen är de riktiga. Klockan är provets egen.
const G = Math.PI / 180, varv = (v) => Math.atan2(Math.sin(v), Math.cos(v)), cet = (s) => Date.parse(`${s}+01:00`)

export default async function nyarsprov({ server, ny, ok, g, husytor, inne, karta, Vector3, hojd, ingen, B, H }) {
  const visa = process.env.VISA ? console.log : () => {}, las = (f) => server.ssrLoadModule(f)
  const { tabla } = await las('/src/varld/nyar/tabla.ts'), { klocka } = await las('/src/varld/nyar/klocka.ts'), { skapaHimlen, utkik } = await las('/src/varld/nyar/himlen.ts'), { FEST, AVFYRNING } = await las('/src/varld/nyar/platser.ts')
  const { UTSIKTER } = await las('/src/app/titta/himmel.ts'), { underTak, iKrona } = await las('/src/app/titta/hinder.ts'), { fonsterplatser, skapaFalt } = await las('/src/varld/liv/vagar.ts'), { MathUtils, PerspectiveCamera } = await las('three/webgpu')
  // Samma slump varje gång, så att ett fel går att se om. FRO=7 ger en annan kväll
  let fro = (Number(process.env.FRO ?? 1) * 2654435761) >>> 0
  Math.random = () => { fro = (fro + 0x6d2b79f5) >>> 0; let t = Math.imul(fro ^ (fro >>> 15), 1 | fro); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
  const dt = 1 / 30, rikt = new Vector3(), m = new Vector3()
  let nu = 0
  const stall = (tid) => { nu = cet(tid); klocka.skift = nu - Date.now() }

  /** En liten värld: himlen, grannarna, en nisse, en katt i ett fönster och en på gatan. */
  function varld(q, o = {}) {
    const himlen = skapaHimlen(() => q.t.prov.nyar)
    const f = (id, x, z, over, hojden, intresse, mer = {}) => ({ id, namn: id, hojd: hojden, plats: { x, y: hojd(x, z) + over, z, yaw: 0 }, finns: () => true, gor: () => id, intresse: () => intresse, ...mer })
    const liv = {
      himlen, firare: f('firare', FEST.x, FEST.z, 1, 1.8, 0.8), nisse: f('nisse', -20, -14, 0.38, 0.75, 0.5, { bus: false, upptagen() { return this.bus }, vidFonster: () => null }), sigge: f('sigge', -30, 27, 0.2, 0.42, 0.4),
      foljd: null, foljer(id) { liv.foljd = id }, tomte: { kom() { liv.ropad = true } }
    }
    liv.foljbara = [liv.sigge, liv.nisse, ...(o.utan ? [] : [liv.firare]), himlen]
    q.t.prov.liv = liv
    return liv
  }
  /** Ett steg som världen gör det: tablån, livet, kameran. */
  const steg = (q, liv, d = dt) => { nu += d * 1000; klocka.skift = nu - Date.now(); tabla.stega(d); liv.himlen.uppdatera(d); q.t.uppdatera(d); q.kam.updateMatrixWorld() }
  const kor = (q, liv, sek, se = () => {}) => { for (let i = 0; i < Math.round(sek / dt); i++) { steg(q, liv); se(i * dt) } }
  /** Var i bilden en punkt hamnar: -1 till 1 åt varje håll, null bakom kameran. */
  const bild = (q, x, y, z) => { q.kam.updateMatrixWorld(); q.kam.updateProjectionMatrix(); q.kam.getWorldDirection(rikt); if (m.set(x, y, z).sub(q.kam.position).dot(rikt) <= 0) return null; m.set(x, y, z).project(q.kam); return [m.x, m.y] }
  const iBild = (q, x, y, z, kant = 1) => { const p = bild(q, x, y, z); return !!p && Math.abs(p[0]) < kant && Math.abs(p[1]) < kant }
  const lutning = (q) => Math.asin(q.kam.getWorldDirection(rikt).y) / G
  /** Horisontens plats i bilden, 0 = underkanten, 1 = överkanten. */
  const horisont = (q) => 0.5 - Math.tan(lutning(q) * G) / Math.tan((q.kam.fov * G) / 2) / 2
  const inomhus = (p) => p.y - hojd(p.x, p.z) < 2.4 && husytor.some((h) => inne(h, p.x, p.z))
  /** Mäter hur mjukt kameran rör sig: största farten, hur mycket den ändras från en bild till nästa, och hur fort blicken vrids. */
  const matare = (q) => {
    const p = q.kam.position.clone(), d = q.kam.getWorldDirection(new Vector3()), e = new Vector3(), r = { fart: 0, ryck: 0, vrid: 0, vridryck: 0 }
    let f0 = null, v0 = null
    return Object.assign(r, { mat() { const f = p.distanceTo(q.kam.position) / dt, v = q.kam.getWorldDirection(e).angleTo(d) / dt / G; if (f0 !== null) { r.ryck = Math.max(r.ryck, Math.abs(f - f0)); r.vridryck = Math.max(r.vridryck, Math.abs(v - v0)) } r.fart = Math.max(r.fart, f); r.vrid = Math.max(r.vrid, v); r.nu = f; (r.spar ??= []).push([q.kam.position.x, q.kam.position.y, q.kam.position.z].map((a) => a.toFixed(1)).join()); f0 = f; v0 = v; p.copy(q.kam.position); d.copy(e) } })
  }

  // Huset som visas när nyår kommer eller går: 64 ses då från ett annat håll, de andra står stilla ----------------------------
  for (const nr of [64, 40]) {
    const q = await ny(null, nr), liv = varld(q), fran = q.kam.position.clone()
    q.t.prov.nyar = false; kor(q, liv, 8)
    const flytt = q.kam.position.distanceTo(fran)
    ok(nr === 64 ? flytt > 3 : flytt < 0.3, `kameran vid ${nr} flyttade sig ${flytt.toFixed(1)} m när nyår tog slut`)
    q.t.prov.nyar = true; kor(q, liv, 8)
    ok(q.kam.position.distanceTo(fran) < 0.3, `kameran vid ${nr} kom inte tillbaka: ${q.kam.position.distanceTo(fran).toFixed(1)} m ifrån`)
    // Den som själv har tagit över kameran får stå kvar
    q.pek('pointerdown', 800, 450); q.pek('pointermove', 900, 450); q.pek('pointerup', 900, 450, 400); kor(q, liv, 1)
    const har = q.kam.position.clone(); q.t.prov.nyar = false; kor(q, liv, 4)
    ok(q.kam.position.distanceTo(har) < 0.3, `kameran vid ${nr} flyttades fast besökaren hade tagit över`)
  }

  // Himlen som något att titta på ------------------------------------------------------------------------------------------
  {
    stall('2026-12-31T21:00:00')
    const h = skapaHimlen(() => true), p0 = { ...h.plats }
    let fort = 0, ryck = 0, minst = 1, mest = 0, f0 = [0, 0, 0], traff = 0, lyser = 0
    for (let i = 0; i < 30 * 600; i++) {
      nu += dt * 1000; klocka.skift = nu - Date.now(); tabla.stega(dt); h.uppdatera(dt)
      const f = ['x', 'y', 'z'].map((a) => (h.plats[a] - p0[a]) / dt); Object.assign(p0, h.plats)
      fort = Math.max(fort, Math.hypot(...f)); ryck = Math.max(ryck, Math.hypot(...f.map((v, j) => v - f0[j]))); f0 = f
      const s = h.intresse(); minst = Math.min(minst, s); mest = Math.max(mest, s)
      // Smäller det på flera håll samtidigt räcker det att punkten är vid ett av dem. Det som är andra sidan stan räknas inte
      const l = Math.min(...tabla.igang.map((b) => { const s = tabla.tid - b.start - b.stig; return b.nr && s > 0 && s < b.langd * 0.7 && b.my > 25 && Math.hypot(b.mx + 20, b.mz) < 260 ? Math.hypot(b.mx - h.plats.x, b.mz - h.plats.z) : Infinity }))
      if (l < Infinity) { lyser++; if (l < 60) traff++ }
    }
    visa(`himlen: högst ${fort.toFixed(0)} m/s, ryck ${ryck.toFixed(1)}, intresse ${minst.toFixed(2)} till ${mest.toFixed(2)}, nära det som lyser ${((traff / lyser) * 100).toFixed(0)} % av tiden`)
    ok(fort < 62 && ryck < 6, `punkten i himlen far ${fort.toFixed(0)} m/s och rycker ${ryck.toFixed(1)}`)
    ok(minst < 0.42 && mest > 0.6 && mest <= 1, `intresset för himlen går från ${minst.toFixed(2)} till ${mest.toFixed(2)}`)
    ok(traff > lyser * 0.55, `punkten är nära det som lyser bara ${((traff / lyser) * 100).toFixed(0)} % av tiden`)
    stall('2026-12-31T23:59:58'); for (let i = 0; i < 240; i++) { nu += dt * 1000; klocka.skift = nu - Date.now(); tabla.stega(dt); h.uppdatera(dt) }
    ok(h.intresse() === 1, `intresset vid tolvslaget är ${h.intresse()}`)
    // Den som tittar upp behöver inte vänta länge på nästa raket, och den går upp där man tittar
    stall('2026-12-30T17:00:00'); for (const q of tabla.igang) q.nr = 0
    let tomt = 0, langst = 0
    for (let i = 0; i < 30 * 240; i++) {
      Object.assign(utkik, { kvar: 0.5, x: -14, z: 5, yaw: 222 * G, halv: 0.37 })
      nu += dt * 1000; klocka.skift = nu - Date.now(); tabla.stega(dt); h.uppdatera(dt)
      const syns = tabla.igang.some((q) => q.nr && Math.abs(varv(Math.atan2(q.mx + 14, q.mz - 5) - 222 * G)) < 24 * G)
      tomt = syns ? 0 : tomt + dt; langst = Math.max(langst, tomt)
    }
    visa(`tomt framför den som tittar i högst ${langst.toFixed(1)} s`)
    ok(langst < 8, `den som tittar mot himlen får vänta ${langst.toFixed(1)} s på en raket`)
    utkik.kvar = 0
  }
  for (const { fran: [x, over, z], yaw } of UTSIKTER) {
    const p = new Vector3(x, hojd(x, z) + over, z)
    ok(over >= 3 && over <= 10 && !underTak(p, 1) && !iKrona(p.x, p.y, p.z) && !inomhus(p), `utsikten vid ${x},${z} är inne i något`)
    // Inget tak rakt fram som är högre än kameran, och ingen trädkrona inom tio meter
    for (const v of [-18, -9, 0, 9, 18]) for (let l = 1; l < 11; l++) { const q = new Vector3(x + Math.sin((yaw + v) * G) * l, p.y + l * 0.1, z + Math.cos((yaw + v) * G) * l); ok(!underTak(q, 0.05) && !iKrona(q.x, q.y, q.z), `utsikten vid ${x},${z} har något ${l} m framför sig`) }
  }

  // Och mitt i bilden är himlen fri: ingen krona där det smäller, varken på en bred eller en hög skärm
  const kronor = (k, x1, y0, y1) => { let n = 0, alla = 0; const d = new Vector3(); for (let i = -4; i < 5; i++) for (let j = 0; j < 7; j++) { alla++; d.set((x1 * i) / 4, y0 + ((y1 - y0) * j) / 6, 0.5).unproject(k).sub(k.position).normalize(); for (let l = 1; l < 45; l += 0.8) if (iKrona(k.position.x + d.x * l, k.position.y + d.y * l, k.position.z + d.z * l)) { n++; break } } return n / alla }
  for (const { fran: [x, over, z], yaw } of UTSIKTER) for (const [form, fov] of [[2.1, 62], [0.6, 76]]) {
    const k = new PerspectiveCamera(fov, form, 0.1, 500), lut = Math.atan(0.5 * Math.tan((fov * G) / 2))
    k.position.set(x, hojd(x, z) + over, z); k.lookAt(x + Math.sin(yaw * G) * Math.cos(lut), k.position.y + Math.sin(lut), z + Math.cos(yaw * G) * Math.cos(lut)); k.updateMatrixWorld()
    const n = kronor(k, 0.4, -0.3, 0.95); ok(n < 0.12, `utsikten vid ${x},${z}: ${(n * 100).toFixed(0)} % av mitten är trädkrona (form ${form})`)
  }

  // Livet på gatan under en kväll ---------------------------------------------------------------------------------------------
  for (const form of [B / H, 0.5]) {
    stall('2026-12-31T21:30:00')
    const q = await ny('livet'), liv = varld(q), tid = {}, sm = {}
    q.kam.aspect = form; q.kam.updateProjectionMatrix()
    let forra = null, sedan = 0, byten = 0, smallar = 0, sedda = 0, nr = tabla.smallar.at(-1)?.nr ?? 0, fel = 0, tomt = 0
    const stopp = [] // ett tal för varje gång himlen visas: antal smällar i bild, och längsta tiden utan någon
    const mt = matare(q)
    kor(q, liv, 420, () => {
      mt.mat()
      if (liv.foljd !== forra) { forra = liv.foljd; sedan = 0; byten++ } else sedan += dt
      tid[forra] = (tid[forra] ?? 0) + dt
      const p = q.kam.position, over = p.y - hojd(p.x, p.z)
      if (inomhus(p)) fel++
      if (forra === 'himlen' && sedan === 0) { stopp.push({ sedda: 0, tomt: 0, sek: 0 }); tomt = 0 }
      if (forra === 'himlen') {
        const a = stopp.at(-1)
        a.sek += dt
        const lyser = tabla.igang.some((b) => { const s = tabla.tid - b.start - b.stig; return b.nr && s > 0 && s < b.langd && iBild(q, b.mx, b.my, b.mz) })
        tomt = lyser ? 0 : tomt + dt; a.tomt = Math.max(a.tomt, tomt)
      }
      if (sedan < 4.2) return
      const s = (sm[forra] ??= { over: [99, 0], bort: [99, 0], hor: [9, -9], vrid: 0, fov: 0 }), f = liv.foljbara.find((a) => a.id === forra), lag = (a, v) => { a[0] = Math.min(a[0], v); a[1] = Math.max(a[1], v) }
      lag(s.over, over); lag(s.hor, horisont(q)); if (f) lag(s.bort, Math.hypot(f.plats.x - p.x, f.plats.z - p.z))
      if (forra === 'himlen') { const k = tabla.smallar.at(-1); if (k && k.nr !== nr) { nr = k.nr; smallar++; if (iBild(q, k.x, k.y, k.z)) { sedda++; stopp.at(-1).sedda++ } } }
    })
    const skriv = Object.entries(sm).map(([id, s]) => `${id} ${tid[id].toFixed(0)} s, ${s.over.map((v) => v.toFixed(1)).join('-')} m över, horisonten ${s.hor.map((v) => v.toFixed(2)).join('-')}${id === 'himlen' ? '' : `, ${s.bort.map((v) => v.toFixed(1)).join('-')} m bort`}`).join('\n  ')
    visa(`livet på nyår, form ${form.toFixed(2)}: ${byten} byten på sju minuter, ryck ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(1)}°/s på en bild, ${sedda} av ${smallar} smällar i bild, vid varje stopp ${stopp.map((a) => `${a.sedda} (tomt ${a.tomt.toFixed(0)} av ${a.sek.toFixed(0)} s)`).join(', ')}\n  ${skriv}`)
    ok(!fel, `kameran är inne i ett hus i ${fel} bilder under livet på nyår`)
    ok(tid.himlen > 60 && tid.himlen < 230 && tid.firare > 30 && tid.sigge > 15 && tid.nisse > 15, `livet på nyår fördelas ${JSON.stringify(tid)}`)
    ok(sm.himlen.over[0] > 3 && sm.himlen.over[1] < 11, `himlen visas från ${sm.himlen.over} m`)
    ok(sm.himlen.hor[0] > 0.12 && sm.himlen.hor[1] < 0.34, `horisonten ligger på ${sm.himlen.hor} när himlen visas`)
    ok(sm.firare.bort[0] > 5.5 && sm.firare.bort[1] < 11, `grannarna visas från ${sm.firare.bort} m`)
    // Det som smäller bakom ryggen får vara, men i bilden ska det hända något varje gång, och aldrig vara tomt länge
    for (const a of stopp) if (a.sek > 15) ok(a.sedda > 1 && a.tomt < 8.5, `himlen visas i ${a.sek.toFixed(0)} s med ${a.sedda} smällar i bild, tom i ${a.tomt.toFixed(0)} s`)
    ok(mt.ryck < 9 && mt.vridryck < 40, `livet på nyår rycker ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(0)}°/s på en bild`)
    q.t.stoppa()
  }

  // Åkturerna: den över hela gatan är det första man ser, och då ska det smälla i bilden direkt och sedan då och då, men inte utan uppehåll
  for (const vy of ['hela', 'langs', 'taken', 'granen']) for (const form of vy === 'hela' ? [B / H, 0.5] : [B / H]) {
    stall('2026-12-31T21:30:00')
    const q = await ny(vy), liv = varld(q)
    q.kam.aspect = form; q.kam.updateProjectionMatrix()
    const raknade = new Set(tabla.smallar.map((k) => k.nr))
    let sedda = 0, forst = null, tomt = 0, langst = 0
    kor(q, liv, 90, (t) => {
      tomt += dt
      for (const k of tabla.smallar) if (!raknade.has(k.nr)) { raknade.add(k.nr); if (iBild(q, k.x, k.y, k.z)) { sedda++; forst ??= t; tomt = 0 } }
      langst = Math.max(langst, tomt)
    })
    visa(`åkturen ${vy} (${form.toFixed(2)}): ${sedda} smällar i bild på 90 s, den första efter ${forst?.toFixed(1)} s, som längst ${langst.toFixed(0)} s emellan`)
    ok(forst !== null && forst < (vy === 'hela' ? 6 : 15), `åkturen ${vy}, form ${form.toFixed(2)}: det dröjer ${forst?.toFixed(0)} s innan något smäller i bild`)
    ok(sedda >= 8 && langst < 25, `åkturen ${vy}, form ${form.toFixed(2)}: ${sedda} smällar i bild på 90 s, som längst ${langst.toFixed(0)} s emellan`)
    q.t.stoppa()
  }

  // Tolvslaget ------------------------------------------------------------------------------------------------------------------
  const TOLV = '2026-12-31T23:59:40'
  for (const vy of ['hela', 'livet', 'langs', 'taken', 'granen']) for (const form of vy === 'hela' ? [B / H, 0.5] : [B / H]) {
    stall('2026-12-31T23:59:10')
    const q = await ny(vy), liv = varld(q), mt = matare(q)
    q.kam.aspect = form
    kor(q, liv, 40, () => mt.mat()) // 23.59.50: nedräkningen börjar
    kor(q, liv, 6.5, () => mt.mat())
    const nara = q.kam.position.distanceTo(new Vector3(FEST.x, 1, FEST.z)), folk = iBild(q, FEST.x, 1, FEST.z, 0.95)
    ok(liv.foljd === 'himlen' && nara < 20 && folk, `${vy}: tre sekunder före tolvslaget är kameran ${nara.toFixed(0)} m från grannarna, i bild: ${folk}`)
    // Sällskapet står i en ring: från ena sidan till den andra ska de synas fritt, både när det räknas ner och när det smäller
    const sikt = () => { const p = q.kam.position, l = Math.hypot(FEST.x - p.x, FEST.z - p.z), sx = (FEST.z - p.z) / l, sz = (p.x - FEST.x) / l; let n = 0; for (const s of [-4, -2.7, -1.3, 0, 1.3, 2.7, 4]) { const x = FEST.x + sx * s, z = FEST.z + sz * s; if (g.fri(x, hojd(x, z) + 1.3, z, p.x, p.y, p.z, true) === 1 && !g.stolpe(x, hojd(x, z) + 1.3, z, p.x, p.y, p.z, false)) n++ } return n }
    const syns = [sikt()], gren = []
    q.kam.updateMatrixWorld(); q.kam.updateProjectionMatrix(); gren.push(kronor(q.kam, form < 1 ? 0.8 : 0.35, 0.15, 0.95))
    let smallar = 0, sedda = 0, nr = tabla.smallar.at(-1)?.nr ?? 0, grannar = 0, trangt = 0, prov = 0, hem = q.kam.position.clone(), langst = 0
    kor(q, liv, 61, (t) => {
      mt.mat()
      for (const k of tabla.smallar) if (k.nr > nr && k.fran === 'tolvslag' && Math.hypot(k.x - AVFYRNING.x, k.z - AVFYRNING.z) < 60) { nr = k.nr; smallar++; if (iBild(q, k.x, k.y, k.z, 1.1)) sedda++ }
      prov++; if (iBild(q, FEST.x, 1, FEST.z)) grannar++
      if (underTak(q.kam.position, 0.7) || iKrona(...q.kam.position.toArray())) trangt++
      if (t > 18 && syns.length < 2) { syns.push(sikt()); q.kam.updateMatrixWorld(); gren.push(kronor(q.kam, form < 1 ? 0.8 : 0.35, 0.15, 0.95)) }
      if (t > 18 && t < 60) { if (hem.t !== 1) { hem.copy(q.kam.position); hem.t = 1 } langst = Math.max(langst, hem.distanceTo(q.kam.position)) }
    })
    visa(`tolvslaget från ${vy} (${form.toFixed(2)}): ${sedda} av ${smallar} stora smällar i bild, grannarna i bild ${((grannar / prov) * 100).toFixed(0)} %, ryck ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(1)}°/s, glider ${langst.toFixed(1)} m`)
    ok(sedda > smallar * 0.75, `${vy}, form ${form.toFixed(2)}: bara ${sedda} av ${smallar} av de stora smällarna är i bild`)
    visa(`  grannar fritt ${syns.join(' och ')} av 7, kronor bakom siffrorna ${gren.map((v) => `${(v * 100).toFixed(0)} %`).join(' och ')}`)
    ok(Math.min(...syns) >= 6, `${vy}, form ${form.toFixed(2)}: något står framför grannarna vid tolvslaget, fritt ${syns.join(' och ')} av 7`)
    ok(Math.max(...gren) < 0.35, `${vy}, form ${form.toFixed(2)}: ${gren.map((v) => (v * 100).toFixed(0)).join(' och ')} % av himlen bakom siffrorna är trädkrona`)
    ok(grannar === prov, `${vy}: grannarna är i bild ${grannar} av ${prov} gånger under första minuten`)
    ok(!trangt, `${vy}: kameran går för nära ett tak eller genom en krona i ${trangt} bilder vid tolvslaget`)
    ok(langst < 2, `${vy}: kameran far ${langst.toFixed(1)} m när den skulle stanna`)
    ok(mt.ryck < 9 && mt.vridryck < 40, `${vy}: kameran rycker ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(0)}°/s vid tolvslaget`)
    // Efter den första minuten går åkturen vidare, eller så letar kameran upp något annat
    const sett = new Set()
    let vag = 0
    kor(q, liv, 90, () => { mt.mat(); sett.add(liv.foljd); vag = Math.max(vag, q.kam.position.distanceTo(hem)) }) // åkturen runt granen kommer tillbaka nära platsen, så det längsta avståndet räknas
    if (vy === 'livet') { visa(`  sedan: ${[...sett].join(', ')}`); ok(sett.has('firare') && sett.has('himlen') && sett.size > 2, `efter tolvslaget visar livet på gatan bara ${[...sett]}`) }
    else ok(liv.foljd === null && vag > 10 && mt.ryck < 9 && q.lag.at(-1) === 'tur', `${vy}: åkturen går inte vidare efter tolvslaget (${liv.foljd}, ${vag.toFixed(0)} m, ryck ${mt.ryck.toFixed(1)})`)
    q.t.stoppa()
  }
  // Den som styr själv, går, följer någon eller tittar på ett hus får vara i fred
  for (const [namn, gor] of [['fri', (q) => { q.pek('pointerdown', 800, 400); q.pek('pointermove', 840, 400, 16); q.pek('pointerup', 840, 400, 500) }], ['gar', (q) => q.t.gaPaGatan({ x: -30, z: 27, yaw: 3 })], ['folj', (q) => q.t.folj('sigge')], ['fri', (q) => q.t.gaTill(null, 40)]]) {
    stall(TOLV)
    const q = await ny('hela'), liv = varld(q)
    kor(q, liv, 0.5); gor(q); kor(q, liv, 20)
    ok(q.lag.at(-1) === namn && (namn === 'folj' ? liv.foljd === 'sigge' : liv.foljd === null), `tolvslaget tar kameran från den som är i läget ${namn} (${q.lag.at(-1)}, ${liv.foljd})`)
    q.t.stoppa()
  }
  {
    // Tar man över mitt i, får man behålla kameran. Den hoppar inte, och man kan titta upp. "Livet på gatan" tar en tillbaka
    stall(TOLV)
    const q = await ny('livet'), liv = varld(q)
    kor(q, liv, 34)
    const a = q.kam.position.clone(), l0 = lutning(q); q.pek('pointerdown', 800, 400); kor(q, liv, 0.2)
    ok(q.lag.at(-1) === 'fri' && a.distanceTo(q.kam.position) < 0.3 && Math.abs(lutning(q) - l0) < 1, `kameran hoppar ${a.distanceTo(q.kam.position).toFixed(1)} m och ${(lutning(q) - l0).toFixed(0)}° när man tar över vid tolvslaget`)
    const mt = matare(q); mt.mat(); kor(q, liv, 3, () => mt.mat()); ok(mt.fart < 1 && mt.vrid < 3, `kameran far ${mt.fart.toFixed(1)} m/s och vrids ${mt.vrid.toFixed(0)}°/s när man just tagit över`)
    for (let i = 1; i < 30; i++) { q.pek('pointermove', 800, 400 - i * 9, i * 16); steg(q, liv, 1 / 60) } q.pek('pointerup', 800, 140, 600); kor(q, liv, 1)
    ok(q.lag.at(-1) === 'fri' && lutning(q) > 30, `det går bara att titta ${lutning(q).toFixed(0)}° upp`)
    q.t.gaTill('livet'); kor(q, liv, 5); ok(liv.foljd === 'himlen' && iBild(q, FEST.x, 1, FEST.z), `livet på gatan går inte tillbaka till tolvslaget (${liv.foljd})`)
    q.t.gaTill('langs'); kor(q, liv, 4); ok(liv.foljd === null, 'den som väljer Längs gatan under tolvslaget får det inte')
    q.t.stoppa()
  }
  {
    // Reprisen: knappen räknar ner och kameran flyger dit. Avbryts den går åkturen vidare
    stall('2026-12-30T18:00:00')
    const q = await ny('hela'), liv = varld(q)
    kor(q, liv, 1); tabla.repris(); kor(q, liv, 9); ok(liv.foljd === 'himlen', 'reprisen flyttar inte kameran')
    tabla.stoppaRepris(); kor(q, liv, 6); ok(liv.foljd === null && q.over() > 25, `kameran står kvar när reprisen avbryts (${q.over().toFixed(0)} m)`)
    q.t.stoppa()
  }

  // Den som följer fyrverkerierna ------------------------------------------------------------------------------------------------
  {
    stall('2026-12-31T22:00:00')
    const q = await ny('hela'), liv = varld(q), mt = matare(q)
    kor(q, liv, 1); q.t.folj('himlen'); kor(q, liv, 8)
    ok(q.lag.at(-1) === 'folj' && horisont(q) > 0.12 && horisont(q) < 0.34 && q.over() > 3 && q.over() < 11, `himlen följs från ${q.over().toFixed(1)} m, horisonten ligger på ${horisont(q).toFixed(2)}`)
    mt.mat(); mt.fart = mt.vrid = 0; kor(q, liv, 40, () => mt.mat())
    ok(mt.fart < 0.6 && mt.vrid < 13, `kameran mot himlen rör sig ${mt.fart.toFixed(1)} m/s och vrids ${mt.vrid.toFixed(0)}°/s av sig själv`)
    const a = q.kam.position.clone(), yaw = () => Math.atan2(q.kam.getWorldDirection(rikt).x, rikt.z), y0 = yaw(), p0 = bild(q, -29, 60, -21)
    q.pek('pointerdown', 400, 400); for (let i = 1; i < 25; i++) { q.pek('pointermove', 400 + i * 20, 400 + i * 6, i * 16); steg(q, liv, 1 / 60) } q.pek('pointerup', 880, 544, 500); kor(q, liv, 1)
    const vred = varv(yaw() - y0) / G, upp = lutning(q)
    ok(vred > 15 && a.distanceTo(q.kam.position) < 0.4, `ett drag åt höger vrider blicken ${vred.toFixed(0)}° åt vänster och flyttar kameran ${a.distanceTo(q.kam.position).toFixed(1)} m`)
    ok(upp > 24, `ett drag neråt lyfter blicken till ${upp.toFixed(0)}°`)
    const y1 = yaw(); kor(q, liv, 8); ok(Math.abs(varv(yaw() - y1)) < 45 * G && Math.abs(lutning(q) - upp) < 8, 'blicken stannar inte där besökaren vred den')
    const f0 = q.kam.fov; for (let i = 0; i < 6; i++) { q.hjul(-120); steg(q, liv, 1 / 60) } kor(q, liv, 0.5); ok(q.kam.fov < f0 * 0.85, `hjulet zoomar från ${f0.toFixed(0)} till ${q.kam.fov.toFixed(0)}`)
    // Byter man till jul finns himlen inte längre: kameran stannar, och blicken går mjukt ner till det vanliga
    q.t.prov.nyar = false; const m2 = matare(q); m2.mat(); kor(q, liv, 4, () => m2.mat())
    ok(q.lag.at(-1) === 'fri' && m2.vridryck < 30 && lutning(q) < 13, `från nyår till jul rycker blicken ${m2.vridryck.toFixed(0)}°/s och ligger sedan på ${lutning(q).toFixed(0)}°`)
    q.t.stoppa()
  }

  // Katterna i fönstren -----------------------------------------------------------------------------------------------------------
  {
    const rutor = fonsterplatser(skapaFalt('jul')).filter((f) => (f.nr === 12 || f.nr === 66) && f.kant > 0.4), tal = { folj: 0, smyg: 0, langst: 0, trangt: [] }
    for (const w of rutor) {
      const s = Math.sin(w.yaw), c = Math.cos(w.yaw), ut = varv(w.yaw + Math.PI), x = w.x + s * 0.85, z = w.z + c * 0.85, x0 = w.x - s * 2.5, z0 = w.z - c * 2.5, y = hojd(w.x, w.z) + w.kant + 0.2
      const rad = `katten i fönstret på ${w.nr} vid ${w.x.toFixed(1)},${w.z.toFixed(1)}`, syns = (q) => { const p = q.kam.position, fel = Math.abs(varv(Math.atan2(p.x - x, p.z - z) - ut)) / G, l = Math.hypot(p.x - x, p.z - z), o = [w.x + s * 0.2, w.z + c * 0.2]; tal.langst = Math.max(tal.langst, l); return { fel, l, fri: g.fri(o[0], y, o[1], p.x, p.y, p.z), ute: !inomhus(p) && !underTak(p, 0.05), mitt: iBild(q, x, y, z, 0.6) } }
      const bra = (r) => r.fel < 52 && r.l > 1.4 && r.l < 6.5 && r.fri > 0.85 && r.ute && r.mitt, skriv = (r) => `${r.fel.toFixed(0)}° från rutan, ${r.l.toFixed(1)} m bort, fritt ${r.fri.toFixed(2)}, ute ${r.ute}, i bild ${r.mitt}`
      for (const hur of ['folj', 'smyg']) {
        stall('2026-12-30T18:00:00')
        const q = await ny('hela'), liv = varld(q, { utan: true }), katt = liv.sigge
        // Först ute framför huset, sedan springer den hem och sitter innanför rutan
        let inomhusNu = false
        Object.assign(katt, { utat: () => (inomhusNu ? ut : null), intresse: () => 1 }); Object.assign(katt.plats, { x: x0, z: z0, y: hojd(x0, z0) + 0.2, yaw: w.yaw })
        liv.foljbara = hur === 'smyg' ? [katt] : liv.foljbara
        if (hur === 'folj') q.t.folj('sigge'); else q.t.gaTill('livet')
        kor(q, liv, 7)
        inomhusNu = true; Object.assign(katt.plats, { x, y, z, yaw: ut })
        const mt = matare(q)
        let inne_ = 0
        kor(q, liv, 7, () => { mt.mat(); if (inomhus(q.kam.position)) inne_++ })
        const r = syns(q); tal[hur]++
        if (!bra(r)) tal.trangt.push(`${hur}: ${rad}: ${skriv(r)}`)
        if (process.env.FELSOK && (inne_ || mt.ryck > 6)) console.log(hur, rad, 'ut', (ut / G).toFixed(0), inne_, mt.ryck.toFixed(1), mt.spar.slice(0, 90).filter((_, i) => i % 3 === 0).join(' '))
        ok(!inne_, `${hur}: kameran är inne i huset i ${inne_} bilder när ${rad} går in`)
        ok(mt.ryck < 6, `${hur}: kameran rycker ${mt.ryck.toFixed(1)} m/s när ${rad} går in`)
        if (hur === 'folj') {
          // Besökaren kan vrida, men inte in genom väggen
          q.pek('pointerdown', 300, 400); for (let i = 1; i < 40; i++) { q.pek('pointermove', 300 + i * 30, 400, i * 16); steg(q, liv, 1 / 60) } q.pek('pointerup', 1470, 400, 700)
          let fel = 0, var_ = ''; kor(q, liv, 3, () => { if (inomhus(q.kam.position)) { fel++; var_ += `${q.kam.position.toArray().map((a) => a.toFixed(1))} ` } }); ok(!fel && syns(q).fel < 60, `${rad}: man kan vrida kameran in genom väggen (${syns(q).fel.toFixed(0)}°, ${var_})`)
          inomhusNu = false; Object.assign(katt.plats, { x: x0, z: z0, y: hojd(x0, z0) + 0.2 }); kor(q, liv, 6); ok(Math.hypot(q.kam.position.x - x0, q.kam.position.z - z0) < 3.2 && !inomhus(q.kam.position), `${rad}: kameran följer inte med ut igen`)
        }
        q.t.stoppa()
      }
    }
    visa(`katter i fönster: ${rutor.length} fönster på 12 och 66, som längst ${tal.langst.toFixed(1)} m bort, ${tal.trangt.length} dåliga platser\n  ${tal.trangt.join('\n  ')}`)
    ok(rutor.length > 5 && !tal.trangt.length, `katten i fönstret syns inte: ${tal.trangt.slice(0, 4).join(' | ')}`)
  }

  // Nissen som busar ---------------------------------------------------------------------------------------------------------------
  // En nisse sätter ner en raket, tänder den, springer och gömmer sig, och raketen far trettio meter rakt upp. Allt ska synas, och sedan nissen igen
  for (const hur of ['smyg', 'folj']) for (const form of [B / H, 0.5]) {
    stall('2026-12-30T18:00:00')
    const q = await ny('hela'), liv = varld(q, { utan: true }), n = liv.nisse
    q.kam.aspect = form
    liv.foljbara = [n, liv.sigge, liv.himlen]; n.intresse = () => 1; liv.sigge.intresse = () => 0.6
    if (hur === 'smyg') q.t.gaTill('livet'); else q.t.folj('nisse')
    // Buset börjar när kameran har landat hos nissen
    kor(q, liv, 3)
    for (let i = 0; i < 80; i++) { const fore = q.kam.position.clone(); kor(q, liv, 0.25); if (liv.foljd === 'nisse' && fore.distanceTo(q.kam.position) < 0.05) break }
    const vanligt = Math.hypot(q.kam.position.x - n.plats.x, q.kam.position.z - n.plats.z), mt = matare(q), { x, z } = n.plats, y = n.plats.y, X = x + 0.37, bort = 5.2
    const vem = { x, z }, b = { sort: 'raket', lag: null, vem, offer: null, x: X, z, sta: { x, z }, hand: [x, 0, z], fas: 'satter', t: 0, nar: 0, stubin: 3.4, extra: 0, prylar: [], undan: new Map([[vem, { x: x - bort, z }]]), rikt: 0, bana: null, rak: true, syn: { x: X, y: hojd(X, z) + 0.4, z } }
    n.bus = true; n.buset = () => b
    const sedd = {}, gick = []
    for (const [fas, sek] of [['satter', 0.9], ['tander', 1.2], ['stubin', 3.4], ['flyger', 1.9], ['jubel', 4.5]]) {
      b.fas = fas
      kor(q, liv, sek, (t) => {
        b.t = t; mt.mat()
        if (fas === 'stubin') vem.x = n.plats.x = x - bort * Math.min(1, Math.max(0, t - 0.3) / 1.6)
        if (fas === 'flyger') b.syn.y = hojd(X, z) + 0.4 + 30 * (t / sek) ** 0.7
        const s = (sedd[fas] ??= { plats: 0, vem: 0, syn: 0, n: 0 }); s.n++
        if (iBild(q, X, hojd(X, z) + 0.3, z)) s.plats++; if (iBild(q, n.plats.x, y, z)) s.vem++; if (iBild(q, b.syn.x, b.syn.y, b.syn.z)) s.syn++
        if (fas === 'flyger' && t > sek - 0.35) { s.sist = (s.sist ?? 0) + (iBild(q, b.syn.x, b.syn.y, b.syn.z) ? 1 : 0); s.sista = (s.sista ?? 0) + 1 }
        gick.push(liv.foljd)
        if (fas === 'jubel' && t < 0.05) s.small = iBild(q, b.syn.x, b.syn.y, b.syn.z)
      })
    }
    const del = (fas, vad) => sedd[fas][vad] / sedd[fas].n, slut = iBild(q, n.plats.x, y, z), skriv = Object.entries(sedd).map(([fas, s]) => `${fas} plats ${s.plats}, nissen ${s.vem}, raketen ${s.syn} av ${s.n}`).join('; ')
    visa(`nissen busar (${hur}, ${form.toFixed(2)}): ${vanligt.toFixed(1)} m bort, ryck ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(1)}°/s, ${skriv}`)
    ok(gick.every((id) => id === 'nisse'), `${hur}, form ${form.toFixed(2)}: kameran åker från nissen innan det har smällt`)
    ok(del('satter', 'vem') > 0.8 && del('tander', 'vem') > 0.95 && del('tander', 'plats') > 0.95 && del('stubin', 'plats') > 0.95, `${hur}, form ${form.toFixed(2)}: man ser inte nissen tända (${skriv})`)
    // Raketen är snabbare än blicken i början, men kameran hinner upp den innan den smäller
    ok(sedd.flyger.sist === sedd.flyger.sista && sedd.jubel.small, `${hur}, form ${form.toFixed(2)}: raketen eller smällen är utanför bilden (${skriv})`)
    ok(slut, `${hur}, form ${form.toFixed(2)}: kameran kommer inte tillbaka till nissen när det har smällt`)
    ok(mt.ryck < 3 && mt.vridryck < 40, `${hur}, form ${form.toFixed(2)}: kameran rycker ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(0)}°/s när nissen busar`)
    n.bus = false; n.buset = () => null; if (hur === 'smyg') { n.intresse = () => 0.3; kor(q, liv, 7); ok(liv.foljd !== 'nisse', 'kameran stannar kvar hos nissen när det är över') }
    q.t.stoppa()
  }

  // Den riktiga gatan ------------------------------------------------------------------------------------------------------------
  // Regin, tablån och kameran ihop, som på sidan. Nissarnas bus ska synas från det att de tänder tills det har smällt, från rätt avstånd och utan ryck
  {
    const { skapaLiv } = await las('/src/varld/liv/index.ts'), { Scene } = await las('three/webgpu')
    stall('2026-12-31T21:30:00')
    const riktig = await skapaLiv({ lage: 'jul', kvalitet: 'lag', nyar: true }), foljer = riktig.foljer.bind(riktig)
    new Scene().add(riktig.grupp)
    let tid = 0, foljd = null
    riktig.foljer = (id) => { foljd = id; foljer(id) }
    for (const [hur, form, sek] of [['livet', B / H, 240], ['livet', 0.5, 240], ['folj', B / H, 150]]) {
      const q = await ny('hela'), sedda = new Map(), n = () => riktig.foljbara.find((f) => f.id === 'nisse')
      q.t.prov.liv = riktig; q.kam.aspect = form
      const steg = () => { nu += dt * 1000; klocka.skift = nu - Date.now(); tid += dt; tabla.stega(dt); riktig.uppdatera(dt, tid, q.kam); q.t.uppdatera(dt); q.kam.updateMatrixWorld() }
      for (let i = 0; i < 30; i++) steg()
      if (hur === 'folj') q.t.folj('nisse'); else q.t.gaTill('livet')
      for (let i = 0; i < 4 / dt; i++) steg()
      const mt = matare(q)
      let fel = 0, krona = 0
      for (let i = 0; i < sek / dt; i++) {
        steg(); mt.mat()
        const p = q.kam.position
        if (inomhus(p)) fel++
        if (mt.nu < 2.5 && iKrona(p.x, p.y, p.z)) krona++
        const b = foljd === 'nisse' ? n()?.buset?.() : null
        if (!b) continue
        let s = sedda.get(b)
        // De bus som kameran var framme vid när det tändes. Kommer den dit först när stubinen brinner räknas det som sent
        if (!s && b.fas !== 'jubel' && b.fas !== 'avbrutet' && Math.hypot(b.x - p.x, b.z - p.z) < 13 && mt.nu < 6) sedda.set(b, (s = { sort: b.sort, sen: b.fas !== 'dit' && b.fas !== 'satter', tander: [0, 0], stubin: [0, 0], small: null, langst: 0 }))
        if (!s) continue
        const a = b.fas === 'tander' ? s.tander : b.fas === 'stubin' ? s.stubin : null
        if (a) { a[1]++; if (iBild(q, b.x, hojd(b.x, b.z) + 0.3, b.z, 0.95) && (a === s.stubin || iBild(q, b.vem.x, hojd(b.vem.x, b.vem.z) + 0.4, b.vem.z, 0.95))) a[0]++; s.langst = Math.max(s.langst, Math.hypot(b.x - p.x, b.z - p.z)) }
        if (b.fas === 'jubel' && b.t < 0.7 && !s.small) s.small = iBild(q, b.syn.x, b.syn.y, b.syn.z)
      }
      const klara = [...sedda.values()].filter((s) => s.small !== null && s.stubin[1]), tid_ = klara.filter((s) => !s.sen), bra = tid_.filter((s) => s.small && s.stubin[0] > s.stubin[1] * 0.9 && s.tander[0] > s.tander[1] * 0.5)
      const skriv = klara.map((s) => `${s.sort}${s.sen ? ' (sent)' : ''} ${s.tander[0]}/${s.tander[1]}, ${s.stubin[0]}/${s.stubin[1]}, ${s.small ? 'smällen syns' : 'SMÄLLEN SYNS INTE'}, ${s.langst.toFixed(1)} m`).join(' | ')
      visa(`riktiga gatan, ${hur} (${form.toFixed(2)}): ${bra.length} av ${tid_.length} bus syns från tändning till smäll, i en krona ${(krona * dt).toFixed(1)} s, ryck ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(1)}°/s\n  ${skriv}`)
      ok(tid_.length >= 2 && bra.length >= Math.floor(tid_.length * 0.75) && tid_.length * 2 >= klara.length, `${hur}, form ${form.toFixed(2)}: bara ${bra.length} av ${tid_.length} av nissarnas bus syns: ${skriv}`)
      ok(klara.every((s) => s.langst < 11.5), `${hur}, form ${form.toFixed(2)}: kameran är för långt från nissarna: ${skriv}`)
      ok(!fel && krona * dt < 1, `${hur}, form ${form.toFixed(2)}: kameran är inne i ett hus i ${fel} bilder och står i en krona i ${krona}`)
      ok(mt.ryck < 9 && mt.vridryck < 45, `${hur}, form ${form.toFixed(2)}: kameran rycker ${mt.ryck.toFixed(1)} m/s och ${mt.vridryck.toFixed(0)}°/s på den riktiga gatan`)
      q.t.stoppa(); foljer(null)
    }
    riktig.kasta()
  }

  // Lite av varje -------------------------------------------------------------------------------------------------------------------
  {
    const q = await ny('hela'), liv = varld(q), { tur } = await las('/src/app/titta/tur.ts')
    q.t.folj('tomte'); ok(!liv.ropad && q.lag.at(-1) === 'tur', 'tomten går att följa på nyår')
    for (const vy of ['hela', 'langs', 'taken', 'granen']) { q.t.turTill(0.2, vy); const a = lutning(q), f = new Vector3(), r = new Vector3(); tur(vy).till(0.2, f, r); const b = Math.asin(r.sub(f).normalize().y) / G; ok(a - b > 2.5 && a - b < 11, `${vy}: blicken är bara ${(a - b).toFixed(1)}° högre på nyår`) }
    q.t.stoppa()
  }
  {
    // Mindre rörelse: kameran klipper, står still och far aldrig
    ingen.matches = true
    for (const vy of ['livet', 'hela']) {
    stall('2026-12-31T23:59:30')
    const q = await ny(vy), liv = varld(q)
    let far = 0, klipp = 0, vrid = 0; const p = q.kam.position.clone(), d = q.kam.getWorldDirection(new Vector3()), sett = new Set()
    for (let i = 0; i < 30 * 150; i++) {
      steg(q, liv); if (i % 5 === 0) await null; await null
      const l = p.distanceTo(q.kam.position) / dt, v = q.kam.getWorldDirection(rikt).angleTo(d) / dt / G; p.copy(q.kam.position); d.copy(rikt); sett.add(liv.foljd)
      if (l > 60) klipp++; else { far = Math.max(far, l); if (liv.foljd === 'himlen' && l < 0.01) vrid = Math.max(vrid, v) }
    }
    visa(`mindre rörelse, ${vy}: ${klipp} klipp, som fortast ${far.toFixed(1)} m/s, vrider ${vrid.toFixed(1)}°/s mot himlen, visar ${[...sett]}`)
    ok((vy === 'livet' ? klipp > 3 : klipp === 2 && liv.foljd === null && q.over() > 25) && far < 1.5 && vrid < 0.5 && sett.has('himlen'), `mindre rörelse, ${vy}: ${klipp} klipp, ${far.toFixed(1)} m/s, vrider ${vrid.toFixed(1)}°/s`)
    q.t.stoppa()
    }
    ingen.matches = false
  }
}
