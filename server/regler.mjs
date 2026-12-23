// Reglerna för en rad på topplistan. Kontraktet mellan spelet och servern står i docs/SPEL.md, under "Servern".

export const LISTOR = ['dag', 'jul'].flatMap((lage) => ['varv', 'lopp', 'bullar'].map((slag) => `${lage}-${slag}`))
/** Så många rader visar spelet. */
export const VISAS = 10
/**
 * Fortare än så går det inte att köra, i sekunder. Siffrorna ligger en bit under spelets egna, som skrivs ut av verktyg/toppprov.mjs: en tid som spelet
 * har visat får aldrig nekas här. verktyg/serverprov.mjs säger till om banan har ändrats så att de inte passar längre.
 */
export const MINST = { varv: 13.7, lopp: 41.3, bullar: 21.6 }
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
  if (!FORARE.includes(forare)) return { fel: 'forare' }
  if (typeof tid !== 'number' || !(tid > 0 && tid <= HOGST) || Math.round(tid * 1000) / 1000 !== tid) return { fel: 'tid' }
  if (!gammal && tid < MINST[lista.split('-')[1]]) return { fel: 'tid, så fort går det inte att köra' }
  if (!Number.isSafeInteger(nar) || nar < 0) return { fel: 'nar' }
  if (!SVARIGHET.includes(svarighet)) return { fel: 'svarighet' }
  if (typeof hjalpratt !== 'boolean') return { fel: 'hjalpratt' }
  // Klockan i en telefon kan gå fel. Det som ligger i framtiden sattes nu
  return { rad: { id, namn, forare, tid, nar: gammal ? nar : Math.min(nar, nu), svarighet, hjalpratt } }
}

/** Snabbast först. Vid lika tid står den kvar som var först. */
export const ordna = (rader) => [...rader].sort((a, b) => a.tid - b.tid || a.nar - b.nar)
