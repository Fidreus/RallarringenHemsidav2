// Bygger sidan för förhandsvisningen på claude.ai och skriver vilka filer som ska skickas dit.
// node verktyg/forhandsvisning.mjs [live.txt]     live.txt: filerna som redan ligger där, en per rad (list_files). Utan den räknas allt som nytt.
// Skriver .foto/forhandsvisning/dist och skicka.json: { files: [{ as, path }] }, precis som publish_files vill ha det. Gamla filer får ligga kvar, för den som har sidan öppen behöver dem.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
const rot = fileURLToPath(new URL('..', import.meta.url)), ut = join(rot, '.foto', 'forhandsvisning'), dist = join(ut, 'dist'), live = new Set(process.argv[2] ? readFileSync(process.argv[2], 'utf8').split(/\s+/).map((r) => r.replace(/^\.?\//, '')) : [])
await build({ root: rot, logLevel: 'warn', build: { outDir: dist, emptyOutDir: true } })
const sida = join(dist, 'index.html'), OM = 'En 3D-modell i webbläsaren av villagatan Rallarringen i Växjö med alla 39 husen. Kameran åker över hela gatan tills man själv tar över. Man flyger runt, går på gatan i ögonhöjd, hittar sitt hus på en karta, byter mellan sommardag och snöig jul med ljusslingor och granar, och kring nyår fyrverkerier och nedräkning till tolvslaget, och kör gokart runt gatan mot fem djur i spelet Rallarrallyt.'
writeFileSync(sida, readFileSync(sida, 'utf8').replace('</title>', `</title>\n    <meta name="claude:search" content="${OM}" />`))
const alla = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).sort()
const files = alla.map((path) => ({ as: relative(dist, path).split(sep).join('/'), path })).filter(({ as }) => as === 'index.html' || !live.has(as))
writeFileSync(join(ut, 'skicka.json'), JSON.stringify({ files }, null, 1))
console.log(`${files.length} av ${alla.length} filer ska skickas: ${join(ut, 'skicka.json')}`)
console.log('Byggs en bild eller modell i public/ om under samma namn räknas den inte som ny. Skicka den för hand då.')
