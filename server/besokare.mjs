// Vem som skickar, för att kunna stoppa den som skickar för ofta. Adressen finns bara i minnet och hamnar aldrig i någon fil eller logg.
import { isIP } from 'node:net'

/** Så här får LITA_PA_PROXY se ut. Tomt = ingen proxy framför, då gäller anslutningens egen adress. */
export const PROXYER = ['', 'traefik', 'cloudflare']

/** ipv6 som åtta tal. */
function tal(adress) {
  const a = adress.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, ...d) => `${((+d[0] << 8) | +d[1]).toString(16)}:${((+d[2] << 8) | +d[3]).toString(16)}`)
  const [fram, bak] = a.split('::').map((d) => (d ? d.split(':') : []))
  return [...fram, ...(bak ? Array(8 - fram.length - bak.length).fill('0') : []), ...(bak ?? [])].map((h) => parseInt(h, 16))
}

/** Samma adress skrivs alltid likadant. Ger null om det inte är någon adress. */
export function tolka(text) {
  const a = String(text ?? '').trim().replace(/%.*$/, ''), sort = isIP(a)
  if (sort !== 6) return sort ? { v4: a.split('.').map(Number) } : null
  const t = tal(a)
  return t.slice(0, 5).every((n) => !n) && t[5] === 0xffff ? { v4: [t[6] >> 8, t[6] & 255, t[7] >> 8, t[7] & 255] } : { v6: t }
}

/** Ett privat nät, alltså en granne på dockernätet eller hemma. */
export function privat({ v4, v6 }) {
  if (v4) return v4[0] === 10 || v4[0] === 127 || (v4[0] === 172 && v4[1] >> 4 === 1) || (v4[0] === 192 && v4[1] === 168)
  return v6[0] >> 9 === 0x7e || v6[0] >> 6 === 0x3fa || (v6.slice(0, 7).every((n) => !n) && v6[7] === 1)
}

/** En abonnent har minst ett helt /64 i ipv6, så där räknas hela nätet som ett håll. */
const hall = ({ v4, v6 }) => (v4 ? v4.join('.') : v6.slice(0, 4).map((n) => n.toString(16)).join(':'))

/**
 * Varifrån kommer anropet? Huvudena går att hitta på för den som når servern direkt. De gäller därför bara när inställningen säger det
 * och anropet kommer från ett privat nät, alltså från proxyn.
 */
export function varifran(fraga, proxy = '') {
  const egen = tolka(fraga.socket.remoteAddress)
  if (!egen) return 'okänd'
  if (!proxy || !privat(egen)) return hall(egen)
  // Traefik lägger till adressen den själv ser sist i raden. Det som står före kan vara påhittat
  const sagd = proxy === 'cloudflare' ? fraga.headers['cf-connecting-ip'] : fraga.headers['x-forwarded-for']?.split(',').at(-1)
  return hall(tolka(sagd) ?? egen)
}

/** Den som hyr eller lånar ett större nät i ipv6 får ofta ett /48, och där ryms 65 536 håll. */
const natet = (hall) => hall.split(':').slice(0, 3).join(':')

const MINUT = 60_000, DYGN = 24 * 60 * MINUT
/**
 * Vilka som räknas ihop, hur många rader de får skicka och på hur lång tid. Det sista är alla besökare tillsammans.
 * Taket per dygn ska vara lägre än antalet rader som sparas per lista (lager.mjs): då hinner ingen trycka ut alla riktiga tider innan nästa dagskopia är tagen.
 */
export const granser = (perMinut = 120, perDygn = 3000) => [
  [(hall) => hall, 10, MINUT], [(hall) => hall, 200, DYGN],
  [natet, 30, MINUT], [natet, 300, DYGN],
  [() => 'alla', perMinut, MINUT], [() => 'alla', perDygn, DYGN]
]

/** Håller reda på gränserna. Det som nekas räknas inte. Minns högst `mest` håll per gräns: är det fullt glöms den som skickade för längst sedan. */
export function skapaSparr(regler = granser(), mest = 5000) {
  const minns = regler.map(() => new Map())
  /** Ger 0 om det går bra, annars hur många sekunder det är kvar. */
  return (hall, nu = Date.now()) => {
    const vem = regler.map(([vilka]) => vilka(hall)), nyss = regler.map(([, , tid], i) => (minns[i].get(vem[i]) ?? []).filter((t) => t > nu - tid))
    const kvar = Math.max(...regler.map(([, antal, tid], i) => (nyss[i].length >= antal ? nyss[i].at(-antal) + tid - nu : 0)))
    if (kvar > 0) return Math.ceil(kvar / 1000)
    minns.forEach((m, i) => {
      m.delete(vem[i])
      m.set(vem[i], [...nyss[i], nu])
      if (m.size > mest) m.delete(m.keys().next().value)
    })
    return 0
  }
}

/** Högst `mest` anrop på gång samtidigt från samma nät, så att ingen ensam tar alla platser. En webbläsare hämtar hela sidan med ungefär 80. */
export function skapaPlatser(mest = 200) {
  const tagna = new Map()
  /** Ger en funktion som lämnar tillbaka platsen, eller null om det är fullt. */
  return (hall) => {
    const nat = natet(hall), antal = tagna.get(nat) ?? 0
    if (antal >= mest) return null
    tagna.set(nat, antal + 1)
    return () => { const kvar = tagna.get(nat) - 1; if (kvar) tagna.set(nat, kvar); else tagna.delete(nat) }
  }
}
