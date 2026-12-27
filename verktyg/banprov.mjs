// Prov som gäller vilken bana som helst. Varje funktion tar en bana (gärna en i två våningar) och skriver ok eller FEL. Används av spelprov.mjs, som kör dem på
// provbanan och på alla banor i banor/lista.ts som är byggda, utom gatan som har sina egna.
//   const prov = banprov({ ok, fysik, lopp, saker, typer, slump })
//   prov.tat(b); prov.vaningar(b, 'jul') ...

export function banprov({ ok, fysik: Fy, lopp: Lo, saker: Sa, typer, slump }) {
  const { STEG, FORARE, TOPPFART } = typer, { skapaFysik, nyKart, vinkel, ratt } = Fy, { skapaLopp } = Lo
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100
  const styrning = (o = {}) => ({ styr: 0, gas: 0, broms: 0, sladd: false, sak: false, bakat: false, tillbaka: false, ...o })
  const langs = (b, fran, till) => { const L = b.langd, d = (till - fran) % L; return d > L / 2 ? d - L : d < -L / 2 ? d + L : d }
  const bit = (b, s) => { const n = b.punkter.length; return Math.floor(((((s % b.langd) + b.langd) % b.langd) / b.langd) * n) % n }
  const avstand = (x, z, w) => { const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - w.a[0] - ex * t, z - w.a[1] - ez * t) }
  /** Stoppar det en kart som är på höjden y? */
  const stoppar = (o, y) => !(o.y1 !== undefined && y >= o.y1) && !(o.y0 !== undefined && y + Fy.HOG <= o.y0)
  const fri = (b, x, z, r, y) => { const q = b.nara(x, z, r); return q.vaggar.every((w) => !stoppar(w, y) || avstand(x, z, w) > r + (w.tjock ?? Fy.TJOCK[w.slag])) && q.stolpar.every((s) => !stoppar(s, y) || Math.hypot(s.x - x, s.z - z) > r + s.r) }
  const iLuften = (b, s) => b.hopp.some((h) => langs(b, h.kant, s) > 0 && langs(b, s, h.landning) > 0)
  const iHopp = (b, s, fore = 0, efter = 0) => b.hopp.some((h) => langs(b, h.fot, s) > -fore && langs(b, s, h.landning) > -efter)

  /** Håller en bestämd plats i sidled, åt ena eller andra hållet (`hall` -1 = mot körriktningen), i högst farten `fart`. Vänder in mot mitten om den kommit att stå bakvänd, och backar loss om den kört fast. */
  const folj = (b, { sida = 0, hall = 1, fart = 99, arstid = 'dag' } = {}) => {
    let vand = 0, tur = 0, stilla = 0, back = 0, mitten = 0
    return (k) => {
      const n = bit(b, k.s + hall * (3 + 0.36 * Math.max(0, k.fart))), q = b.punkter[n], mal = mitten-- > 0 ? 0 : typeof sida === 'function' ? sida(q) : sida
      const p = b.punkt(k.s + hall * (2.4 + 0.36 * Math.max(0, k.fart)), mal), dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz) || 1, fel = vinkel(Math.atan2(-dx, -dz) - k.rikt)
      vand = Math.abs(fel) < 1.2 ? 0 : vand || (Math.abs(fel) > 1.6 ? hall * (k.sida < 0 ? -1 : 1) : 0)
      stilla = Math.abs(k.fart) < 0.8 && k.snurr <= 0 ? stilla + 1 : 0
      if (stilla > 90) { back = 100; stilla = 0 }
      if (vand || back) mitten = 240 // förbi det som var i vägen
      if (back > 0) { back--; stilla = 0; return styrning({ broms: 1, styr: Math.sign(fel) }) }
      // Vänder som man gör på en smal väg: fram, back, fram
      if (vand) return tur++ % 260 < 130 ? styrning({ styr: vand, gas: k.fart < 3.5 ? 1 : 0, broms: k.fart > 4.5 ? 1 : 0 }) : styrning({ styr: -vand, broms: 1 })
      tur = 0
      return styrning({ styr: ratt(k, ((-2 * Math.sin(fel)) / d) * Math.max(3, k.fart) * 1.05, arstid), gas: k.fart > fart ? 0 : 1, broms: k.fart > fart + 1 ? 0.6 : 0 })
    }
  }
  const spar = (q) => q.spar
  /** Ställer en ny kart på banan. */
  const stall = (b, f, s, sida, { id = 0, hall = 1, fart = 0, vem = 'rav' } = {}) => {
    const p = b.punkt(s, sida), k = nyKart(id, vem, true, { x: p.x, z: p.z, rikt: p.rikt, s })
    f.placera(k, p.x, p.z, vinkel(p.rikt + (hall < 0 ? Math.PI : 0)), s)
    k.vx = -Math.sin(k.rikt) * fart; k.vz = -Math.cos(k.rikt) * fart; k.fart = fart
    return k
  }
  /** Ställena där banan går över sig själv: sträckan på vägen under och på vägen ovanpå. `hopp` = man flyger över. */
  function korsningar(b) {
    const P = b.punkter, ut = []
    for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) {
      if (Math.abs(langs(b, P[i].s, P[j].s)) < 40) continue
      const d = Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z), hopp = iLuften(b, P[j].s)
      if (d > 2.2 || !(hopp ? !iLuften(b, P[i].s) : b.profil(P[j].s) - b.profil(P[i].s) > 1.2)) continue
      const lik = ut.find((k) => Math.abs(langs(b, k.under, P[i].s)) < 20 && Math.abs(langs(b, k.over, P[j].s)) < 20)
      if (!lik) ut.push({ under: P[i].s, over: P[j].s, d, hopp })
      else if (d < lik.d) Object.assign(lik, { under: P[i].s, over: P[j].s, d })
    }
    return ut
  }
  const kallas = (k) => (k.hopp ? 'hoppet' : 'tunneln')
  /** Där banan korsar sig själv i samma plan: båda sträckorna. Där är det öppet åt alla håll. */
  function plankorsningar(b) {
    const P = b.punkter, ut = []
    for (const p of P) for (const q of P) if (langs(b, p.s, q.s) > 40 && Math.hypot(p.x - q.x, p.z - q.z) < 1.5 && Math.abs(b.profil(p.s) - b.profil(q.s)) < 1.2 && !ut.some((k) => Math.abs(langs(b, k.a, p.s)) < 20 && Math.abs(langs(b, k.b, q.s)) < 20)) ut.push({ a: p.s, b: q.s, x: p.x, z: p.z })
    return ut
  }

  return {
    folj, spar, stall, korsningar, plankorsningar,

    /** Banan hänger ihop, allt ligger fritt och på rätt väg. */
    form(b, { minst = 300 } = {}) {
      const P = b.punkter, n = P.length, L = b.langd, hart = (s, sida) => { const p = b.punkt(s, sida); return ['asfalt', 'sten'].includes(b.underlag(p.x, p.z, b.profil(s))) }
      ok(L > minst && P.every((p, i) => { const q = P[(i + 1) % n]; return Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - 2) < 0.2 }), `${r1(L)} m, två meter mellan punkterna`)
      ok(P.every((p) => p.vanster + p.hoger > 1.1), `två kartar i bredd ryms överallt: kartens mitt har minst 1,1 m att röra sig på (smalast ${P.map((p) => [r1(p.vanster + p.hoger), Math.round(p.s)]).sort((a, c) => a[0] - c[0]).slice(0, 3).map(([a, s]) => `${a} vid ${s}`).join(', ')})`)
      const snav = P.map((p) => p.krok).reduce((a, c) => (Math.abs(c) > Math.abs(a) ? c : a), 0)
      ok(Math.abs(snav) < 0.4 && P.every((p) => p.spar > -p.vanster - 0.01 && p.spar < p.hoger + 0.01 && p.fart > 4), `bästa spåret inom kanterna, ${r1(Math.min(...P.map((p) => p.fart)))}-${r1(Math.max(...P.map((p) => p.fart)))} m/s, snävaste radien ${r1(1 / Math.abs(snav))} m`)
      ok(P.every((p) => iLuften(b, p.s) || hart(p.s, 0)), 'hård väg hela vägen, utom i luften')
      ok(b.start.length === 6 && b.start.every((s) => fri(b, s.x, s.z, 0.9, b.hojd(s.x, s.z))), 'startrutorna är fria')
      const dar = [...b.paket, ...b.turbo].filter((p) => { const q = b.narmast(p.x, p.z, bit(b, p.s)); return Math.abs(langs(b, q.s, p.s)) > 0.6 || Math.abs(q.sida - p.sida) > 0.1 || !fri(b, p.x, p.z, 0.45, b.profil(p.s)) || !hart(p.s, p.sida) })
      ok(!dar.length, `${b.paket.length} paket och ${b.turbo.length} plattor ligger fritt på rätt väg ${dar.map((p) => Math.round(p.s))}`)
      ok(b.losa.every((l) => fri(b, l.x, l.z, 0.05, b.hojd(l.x, l.z, l.y))), `${b.losa.length} lösa saker står fritt`)
      let bort = 0
      for (let s = 0; s < L; s += 0.7) for (const sida of [-3, 0, 3]) { const p = b.punkt(s, sida), q = b.narmast(p.x, p.z, bit(b, s)); if (Math.abs(b.punkter[bit(b, s)].krok) < 0.12) bort = Math.max(bort, Math.abs(langs(b, q.s, s)), Math.abs(q.sida - sida)) }
      ok(bort < 0.5, `narmast och punkt är varandras omvändning (störst fel ${r2(bort)} m)`)
      let hack = 0, var_ = 0
      for (let s = 0; s < L; s += 0.1) { const d = Math.abs(b.profil(s + 0.1) - b.profil(s)); if (d > hack && !iHopp(b, s, 1, 12)) { hack = d; var_ = s } }
      ok(hack < 0.045, `banans höjd har inga trappsteg utanför hoppen (som mest ${r2(hack * 10)} m per meter, vid ${Math.round(var_)})`)
      for (const h of b.hopp) {
        const i = [...b.vaggar.map((w) => [w.slag, w, (w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]), ...b.stolpar.map((s) => [s.slag, s, s.x, s.z])].filter(([, , x, z]) => { for (let s = h.kant + 0.5; s < h.landning + 0.5; s += 0.5) { const p = b.punkt(s, 0); if (Math.hypot(p.x - x, p.z - z) < h.bredd - 0.5) return true } return false })
        const hoga = i.filter(([slag, o]) => /trad|lykta|hus|bil/.test(slag) || o.y1 === undefined)
        ok(!hoga.length, `inget högt står i vägen för den som flyger ${hoga.map(([slag, , x, z]) => `${slag} ${r1(x)}, ${r1(z)}`).join('  ')}`)
      }
    },

    /** Fyller från mållinjen på båda våningarna: når fyllningen långt från vägen finns det ett hål i band, häck eller mur. */
    tat(b) {
      const G = 0.4, sett = new Set(), ko = [], utanfor = [], SMAL = 0.28, langst = b.bredast + 6, oppet = plankorsningar(b)
      const lagg = (x, z, i) => {
        let q = b.narmast(x * G, z * G, i)
        // Ut i en korsning i samma plan får man byta väg
        if (Math.abs(q.sida) > b.bredast + 1 && oppet.some((k) => Math.hypot(k.x - x * G, k.z - z * G) < 2 * b.bredast + 6)) q = b.narmast(x * G, z * G)
        const y = b.hojd(x * G, z * G, b.profil(q.s)), n = `${x},${z},${Math.round(q.s / 25)}`
        if (sett.has(n) || iLuften(b, q.s)) return
        sett.add(n)
        const m = b.nara(x * G, z * G, SMAL + 0.5)
        for (const w of m.vaggar) if (stoppar(w, y) && avstand(x * G, z * G, w) < SMAL + (w.tjock ?? Fy.TJOCK[w.slag])) return
        for (const s of m.stolpar) if (stoppar(s, y) && Math.hypot(s.x - x * G, s.z - z * G) < SMAL + s.r) return
        if (Math.abs(q.sida) > langst) { utanfor.push([r1(x * G), r1(z * G), Math.round(q.s)]); return }
        ko.push([x, z, q.i])
      }
      for (const p of b.punkter) if (!iLuften(b, p.s)) lagg(Math.round(p.x / G), Math.round(p.z / G), bit(b, p.s))
      while (ko.length && utanfor.length < 30) { const [x, z, i] = ko.pop(); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) lagg(x + a, z + c, i) }
      ok(!utanfor.length, `banan är tät på alla våningar, ${sett.size} rutor provade ${utanfor.slice(0, 5).map((u) => `(${u[0]}, ${u[1]}) vid ${u[2]}`).join('  ')}`)
    },

    /** Genom och ovanpå varje korsning, i alla sidlägen och åt båda hållen, med knuffar. Ingen byter väg, och varken sträckan eller höjden hoppar. */
    vaningar(b, arstid = 'dag') {
      const K = korsningar(b)
      ok(b.hopp.length + b.dack.length === 0 || K.length > 0, `${K.length} ställen där banan går över sig själv: ${K.map((k) => `${kallas(k)} ${Math.round(k.under)}/${Math.round(k.over)}`).join(', ')}`)
      const rnd = slump(4711), f = skapaFysik(b, { arstid }), h = []
      for (const k of K) for (const [vad, s0] of [['under', k.under], ['ovanpå', k.over]]) {
        if (k.hopp && vad === 'ovanpå') continue // egna prov
        let ds = 0, dy = 0, fel = [], turer = 0, framme = 0, bort = 0
        for (const hall of [1, -1]) for (let sida = -b.bredast - 1.5; sida <= b.bredast + 1.5; sida += 0.5) for (const knuff of [0, 3.5]) {
          const q = b.punkter[bit(b, s0 - hall * 26)], in_ = Math.max(-q.vanster + 0.7, Math.min(q.hoger - 0.7, sida)), kart = stall(b, f, s0 - hall * 26, in_, { hall, fart: 6 }), styr = folj(b, { sida, hall, arstid, fart: 5 + (turer % 4) * 3 })
          turer++
          let s = kart.s, y = kart.y, t = 0
          for (; t < 40 / STEG && langs(b, s0, kart.s) * hall < 26; t++) {
            f.steg([kart], { 0: styr(kart) }, h)
            // Knuffas i åtta sekunder. Sedan ska den ta sig fram var den än hamnat
            const stokigt = knuff && t < 8 / STEG
            if (stokigt && t % 24 === 0) { kart.vx += (rnd() - 0.5) * knuff * 2; kart.vz += (rnd() - 0.5) * knuff * 2 }
            if (stokigt && t % 197 === 196) kart.snurr = 0.3
            ds = Math.max(ds, Math.abs(langs(b, s, kart.s))); dy = Math.max(dy, Math.abs(kart.y - y)); s = kart.s; y = kart.y
            // På rätt höjd hela tiden: aldrig mer än ett litet skutt från vägens egen
            const marken = b.hojd(kart.x, kart.z, b.profil(kart.s)); bort = Math.max(bort, Math.abs(kart.y - marken) - (kart.luft ? 0.4 : 0))
            if (Math.abs(langs(b, s0, kart.s)) > 40) { fel.push(`${r1(sida)} ${hall} hamnade vid ${Math.round(kart.s)}`); break }
          }
          if (langs(b, s0, kart.s) * hall >= 26) framme++
          else fel.push(`sida ${r1(sida)} åt ${hall}: stannade vid ${r1(kart.s)}, ${r1(kart.sida)}`)
        }
        ok(!fel.length && framme === turer, `${kallas(k)}, ${vad}: ${framme} av ${turer} turer kom fram på rätt väg ${fel.slice(0, 3).join('  ')}`)
        ok(ds < 10 && dy <= 0.3 && bort < 0.15, `${kallas(k)}, ${vad}: sträckan ändras högst ${r2(ds)} m och höjden ${r2(dy)} m per steg, högst ${r2(bort)} m från vägens höjd`)
      }
    },

    /** Det som finns på en väg märks inte på den andra. Varje prov görs också med båda på samma väg, där det ska märkas. */
    skilda(b, arstid = 'dag') {
      for (const k of korsningar(b)) {
        for (const [vad, har, dar] of [['under', k.under, k.over], ['ovanpå', k.over, k.under]]) {
          const luft = k.hopp && vad === 'ovanpå', luftDar = k.hopp && vad === 'under', mitt = b.punkt(har)
          const nytt = () => { const f = skapaFysik(b, { arstid }), rnd = slump(5); return { f, sa: Sa.skapaSaker(b, f, { lage: 'lopp', svarighet: 'vild' }, rnd), h: [] } }
          // En kart till på den andra vägen, precis där jag kör
          if (!luft) {
            const krock = (s) => {
              const { f, h } = nytt(), jag = stall(b, f, har - 14, 0, { fart: 10 }), p = b.punkt(s === har ? har : dar, 0), o = nyKart(1, 'alg', false, { ...p, s })
              f.placera(o, mitt.x, mitt.z, p.rikt, s)
              for (let t = 0; t < 2.2 / STEG; t++) f.steg([jag, o], { 0: folj(b, { arstid })(jag) }, h)
              return h.filter((e) => e.typ === 'krock' && e.mot === 'kart').length
            }
            ok(!krock(dar) && krock(har) > 0, `${kallas(k)}, ${vad}: kartar på den andra vägen är inte i vägen, men på samma är de det`)
          }
          // Boll, pöl och gräsklippare från den andra vägen
          const traffad = (sak, s) => {
            const { f, sa, h } = nytt(), offer = stall(b, f, har, 0, { id: 0 }), kastare = stall(b, f, s - 9, 0, { id: 1, fart: 3, vem: 'alg' })
            kastare.strack = 0; offer.strack = 9; kastare.plats = 2; offer.plats = 1
            if (sak === 'pol') { f.placera(kastare, ...(({ x, z, rikt }) => [x - Math.sin(rikt) * 2, z - Math.cos(rikt) * 2, rikt])(b.punkt(s, 0)), s + 2) }
            sa.ge(kastare, sak)
            sa.anvand(kastare, [offer, kastare], false, 1, h)
            for (let t = 0; t < 2.5 / STEG; t++) { offer.fred = 0; if (sak === 'pol') { offer.fart = 5; offer.luft = false } sa.steg([offer, kastare], 1 + t * STEG, h) }
            return h.some((e) => e.typ === 'traff' && e.kart === 0)
          }
          for (const sak of ['boll', 'pol', 'klippare']) {
            const fel = traffad(sak, dar), ratt_ = luft ? null : traffad(sak, har)
            ok(!fel && ratt_ !== false, `${kallas(k)}, ${vad} (${fel}, ${ratt_}): ${{ boll: 'vattenballongen', pol: 'pölen', klippare: 'gräsklipparen' }[sak]} från den andra vägen träffar inte${luft ? '' : ', men från samma väg'}`)
          }
          // Paket, plattor och vindsug
          if (!luft) {
            const { f, sa } = nytt(), fall = []
            for (let sida = -3; sida <= 3; sida += 0.5) {
              const jag = stall(b, f, har - 12, 0, { fart: 9 })
              for (let t = 0; t < 3 / STEG && langs(b, har, jag.s) < 9; t++) { const h = []; f.steg([jag], { 0: folj(b, { sida, arstid })(jag) }, h); sa.steg([jag], 1, h); for (const e of h) { if (e.typ === 'paket' && Math.abs(langs(b, b.paket.find((p) => p.id === e.paket).s, jag.s)) > 3) fall.push('paket'); if (e.typ === 'turbo' && !b.turbo.some((p) => Math.abs(langs(b, p.s, jag.s)) < 3)) fall.push('platta') } }
            }
            ok(!fall.length, `${kallas(k)}, ${vad}: paket och plattor tas bara på den egna vägen ${fall.slice(0, 3)}`)
          }
          const sug = (s) => { const { f, h } = nytt(), jag = stall(b, f, har - 4, 0, { fart: 12 }), p = b.punkt(har - 4), o = nyKart(1, 'alg', false, { ...p, s }); f.placera(o, p.x - Math.sin(p.rikt) * 4, p.z - Math.cos(p.rikt) * 4, p.rikt, s); o.fart = 12; o.vx = jag.vx; o.vz = jag.vz; for (let i = 0; i < 6; i++) f.steg([jag, o], { 0: styrning({ gas: 1 }), 1: styrning({ gas: 1 }) }, h); return jag.sug }
          if (!luft && !luftDar) ok(sug(dar) === 0 && sug(har) > 0, `${kallas(k)}, ${vad}: inget vindsug från den andra vägen`)
          // Sigge
          if (!luft) {
            const katt = (s) => { const { f, h } = nytt(), jag = stall(b, f, har - 20, 0, { fart: 12 }); f.fredad = { x: mitt.x, z: mitt.z, s, sida: 0, vx: 0, vz: 0, ute: true, besok: 1, mal: 0 }; let lagst = 99; for (let t = 0; t < 2.4 / STEG; t++) { f.steg([jag], { 0: folj(b, { arstid })(jag) }, h); lagst = Math.min(lagst, jag.fart) } return [h.filter((e) => e.typ === 'sigge').length, lagst] }
            const [fel, fart] = katt(dar), [ratt_] = katt(har)
            ok(!fel && fart > 9 && ratt_ === 1, `${kallas(k)}, ${vad}: Sigge på den andra vägen märks inte (farten sjunker aldrig under ${r1(fart)}), men på samma väg stannar man för honom`)
          }
        }
      }
    },

    /** De stora hoppen: alla farter, alla sidlägen, alla förare och båda årstiderna. */
    hoppen(b) {
      for (const h of b.hopp) {
        const kvar = langs(b, h.sats, h.kant), ramp = b.ramper[h.ramp], halva = ramp.bredd / 2 - 0.2, flygt = []
        /** Kör från satsen (eller i en bestämd fart från rampens fot) och ser var karten tar mark. */
        const tur = (arstid, vem, sida, { fart = null, turbo = 0, hjalpratt = false, gas = 1, fran = h.sats } = {}) => {
          const f = skapaFysik(b, { arstid, hjalpratt }), k = stall(b, f, fart === null ? fran : h.fot - 1, sida, { fart: fart ?? 0, vem }), styr = folj(b, { sida, arstid }), ut = []
          let hogst = 0, mark = null, kant = null, steg = 0, var_ = null
          for (; steg < 9 / STEG && langs(b, h.landning, k.s) < 26; steg++) {
            const st = hjalpratt ? styrning({ gas }) : { ...styr(k), gas, broms: 0 }
            if (fart !== null && kant === null) { const v = Math.hypot(k.vx, k.vz) || 1; k.vx *= fart / v; k.vz *= fart / v; k.turbo = turbo }
            f.steg([k], { 0: st }, ut)
            if (kant === null && langs(b, h.kant, k.s) > 0) kant = Math.hypot(k.vx, k.vz)
            if (k.luft && kant !== null) hogst = Math.max(hogst, k.y - b.hojd(k.x, k.z))
            if (kant !== null && mark === null && !k.luft && langs(b, h.kant, k.s) > 0.4) { mark = langs(b, h.kant, k.s); var_ = k.sida; if (mark < langs(b, h.kant, h.landning)) break }
          }
          return { kant, mark, sida: var_, hogst, over: mark !== null && mark >= langs(b, h.kant, h.landning), krock: ut.filter((e) => e.typ === 'krock').length, k }
        }
        const alla = [], bort = langs(b, h.kant, h.landning)
        for (const arstid of ['dag', 'jul']) for (const vem of Object.keys(FORARE)) for (let sida = -halva; sida <= halva + 0.01; sida += halva / 3) alla.push(tur(arstid, vem, sida))
        ok(alla.every((t) => t.over && !t.krock), `från stillastående ${r1(kvar)} m före kanten klarar alla det, i alla sidlägen och båda årstiderna (${r1(Math.min(...alla.map((t) => t.kant)))}-${r1(Math.max(...alla.map((t) => t.kant)))} m/s över kanten, minst ${r1(h.fart)} behövs, landar ${r1(Math.min(...alla.map((t) => t.mark)))}-${r1(Math.max(...alla.map((t) => t.mark)))} m bort av ${r1(bort)})`)
        const hj = ['dag', 'jul'].flatMap((arstid) => [-1.5, 0, 1.5].map((sida) => tur(arstid, 'rav', sida, { hjalpratt: true, fran: h.sats - 14 })))
        ok(hj.every((t) => t.over && !t.krock), `hjälpratten klarar det med bara gasen nere (${r1(Math.min(...hj.map((t) => t.kant)))} m/s)`)
        const full = tur('dag', 'rav', 0, { fart: TOPPFART })
        ok(full.over && full.mark > bort + 2, `i vanlig fart, ${TOPPFART} m/s, landar man ${r1(full.mark - bort)} m innanför, som högst ${r1(full.hogst)} m upp`)
        for (let v = 1; v <= 18; v += 0.5) { const t = tur('dag', 'rav', 0, { fart: v, turbo: v > TOPPFART ? 0.5 : 0 }); flygt.push([v, t]) }
        const fel = flygt.filter(([v, t]) => (v > h.fart + 0.4 && !t.over) || (v < h.fart - 1.2 && t.over))
        ok(!fel.length, `gränsen går där den ska: ${flygt.filter(([, t]) => !t.over).map(([v]) => v).at(-1)} m/s räcker inte, ${flygt.find(([, t]) => t.over)?.[0]} räcker ${fel.map(([v]) => v)}`)
        // Knappen på rampen: skuttet får inte ta karten genom plankan, när man än trycker
        const tryck = []
        for (const arstid of ['dag', 'jul']) for (const vem of ['rav', 'alg']) for (let d = -2; d < ramp.langd; d += 0.25) {
          const f = skapaFysik(b, { arstid }), k = stall(b, f, h.fot - 20, 0, { fart: 11, vem }), styr = folj(b, { arstid })
          let gjort = false, ryck = 0, var_ = null
          for (let i = 0; i < 6 / STEG && var_ === null; i++) {
            const pa = langs(b, h.fot, k.s), nu = !gjort && pa > d, y = k.y
            gjort ||= nu
            f.steg([k], { 0: { ...styr(k), sladd: nu } }, [])
            if (langs(b, h.kant, k.s) < 0) ryck = Math.max(ryck, Math.abs(k.y - y))
            else if (!k.luft && langs(b, h.kant, k.s) > 0.4) var_ = langs(b, h.kant, k.s)
          }
          if (var_ === null || var_ < bort || ryck > 0.25) tryck.push(`${vem} ${arstid} ${r2(d)}`)
        }
        ok(!tryck.length, `knappen någonstans på rampen fäller ingen ${tryck.slice(0, 4).join('  ')}${tryck.length > 4 ? ` och ${tryck.length - 4} till` : ''}`)
        // Hörnen mellan rampen, landningen och vägen under: marken däromkring fylls från landningen, och ska ta slut vid bandet
        const G = 0.25, sett = new Set(), ko = [], smet = [], mitt = b.punkt(h.landning), narmst = (x, z) => Math.min(...b.punkter.map((p) => Math.hypot(p.x - x, p.z - z)))
        const lagg = (i, j) => {
          const x = i * G, z = j * G, n = `${i},${j}`
          if (sett.has(n) || Math.hypot(x - mitt.x, z - mitt.z) > 24 || !fri(b, x, z, 0.45, b.hojd(x, z))) return
          sett.add(n)
          if (narmst(x, z) > b.bredast + 3.5) smet.push(`${r1(x)}, ${r1(z)}`)
          else ko.push([i, j])
        }
        { const p = b.punkt(h.landning + 5); lagg(Math.round(p.x / G), Math.round(p.z / G)) }
        while (ko.length && smet.length < 20) { const [i, j] = ko.pop(); lagg(i + 1, j); lagg(i - 1, j); lagg(i, j + 1); lagg(i, j - 1) }
        ok(sett.size > 500 && !smet.length, `bandet är helt i hörnen vid landningen, ${sett.size} rutor provade ${smet.slice(0, 4).join('  ')}`)
        const fort = flygt.at(-1)[1]
        ok(fort.over && fort.hogst < ramp.hojd + 2, `med turbo flyger man ${r1(fort.mark)} m, som högst ${r1(fort.hogst)} m upp`)
        // I ett riktigt lopp: för sakta över kanten ner på vägen under, och upp igen
        const lopp = (fart) => {
          const l = skapaLopp({ lage: 'tid', forare: 'rav', svarighet: 'lagom', varv: 1, arstid: 'dag', hjalpratt: false, fro: 3, spoke: null }, b), k = l.karts[0], styr = folj(b, { sida: spar }), svar = { lyft: 0, vid: null, tid: null, vag: null, nere: 0, fast: 0 }
          l.hoppaOver()
          let missat = fart === null
          for (let i = 0; i < 400 / STEG && k.mal === null; i++) {
            const d = langs(b, h.kant, k.s), st = styr(k), nara = d > -30 && d < 0.5 && k.strack > 40
            if (k.fart > b.punkter[bit(b, k.s + 4)].fart + 1 && !(d > -40 && d < 3)) { st.gas = 0; st.broms = 0.6 }
            if (!missat && nara) { if (k.fart > fart) { st.gas = 0; st.broms = k.fart > fart + 0.5 ? 1 : 0 } }
            l.steg({ 0: st })
            if (!k.luft && d > 0.4 && d < bort && k.strack > 40) { svar.nere += STEG; missat = true }
            for (const e of l.handelser()) if (e.typ === 'tillbaka') { svar.lyft++; svar.vid = k.s; svar.y = k.y }
          }
          svar.tid = k.mal
          return svar
        }
        const bra = lopp(null)
        ok(bra.tid !== null && !bra.lyft, `ett varv utan att missa tar ${r1(bra.tid ?? 0)} s`)
        for (const fart of [0.2, 0.5, 0.7, 0.8].map((d) => r1(d * h.fart))) {
          const t = lopp(fart)
          ok(t.tid !== null && t.lyft === 1 && Math.abs(langs(b, h.sats, t.vid)) < 4 && t.nere < 1.2 && t.tid > bra.tid + 2, `i ${fart} m/s hamnar man på vägen under, lyfts till satsen efter ${r1(t.nere)} s, klarar det sedan och förlorar ${r1((t.tid ?? 0) - bra.tid)} s${t.lyft === 1 ? '' : ` (${t.lyft} lyft)`}`)
        }
        {
          // Den som skuttar i ett kör på vägen under slipper inte undan
          const s0 = h.fot - 3, l = skapaLopp({ lage: 'tid', forare: 'rav', svarighet: 'lagom', varv: 1, arstid: 'dag', hjalpratt: false, fro: 3, spoke: null }, { ...b, start: b.start.map(() => ({ ...b.punkt(s0), s: s0 })) }), k = l.karts[0]
          l.hoppaOver()
          let nere = null, upp = null
          for (let i = 0; i < 20 / STEG && upp === null; i++) {
            const d = langs(b, h.kant, k.s)
            if (nere === null && d > 0.4 && !k.luft) nere = l.tid
            l.steg({ 0: styrning({ gas: d < 0 && k.fart > 4 ? 0 : 1, sladd: d > 0.4 && i % 2 === 0 }) })
            if (l.handelser().some((e) => e.typ === 'tillbaka')) upp = l.tid
          }
          ok(nere !== null && upp !== null && upp - nere < 1.2, `den som skuttar runt där nere lyfts ändå, efter ${r1((upp ?? 99) - nere)} s`)
        }
      }
    },

    /** Hela lopp med sex datorförare: alla går i mål av egen kraft, och ingen behöver lyftas mer än någon enstaka gång. */
    helaLopp(b, { fron = [1, 2, 3], varv = b.regler.varv.lopp } = {}) {
      for (const arstid of ['dag', 'jul']) for (const svarighet of ['lugn', 'lagom', 'vild']) {
        const tider = [], lyft = [], kvar = []
        let nere = 0, ds = 0, dy = 0
        for (const fro of fron) {
          const l = skapaLopp({ lage: 'lopp', forare: 'rav', svarighet, varv, arstid, hjalpratt: false, fro, spoke: null }, b, { dator: true }), s = l.karts.map((k) => k.s), y = l.karts.map((k) => k.y), imal = new Set(), nyss = [[], []]
          l.hoppaOver()
          for (let i = 0; i < b.regler.langst / STEG && l.fas !== 'slut' && imal.size < 6; i++) {
            l.steg({})
            if (i % 480 === 0) { nyss.shift(); nyss.push(l.karts.map((k) => k.strack)) }
            const h = l.handelser(), lyfta = h.filter((e) => e.typ === 'tillbaka').map((e) => e.kart)
            for (const k of l.karts) {
              if (!lyfta.includes(k.id)) { ds = Math.max(ds, Math.abs(langs(b, s[k.id], k.s))); dy = Math.max(dy, Math.abs(k.y - y[k.id])) }
              s[k.id] = k.s; y[k.id] = k.y
              if (!k.luft && iLuften(b, k.s - 0.5)) nere += STEG
            }
            for (const e of h) { if (e.typ === 'mal') { imal.add(e.kart); tider.push(e.tid) } if (e.typ === 'tillbaka') lyft.push(Math.round(l.karts[e.kart].s)) }
          }
          // Loppet tar slut en stund efter spelaren. Den som är på väg in då har inte kört fast
          const fast = l.karts.filter((k) => !imal.has(k.id) && (k.strack - (nyss[0][k.id] ?? 0) < 8 || k.strack < 0.9 * varv * b.langd))
          if (fast.length) kvar.push(`frö ${fro}: ${fast.map((k) => `${k.forare} vid ${Math.round(k.s)}`)}`)
        }
        ok(ds < 10 && dy <= 0.3, `${arstid} ${svarighet}: sträckan hoppar aldrig mer än ${r2(ds)} m och höjden ${r2(dy)} m per steg`)
        ok(!kvar.length && lyft.length <= fron.length * varv, `${arstid} ${svarighet}: ${tider.length} av ${fron.length * 6} i mål${tider.length < fron.length * 6 ? ' och resten på väg in när loppet tog slut' : ''}, på ${r1(Math.min(...tider))}-${r1(Math.max(...tider))} s, ${lyft.length} lyft ${lyft.length ? `vid ${lyft.sort((a, c) => a - c)}` : ''}${nere ? `, ${r1(nere)} s nere under hoppet` : ''} ${kvar.join('  ')}`)
      }
    },

    /** Spelaren: står still, kör åt fel håll, kör som en galning, eller håller bara gasen nere med hjälpratten på. */
    spelaren(b) {
      const nytt = (o) => { const l = skapaLopp({ lage: 'lopp', forare: 'rav', svarighet: 'lagom', varv: b.regler.varv.lopp, arstid: 'dag', hjalpratt: false, fro: 7, spoke: null, ...o }, b); l.hoppaOver(); return l }
      {
        const l = nytt()
        let i = 0
        for (; i < (b.regler.langst + 60) / STEG && l.fas !== 'slut'; i++) l.steg({ 0: styrning() })
        ok(l.fas === 'slut' && l.karts[0].mal === null && l.karts.slice(1).every((k) => k.mal !== null), `står man still går de andra i mål och loppet tar slut efter ${Math.round(l.tid)} s`)
      }
      {
        const l = nytt({ lage: 'tid', varv: 1 }), k = l.karts[0], bak = folj(b, { hall: -1, fart: 9 })
        let lyft = 0, langst = 0
        const s0 = k.strack
        for (let i = 0; i < 40 / STEG; i++) { l.steg({ 0: l.tid < 0 ? styrning() : k.fart < 0.5 && l.tid % 6 < 1 ? styrning({ gas: 1, styr: 1 }) : bak(k) }); langst = Math.max(langst, k.strack); for (const e of l.handelser()) if (e.typ === 'tillbaka') lyft++ }
        ok(lyft >= 2 && k.varv === 0 && langst < s0 + 30, `kör man åt fel håll vänds man rätt (${lyft} gånger på 40 s) och får inget varv`)
      }
      for (const arstid of ['dag', 'jul']) {
        const l = nytt({ lage: 'tid', varv: 1, arstid, hjalpratt: true }), k = l.karts[0]
        let lyft = 0, i = 0
        for (; i < 400 / STEG && k.mal === null; i++) { l.steg({ 0: styrning({ gas: 1 }) }); for (const e of l.handelser()) if (e.typ === 'tillbaka') lyft++ }
        ok(k.mal !== null && lyft === 0, `${arstid}: hjälpratten och bara gasen räcker hela varvet, ${r1(k.mal ?? 0)} s${lyft ? `, ${lyft} lyft` : ''}`)
      }
      {
        // Slumpad körning: inget får gå sönder, och ingen hamnar utanför banan
        let ds = 0, dy = 0, langst = 0, lyft = 0, sista = null
        for (const fro of [1, 2, 3, 4]) {
          const l = nytt({ lage: 'fri', varv: 1, arstid: fro % 2 ? 'dag' : 'jul', fro }), k = l.karts[0], rnd = slump(fro * 31), sakta = folj(b, { sida: spar })
          let st = styrning(), s = k.s, y = k.y
          for (let i = 0; i < 120 / STEG; i++) {
            if (i % 40 === 0) st = rnd() < 0.55 ? null : styrning({ styr: rnd() * 2 - 1, gas: rnd() < 0.85 ? 1 : 0, broms: rnd() < 0.12 ? 1 : 0, sladd: rnd() < 0.3 })
            l.steg({ 0: st ?? sakta(k) })
            const lyftes = l.handelser().some((e) => e.typ === 'tillbaka')
            if (lyftes) lyft++
            else { const d = Math.abs(langs(b, s, k.s)); if (d > ds) { ds = d; sista = [r1(k.x), r1(k.z)] } dy = Math.max(dy, Math.abs(k.y - y)) }
            langst = Math.max(langst, iHopp(b, k.s, 0, 20) ? 0 : Math.abs(k.sida)); s = k.s; y = k.y
          }
          ok(Number.isFinite(k.x + k.y + k.z) && l.fas === 'kor', `frö ${fro}: två minuters fri körning som en galning, ${Math.round(k.strack)} m, tar aldrig slut av sig själv`)
        }
        ok(ds < 10 && dy <= 0.3 && langst < b.bredast + 6, `sträckan hoppar högst ${r2(ds)} m (${sista}) och höjden ${r2(dy)} m per steg, aldrig mer än ${r1(langst)} m från mitten, ${lyft} lyft`)
      }
    }
  }
}
