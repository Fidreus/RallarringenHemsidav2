/**
 * Andrum medan något byggs, så att sidan inte låser sig. Det mesta byggs innan bilden visas eller när någon väntar på det, och då räcker det att släppa fram
 * webbläsaren ibland. Trakten hämtas också av sig själv medan man tittar på gatan (`Varld.#hamtaRuntom`). Då får varje bild bara en liten bit av arbetet.
 */

/** Släpper fram webbläsaren till nästa bild. Klockan behövs när fliken ligger i bakgrunden, då kommer inga bildrutor. */
export const andrum = () => new Promise<void>((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r) }) })

/** Så många ms av varje bild får gå åt i bakgrunden: en bild varar i 16, och själva bilden tar några av dem. */
const SMATT = 5
let vila: (() => Promise<void>) | null = null
/** Det som byggs härnäst får ta tid men inte märkas: efter varje bit väntas `mellan` in. null = så fort det går, för den som väntar på det. */
export const byggIBakgrunden = (mellan: (() => Promise<void>) | null) => { vila = mellan }

/** Ger en funktion att vänta på mellan två steg i ett bygge. Den släpper bara fram webbläsaren när det gått `ms` sedan sist. */
export function andningspaus(ms = 12) {
  let t = performance.now()
  return async () => {
    if (performance.now() - t < (vila ? SMATT : ms)) return
    await (vila ? vila() : new Promise((r) => setTimeout(r)))
    t = performance.now()
  }
}
