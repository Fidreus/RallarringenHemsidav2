// Reglerna för en rad på topplistan. Kontraktet mellan spelet och servern står i docs/SPEL.md, under "Servern".

/**
 * Banorna, deras listor och gränsen för var och en: fortare än så går det inte att köra, i sekunder. Siffrorna ligger en bit under spelets egna
 * (`minstaTider`, gatans skrivs ut av verktyg/toppprov.mjs): en tid som spelet har visat får aldrig nekas här. verktyg/serverprov.mjs säger till
 * om banan har ändrats så att de inte passar längre.
 *
 * Stora varvets gräns ligger strax under spelets egen `minstaTider`, som ger 126,8 s i alla årstider. Serverprovet säger ifrån om banan ändras.
 */
export const BANOR = {
  gatan: { varv: 13.7, lopp: 41.6, bullar: 21.6 },
  stora: { varv: 126, lopp: 126 }
}
/** En fil per lista. Gatans sex heter som de alltid har gjort och står först, andra banor har sitt id sist: `jul-varv-stora`. */
const GOKART = Object.entries(BANOR).flatMap(([bana, g]) => ['dag', 'jul'].flatMap((lage) => Object.keys(g).map((slag) => `${lage}-${slag}${bana === 'gatan' ? '' : `-${bana}`}`)))
/**
 * Snöbollskriget: flest poäng i en match, en lista per årstid och svårighet, `jul-snokrig-lugn`. `hogst` = fler egna poäng än så hinner
 * ingen få på en match. En poäng som spelet har visat får aldrig nekas här. verktyg/serverprov.mjs säger till om gränsen inte räcker.
 */
export const KRIG = { hogst: 225, figurer: ['tofsen', 'luvan', 'flatan', 'rutan'] }
export const LISTOR = [...GOKART, ...['dag', 'jul'].flatMap((lage) => ['lugn', 'lagom', 'vild'].map((s) => `${lage}-snokrig-${s}`))]
/** Så många rader visar spelet. */
export const VISAS = 10
export const HOGST = 3600
const FORARE = ['rav', 'alg', 'igelkott', 'skata', 'ekorre', 'gravling'], SVARIGHET = ['lugn', 'lagom', 'vild', null]

/**
 * Går namnet att visa för hela gatan? Tecken som den här versionen av Node inte känner till släpps igenom: de kan vara nya emojier.
 * Styrtecken, osynliga tecken, trasiga tecken och höga staplar av accenter gör det inte. Samma sak som `rensaNamn` i spelets topplista.ts.
 */
const namnDuger = (n) => typeof n === 'string' && [...n].length <= 14 && n === n.trim() && !/[^\S ]|[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]|(?!\uFE0F)\p{Default_Ignorable_Code_Point}|\u2800|\p{M}{3}/u.test(n) && (!n || /[^\p{M} ]/u.test(n))
/** Bara sådana id som spelet självt hittar på. De skrivs in i kommandon när en rad ska bort, så inget som betyder något för ett skal får komma in. */
export const idDuger = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(id)

/**
 * Kontrollerar en rad utifrån. Ger { rad } med bara de kända fälten, eller { fel } med orsaken.
 * `gammal` = raden är redan sparad. Då spelar det ingen roll om gränserna för tiden har ändrats sedan dess.
 */
export function granska(lista, v, nu = Date.now(), gammal = false) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { fel: 'raden är inget objekt' }
  const { id, namn, forare, tid, nar, svarighet, hjalpratt } = v
  if (!idDuger(id)) return { fel: 'id' }
  if (!namnDuger(namn)) return { fel: 'namn' }
  if (lista.split('-')[1] === 'snokrig') return granskaKrig(v, nu, gammal)
  if (!FORARE.includes(forare)) return { fel: 'forare' }
  if (typeof tid !== 'number' || !(tid > 0 && tid <= HOGST) || Math.round(tid * 1000) / 1000 !== tid) return { fel: 'tid' }
  const [, slag, bana = 'gatan'] = lista.split('-')
  if (!gammal && tid < BANOR[bana][slag]) return { fel: 'tid, så fort går det inte att köra' }
  if (!Number.isSafeInteger(nar) || nar < 0) return { fel: 'nar' }
  if (!SVARIGHET.includes(svarighet)) return { fel: 'svarighet' }
  if (typeof hjalpratt !== 'boolean') return { fel: 'hjalpratt' }
  // Klockan i en telefon kan gå fel. Det som ligger i framtiden sattes nu
  return { rad: { id, namn, forare, tid, nar: gammal ? nar : Math.min(nar, nu), svarighet, hjalpratt } }
}

/** Resten av en rad i snöbollskriget. `id` och `namn` är redan kontrollerade. */
function granskaKrig({ id, namn, figur, poang, nar }, nu, gammal) {
  if (!KRIG.figurer.includes(figur)) return { fel: 'figur' }
  if (!Number.isSafeInteger(poang) || poang < 1) return { fel: 'poang' }
  if (!gammal && poang > KRIG.hogst) return { fel: 'poang, så många går det inte att få' }
  if (!Number.isSafeInteger(nar) || nar < 0) return { fel: 'nar' }
  return { rad: { id, namn, figur, poang, nar: gammal ? nar : Math.min(nar, nu) } }
}

/** Snabbast först, i snöbollskriget flest poäng först. Vid lika står den kvar som var först. En lista har bara ett slags rader. */
export const ordna = (rader) => [...rader].sort((a, b) => ('poang' in a ? b.poang - a.poang : a.tid - b.tid) || a.nar - b.nar)
