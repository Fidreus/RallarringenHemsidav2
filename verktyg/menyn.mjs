// Raden under bilden är smal, och det som inte får plats där ligger bakom "Meny". Spelen ligger också bakom knappen "Spel", på alla skärmar. Proven klickar därför härigenom:
// knappen i raden om den syns, annars öppnas rutan den ligger i först. `s` är en sida eller en ram, och `finger` trycker i stället för att klicka.
const SPELEN = /^(Kör gokart|Snöbollskrig|Vattenkrig)$/
const tryck = (l, finger) => l[finger ? 'tap' : 'click']()
const knappen = (s, namn) => s.getByRole('button', { name: namn, exact: true })
export const menyOppen = (s) => s.evaluate(() => document.querySelector('.menyknapp')?.getAttribute('aria-expanded') === 'true')
/** Går det att se och trycka på just nu? Det som ligger i en ruta som håller på att stängas räknas inte, fast det syns en stund till. */
export const syns = async (s, l) => (await l.isVisible()) && l.evaluate((e) => [['.meny', '.menyknapp'], ['.spelval', '.spelaknapp']].every(([ruta, knapp]) => !e.closest(ruta) || document.querySelector(knapp)?.getAttribute('aria-expanded') === 'true'))

/** Väntar tills `l` eller menyknappen syns: raden är borta en stund efter ett spel. `or()` går inte, den kan stanna på något gömt. */
async function iRaden(s, l) {
  for (const t0 = Date.now(); !(await l.isVisible()) && !(await s.locator('.menyknapp').isVisible()) && Date.now() - t0 < 15000;) await new Promise((r) => setTimeout(r, 100))
}
export async function oppnaMeny(s, { finger } = {}) {
  if (!(await menyOppen(s))) await tryck(s.locator('.menyknapp'), finger)
  await s.locator('.meny').waitFor()
}
export async function stangMeny(s, { finger } = {}) {
  if (await menyOppen(s)) await tryck(s.locator('.menyknapp'), finger)
  await s.locator('.meny').waitFor({ state: 'hidden' })
}
/** Tar fram det `l` pekar på, genom att öppna menyn om det inte redan syns. Menyn lämnas öppen. */
export async function fram(s, l, o) {
  await iRaden(s, l)
  if (!(await syns(s, l))) await oppnaMeny(s, o)
  await l.waitFor()
  return l
}
/** Klickar på knappen med exakt det namnet, var den än ligger. */
export async function valj(s, namn, o = {}) {
  const k = knappen(s, namn)
  await iRaden(s, k)
  if (!(await syns(s, k))) {
    const spel = s.locator('.spelaknapp')
    if (SPELEN.test(namn) && (await spel.isVisible())) {
      await tryck(spel, o.finger)
      // Knappen i rutan har också en rad om spelet, och den kan höra till namnet
      return tryck(s.locator('.spelval').getByRole('button', { name: new RegExp(`^${namn}`) }), o.finger)
    }
    await oppnaMeny(s, o)
  }
  await tryck(k, o.finger)
}
/** Årstid eller högtid: i växeln i raden om den finns där, annars under Årstid eller Högtider i menyn. Raden har bara den högtid som visas eller pågår. */
export async function valjArstid(s, namn, o = {}) {
  const hasText = new RegExp(`^${namn}$`), rad = s.locator('.rad .vaxel label', { hasText })
  await iRaden(s, rad)
  if (await rad.isVisible()) return tryck(rad, o.finger)
  await tryck(await fram(s, s.locator('.meny :is(.vaxel, .hogtider) label', { hasText }), o), o.finger)
}
/** Finns knappen för den som letar efter den? Stänger menyn igen om den öppnades för att se efter. */
export async function finns(s, namn, o) {
  const var_ = await menyOppen(s), k = knappen(s, namn)
  await fram(s, k, o)
  if (!var_) await stangMeny(s, o)
  return true
}
