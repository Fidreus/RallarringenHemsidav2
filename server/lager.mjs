// Listorna på disken: en fil per lista i datamappen. Servern är den enda som skriver i dem.
//
// En ny version skrivs i en egen fil, trycks ner på disken och byter sedan namn. Går strömmen mitt i finns antingen den gamla eller den nya, aldrig en halv.
//   jul-varv.json          en lista. De andra heter likadant, se LISTOR i regler.mjs
//   borttagna.json         id på rader som är borttagna. De kommer inte in igen
//   kopior/2026-12-23/     filerna så som de var innan den dagens första ändring. De 14 senaste sparas
import { mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { granska, idDuger, LISTOR, ordna, VISAS } from './regler.mjs'

/** Så många skrivningar får vänta på varandra, så många dagar sparas kopior och så många borttagna id blir ihågkomna. */
const KO = 200, KOPIOR = 14, BORTTAGNA = 5000
const FILER = [...LISTOR, 'borttagna'].map((n) => `${n}.json`)

/** En rad på varje rad i filen, så att den går att läsa för den som öppnar den. */
const somText = (rader) => `{"rader":[\n${rader.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`
const idag = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-') }

async function skriv(mapp, fil, text) {
  const mal = join(mapp, fil), ny = `${mal}.ny`
  try {
    const f = await open(ny, 'w')
    try { await f.writeFile(text); await f.sync() } finally { await f.close() }
    await rename(ny, mal)
  } catch (e) { await rm(ny, { force: true }).catch(() => {}); throw e }
  // Namnbytet ska också ner på disken. Alla filsystem klarar inte det, och då räcker det som redan är gjort
  try { const m = await open(mapp, 'r'); try { await m.sync() } finally { await m.close() } } catch {}
}

/**
 * `mest` = så många rader sparas per lista. Långt fler än de tio som visas: nästa flyttar upp när en tas bort, och den som skickar in en
 * massa påhittade tider trycker inte ut de riktiga. 5000 rader är ungefär 1 MB.
 */
export function skapaLager(mapp, { mest = 5000, logg = console.error } = {}) {
  const minne = new Map(), turer = new Map()
  let vantar = 0, borttagna = null, kopierad = '', kopian = null, galler = 0, provet = null

  /** Läser en fil. Ger null om den inte finns. Går den inte att öppna blir det ett fel, och nästa fråga försöker igen. */
  const lasFil = (fil) => readFile(join(mapp, fil), 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e })
  /** Ger listan som ligger under `falt` i texten, eller null om det inte är någon. */
  const tolka = (text, falt) => { try { const v = JSON.parse(text)?.[falt]; return Array.isArray(v) ? v : null } catch { return null } }
  async function laggUndan(namn, kvar) {
    const undan = `${namn}.trasig-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}.json`
    await rename(join(mapp, `${namn}.json`), join(mapp, undan))
    logg(`${namn}.json var trasig och ligger nu i ${undan}. ${kvar} rader gick att rädda.`)
  }

  /** Läser en lista. Är innehållet trasigt läggs filen undan. */
  async function las(lista) {
    if (minne.has(lista)) return minne.get(lista)
    const text = await lasFil(`${lista}.json`)
    let rader = []
    if (text !== null) {
      const alla = tolka(text, 'rader'), hela = (alla ?? []).map((r) => granska(lista, r, 0, true).rad).filter(Boolean), sedda = new Set()
      rader = ordna(hela.filter((r) => !sedda.has(r.id) && sedda.add(r.id))).slice(0, mest)
      if (!alla || hela.length < alla.length) {
        await laggUndan(lista, rader.length)
        if (rader.length) await skriv(mapp, `${lista}.json`, somText(rader))
      }
    }
    minne.set(lista, rader)
    return rader
  }
  async function lasBorttagna() {
    if (borttagna) return borttagna
    const text = await lasFil('borttagna.json'), alla = text === null ? [] : tolka(text, 'id')
    if (!alla) await laggUndan('borttagna', 0)
    return (borttagna = new Set((alla ?? []).filter(idDuger)))
  }

  /** Det som rör samma fil görs en sak i taget. */
  function iTur(fil, gor) {
    if (vantar >= KO) return Promise.reject(Object.assign(new Error('för många väntar'), { kod: 503 }))
    vantar++
    const nu = (turer.get(fil) ?? Promise.resolve()).then(gor).finally(() => { vantar-- })
    turer.set(fil, nu.catch(() => {}))
    return nu
  }

  async function kopiera(dag) {
    const alla = join(mapp, 'kopior'), finns = await readdir(alla).catch(() => []), ny = join(alla, `${dag}.ny`)
    const filer = finns.includes(dag) ? [] : (await readdir(mapp)).filter((f) => FILER.includes(f))
    if (!filer.length) return
    await rm(ny, { recursive: true, force: true })
    await mkdir(ny, { recursive: true })
    for (const f of filer) await skriv(ny, f, await readFile(join(mapp, f)))
    await rename(ny, join(alla, dag))
    const gamla = finns.filter((f) => /^\d{4}-\d\d-\d\d$/.test(f) && f !== dag).sort().slice(0, -(KOPIOR - 1))
    for (const f of gamla) await rm(join(alla, f), { recursive: true, force: true })
  }
  /** Innan dagens första ändring läggs allt undan så som det är. Går inte det försöker nästa ändring igen, och raden sparas ändå. */
  function dagensKopia() {
    const dag = idag()
    if (dag !== kopierad) {
      kopierad = dag
      kopian = kopiera(dag).catch((e) => { kopierad = ''; logg(`Dagens kopia av listorna gick inte att spara: ${e.message}`) })
    }
    return kopian
  }

  /** Först ner på disken, sedan i minnet: det som servern har svarat ja på finns kvar. */
  async function spara(lista, rader) {
    await dagensKopia()
    try { await skriv(mapp, `${lista}.json`, somText(rader)) } catch (e) { galler = 0; throw e } // nästa fråga om det går att skriva provar på nytt
    minne.set(lista, rader)
  }
  const minnsBorttagna = (id) => iTur('borttagna', async () => {
    const alla = new Set([...(await lasBorttagna()), ...id].slice(-BORTTAGNA))
    await dagensKopia()
    await skriv(mapp, 'borttagna.json', `${JSON.stringify({ id: [...alla] })}\n`)
    borttagna = alla
  })

  return {
    /** Skapar mappen om det går, städar efter en avbruten skrivning och läser alla listor. Ger det som inte gick. */
    async oppna() {
      const fel = []
      await mkdir(mapp, { recursive: true }).catch((e) => fel.push(e.message))
      for (const [namn, las1] of [...LISTOR.map((l) => [l, () => las(l)]), ['borttagna', lasBorttagna]]) {
        await iTur(namn, async () => { await rm(join(mapp, `${namn}.json.ny`), { force: true }).catch(() => {}); await las1() }).catch((e) => fel.push(e.message))
      }
      if (!fel.length && !(await this.garAttSkriva())) fel.push(`${mapp} går inte att skriva i`)
      return fel
    },
    /** Skriver en fil lika stor som den största listan och tar bort den. Då märks också en full disk. Svaret gäller en minut, eller tio sekunder om det inte gick. */
    garAttSkriva() {
      if (Date.now() > galler) {
        galler = Infinity
        const stor = Math.max(...LISTOR.map((l) => minne.get(l)?.length ?? 0)) * 250 + 4096, fil = join(mapp, 'prov.ny')
        provet = open(fil, 'w').then(async (f) => { try { await f.writeFile(Buffer.alloc(stor)); await f.sync() } finally { await f.close() } }).then(() => true, () => false).then(async (gick) => {
          await rm(fil, { force: true }).catch(() => {})
          galler = Date.now() + (gick ? 60_000 : 10_000)
          return gick
        })
      }
      return provet
    },
    /** De tio bästa. */
    hamta: async (lista) => (minne.get(lista) ?? (await iTur(lista, () => las(lista)))).slice(0, VISAS),
    alla: (lista) => iTur(lista, () => las(lista)),
    /** Samma id en gång till ändrar ingenting men får samma svar. Detsamma gäller en rad som är borttagen. */
    lagg: (lista, rad) => iTur(lista, async () => {
      let rader = await las(lista)
      if (!rader.some((r) => r.id === rad.id) && !(await lasBorttagna()).has(rad.id)) {
        const nya = ordna([...rader, rad]).slice(0, mest)
        if (nya.includes(rad)) { await spara(lista, nya); rader = nya }
      }
      const topp = rader.slice(0, VISAS)
      return { rader: topp, plats: topp.findIndex((r) => r.id === rad.id) + 1 || null }
    }),
    /** Tar bort raderna som `valj` säger ja till, ur alla listor, och minns deras id. Ger de borttagna. */
    async taBort(valj) {
      const borta = []
      for (const lista of LISTOR) {
        await iTur(lista, async () => {
          const rader = await las(lista), bort = rader.filter(valj)
          if (!bort.length) return
          await minnsBorttagna(bort.map((r) => r.id))
          await spara(lista, rader.filter((r) => !valj(r)))
          borta.push(...bort.map((rad) => ({ lista, rad })))
        })
      }
      return borta
    },
    /** Väntar tills allt som är på gång är sparat. */
    klart: () => Promise.all(turer.values())
  }
}
