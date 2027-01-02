// Den byggda sidan. Alla filer räknas upp en gång när servern startar, och bara de går att hämta. Det som en länk pekar ut utanför mappen räknas inte.
// Därför finns det ingen väg ut ur mappen.
import { createHash } from 'node:crypto'
import { createReadStream, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { extname, join, relative, sep } from 'node:path'
import { pipeline } from 'node:stream'

const TYPER = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream'
}
/** Filerna i assets har en hash i namnet, så samma namn är alltid samma innehåll. Det andra får frågas om efter en timme. */
const cacheFor = (vag) => (vag.endsWith('.html') ? 'no-cache' : /^\/assets\/.+-[\w-]{8}\.\w+$/.test(vag) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600')

const hash = (data, sort = 'base64') => createHash('sha256').update(data).digest(sort)

/** Säkerhetshuvudena till en sida. Skripten och stilen som står direkt i den släpps igenom med sina hashar. Inget annat skript får köras, inte heller det som en proxy skjuter in. */
export function sakerhet(html) {
  const inne = (tagg) => [...html.matchAll(new RegExp(`<${tagg}(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)</${tagg}>`, 'g'))].map((m) => ` 'sha256-${hash(m[1])}'`).join('')
  return {
    'Content-Security-Policy': [
      "default-src 'none'", `script-src 'self'${inne('script')}`, `style-src 'self'${inne('style')}`, "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self' blob:",
      "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  }
}

/** Tar webbläsaren emot den här packningen? */
function tar(fraga, sort) {
  for (const del of String(fraga.headers['accept-encoding'] ?? '').toLowerCase().split(',')) {
    const [namn, ...val] = del.split(';').map((d) => d.trim())
    if (namn === sort) return !val.some((v) => /^q=0(\.0*)?$/.test(v))
  }
  return false
}

/** rallarringen.se/40 är sidan själv, som åker till nummer 40. Vilka nummer som finns på gatan vet sidan (src/app/adress.ts). */
const HUSNUMMER = /^\/\d{1,3}(\/?)$/

const SAKNAS = '<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Finns inte</title><p>Här finns ingenting. <a href="/">Till Rallarringen</a></p></html>\n'

export function laddaFiler(mapp) {
  const filer = new Map(), inne = realpathSync(mapp) + sep
  const alla = readdirSync(mapp, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).filter((f) => realpathSync(f).startsWith(inne)), finns = new Set(alla)
  for (const fil of alla) {
    if (/\.(br|gz)$/.test(fil) && finns.has(fil.slice(0, -3))) continue
    const vag = `/${relative(mapp, fil).split(sep).join('/')}`, s = statSync(fil), former = [{ fil, langd: s.size }]
    for (const [sort, slut] of [['gzip', '.gz'], ['br', '.br']]) if (finns.has(fil + slut)) former.unshift({ fil: fil + slut, langd: statSync(fil + slut).size, sort })
    // Svag etag: den packade och den opackade filen är samma innehåll
    filer.set(vag, { former, typ: TYPER[extname(fil).toLowerCase()] ?? 'application/octet-stream', cache: cacheFor(vag), etag: `W/"${hash(readFileSync(fil), 'base64url').slice(0, 22)}"`, andrad: new Date(Math.floor(s.mtimeMs / 1000) * 1000) })
  }
  const start = filer.get('/index.html')
  if (!start) throw new Error(`${mapp} saknar index.html. Bygg sidan först.`)
  filer.set('/', start)
  const huvuden = sakerhet(readFileSync(start.former.at(-1).fil, 'utf8'))

  return {
    /** Huvuden som ska med på alla svar. */
    huvuden,
    antal: alla.length,
    /** Svarar med filen, eller 404. `vag` är det som står i adressen före frågetecknet. */
    svara(fraga, svar, vag) {
      const hus = HUSNUMMER.exec(vag)
      // Sidan hämtar sina filer bredvid sig själv, så ett snedstreck efter numret måste bort
      if (hus?.[1]) return void svar.writeHead(302, { Location: vag.slice(0, -1) + fraga.url.slice(vag.length), 'Cache-Control': 'no-store', 'Content-Length': 0 }).end()
      let f
      try { f = hus ? start : filer.get(decodeURIComponent(vag)) } catch { /* trasig procentkod */ }
      if (!f) return void svar.writeHead(404, { 'Content-Type': TYPER['.html'], 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(SAKNAS) }).end(fraga.method === 'HEAD' ? undefined : SAKNAS)
      const h = { 'Cache-Control': f.cache, ETag: f.etag, 'Last-Modified': f.andrad.toUTCString(), ...(f.former.length > 1 && { Vary: 'Accept-Encoding' }) }
      const har = fraga.headers['if-none-match'], sedan = fraga.headers['if-modified-since']
      if (har ? har === '*' || har.replaceAll('W/', '').split(',').some((e) => `W/${e.trim()}` === f.etag) : sedan && Date.parse(sedan) >= +f.andrad) return void svar.writeHead(304, h).end()
      const form = f.former.find((o) => !o.sort || tar(fraga, o.sort))
      svar.writeHead(200, { ...h, 'Content-Type': f.typ, 'Content-Length': form.langd, ...(form.sort && { 'Content-Encoding': form.sort }) })
      if (fraga.method === 'HEAD') return void svar.end()
      pipeline(createReadStream(form.fil), svar, () => {}) // den som lägger på mitt i får inget mer
    }
  }
}
