// Lägger färdigpackade kopior (.br och .gz) bredvid filerna i den byggda sidan, där det blir mindre. Körs en gång när bilden byggs.
//   node server/komprimera.mjs dist
import { readdirSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants as k, gzip } from 'node:zlib'

const mapp = process.argv[2] ?? 'dist'
const filer = readdirSync(mapp, { recursive: true }).filter((f) => /\.(js|css|html|json|svg|txt|glb|bin|wasm)$/.test(f)).map((f) => join(mapp, f))
let fore = 0, efter = 0
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let fil; (fil = filer.pop());) {
    const data = await readFile(fil), br = await promisify(brotliCompress)(data, { params: { [k.BROTLI_PARAM_QUALITY]: 11, [k.BROTLI_PARAM_SIZE_HINT]: data.length } }), gz = await promisify(gzip)(data, { level: 9 })
    for (const [slut, packad] of [['br', br], ['gz', gz]]) if (packad.length < data.length * 0.95) await writeFile(`${fil}.${slut}`, packad)
    fore += data.length
    efter += Math.min(data.length, br.length)
  }
}))
const mb = (n) => (n / 1e6).toFixed(1)
console.log(`Packade ${mb(fore)} MB till ${mb(efter)} MB.`)
