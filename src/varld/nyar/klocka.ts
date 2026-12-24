/** Nyårets klocka: riktig tid i Växjö, så att tolvslaget kommer samtidigt för alla som tittar. Ren räkning utan three. */

/** ?klocka=2026-12-31T23:59:30 låtsas att sidan öppnades just då (svensk tid). För prov och för den som vill se nyårsafton i förväg. */
const start = (() => {
  const m = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('klocka'), t = m ? Date.parse(/[Z+]|-\d\d:\d\d$/.test(m.slice(10)) ? m : `${m}+01:00`) : NaN
  return Number.isNaN(t) ? 0 : t - Date.now()
})()
/** `skift` i millisekunder: fotoverktyget och proven flyttar fram klockan med det. */
export const klocka = { skift: start, nu: () => Date.now() + klocka.skift }

const TIMME = 3600e3
/** Tolvslaget som är närmast, före eller efter. Runt nyår gäller vintertid i Sverige: en timme före UTC. */
export function narmasteTolvslag(nu: number) {
  const ar = new Date(nu).getUTCFullYear(), forra = Date.UTC(ar - 1, 11, 31, 23), nasta = Date.UTC(ar, 11, 31, 23)
  return nu - forra < nasta - nu ? forra : nasta
}
/** Året som börjar vid tolvslaget. */
export const nyttAr = (tolvslag: number) => new Date(tolvslag + TIMME).getUTCFullYear()
/** Nyårstemat är standard från 29 december till och med 1 januari. Samma gränser räknas i index.html, så att laddningsbilden har rätt färg direkt. */
export const arNyar = (nu: number) => { const d = nu - narmasteTolvslag(nu); return d >= -3 * 24 * TIMME && d < 24 * TIMME }
