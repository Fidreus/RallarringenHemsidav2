// Reglerna för ett besök i statistiken: vad som får komma in från sidan (src/app/statistik.ts) och vad det heter. Allt som duger står här och
// ingen annanstans. verktyg/serverprov.mjs jämför med listorna i src/, så att en ny vy, högtid, bana eller ett nytt spel inte glöms.
import { BANOR } from './regler.mjs'

export const ENHETER = ['mobil', 'surfplatta', 'dator']
export const NIVAER = ['lag', 'mellan', 'hog']
const SPEL = ['gokart', 'snokrig']
/** Det som besökaren kan ha gjort. Listan är de värden som duger, null = koden står för sig själv. */
export const KODER = {
  /** Årstiden som valdes. Sommar heter dag. */
  lage: ['dag', 'vinter', 'jul', 'nyar'],
  vy: ['hela', 'livet', 'langs', 'taken', 'granen'],
  folj: ['sigge', 'vegas', 'katt12', 'nisse', 'tomte', 'skottare', 'klippare', 'lastare', 'v70', 'ladcykel', 'hare', 'radjur', 'firare', 'himlen'],
  /** Gatans husnummer: 1 till 7 på ena sidan, 2 till 70 på den andra. */
  hus: [1, 3, 5, 7, ...Array.from({ length: 35 }, (_, i) => 2 * i + 2)],
  /** Gick på gatan. */
  ga: null,
  /** Öppnade spelet, eller startade det när en länk hade öppnat det. */
  spel: SPEL,
  /** Startade gokarten: bana och spelläge. */
  kor: Object.keys(BANOR).flatMap((bana) => ['lopp', 'tid', 'fri'].map((lage) => `${bana}-${lage}`)),
  /** Startade en match i snöbollskriget: svårigheten. */
  krig: ['lugn', 'lagom', 'vild'],
  /** Kom i mål, eller spelade matchen till slut. */
  klart: SPEL,
  /** Tryckte på Tolvslaget, och slog på ljudet från fyrverkerierna. Att sidan är framme vid det riktiga tolvslaget räknas inte. */
  tolv: null,
  ljud: null,
  kvalitet: [...NIVAER, 'auto'],
  /** Det som krånglade: webbläsaren klarar inte 3D, bilden försvann, något annat fel, spelet eller nyår gick inte att hämta. */
  fel: ['saknas', 'forlorad', 'fel', 'spel', 'nyar']
}
/** Så många saker ur ett besök sparas, och så länge räknas det i sekunder. */
export const MEST_SPAR = 120, LANGST = 6 * 3600
/** Så heter de sidor som besökarna kom ifrån när det är något annat än ett vanligt värdnamn, och när det blivit för många olika. */
export const ANDRA = 'andra'
/** Sidor som så många använder att de inte säger något om vem som kom, med namnet de får här. Bara de står i raden om ett enskilt besök. Vad de heter för ägaren står i statistik.html. */
const SIDOR = {
  'facebook.com': /(^|\.)facebook\.com$|^com\.facebook\.katana$/, 'messenger.com': /(^|\.)messenger\.com$|^com\.facebook\.orca$/, 'instagram.com': /(^|\.)instagram\.com$|^com\.instagram\.android$/,
  'whatsapp.com': /(^|\.)whatsapp\.com$|^com\.whatsapp$/, 'gmail.com': /^com\.google\.android\.gm$|^mail\.google\.com$/, 'google.com': /(^|\.)google\.(com|[a-z]{2}|com?\.[a-z]{2})$|^com\.google\.android\.googlequicksearchbox$/,
  'bing.com': /(^|\.)bing\.com$/, 'duckduckgo.com': /(^|\.)duckduckgo\.com$|^com\.duckduckgo\.mobile\.android$/, 'x.com': /^t\.co$|(^|\.)(x|twitter)\.com$|^com\.twitter\.android$/, 'github.com': /(^|\.)github\.com$/
}
export const KANDA = Object.keys(SIDOR)

const heltal = (v, hogst) => (typeof v === 'number' && v >= 0 ? Math.min(Math.round(v), hogst) : null)

/** Värdnamnet man kom ifrån. `egen` = sidans egen adress. En ip-adress skrivs aldrig ner, inte heller en som ligger i ett namn, och inte namnet på en dator hemma eller på jobbet. */
function varifran(v, egen) {
  const rensa = (n) => String(n ?? '').toLowerCase().replace(/:\d+$/, '').replace(/^(www|m)\.(?=.+\.)/, ''), namn = typeof v === 'string' ? rensa(v) : ''
  if (!namn || namn === rensa(egen)) return ''
  const kand = KANDA.find((s) => SIDOR[s].test(namn)), duger = namn.length <= 60 && /^([a-z0-9_-]+\.)+[a-z][a-z0-9-]+$/.test(namn) && !/(\d+[.-]){3}\d|\.(local|lan|home|internal|arpa)$/.test(namn)
  return kand ?? (duger ? namn : ANDRA)
}

/**
 * Kontrollerar ett besök utifrån. Ger { besok } med bara de kända fälten, eller { fel } med orsaken. Okända saker i `spar` hoppas över.
 * Husnumren finns kvar här. Det är statistik.mjs som räknar dem i dagens summa och tar bort dem ur besöket.
 */
export function granskaBesok(v, egen) {
  if (!v || typeof v !== 'object' || v.v !== 1) return { fel: 'v' }
  if (typeof v.id !== 'string' || !/^[0-9a-f]{16}$/.test(v.id)) return { fel: 'id' }
  const sek = heltal(v.sek, LANGST)
  if (sek === null) return { fel: 'sek' }
  if (!ENHETER.includes(v.enhet)) return { fel: 'enhet' }
  const spar = []
  for (const [nar, kod, varde] of (Array.isArray(v.spar) ? v.spar : []).filter(Array.isArray).slice(0, MEST_SPAR)) {
    const duger = typeof kod === 'string' && Object.hasOwn(KODER, kod) && heltal(nar, LANGST) !== null && (!KODER[kod] || KODER[kod].includes(varde))
    if (duger) spar.push([heltal(nar, LANGST), kod, KODER[kod] && varde])
  }
  return { besok: { id: v.id, sek, borta: v.borta === true, enhet: v.enhet, fran: varifran(v.fran, egen), laddat: heltal(v.laddat, 600), niva: NIVAER.includes(v.niva) ? v.niva : null, spar } }
}
