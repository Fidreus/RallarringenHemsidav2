// Hämtar fria (CC0) texturer, himlar och modeller från Poly Haven enligt tillgangar/*.json.
// Kör: node scripts/hamta-tillgangar.mjs [modul ...]
// En textur kan också anges som ["1k", "diff", "nor"] när bara vissa av kartorna diff, nor och arm behövs.
// Format: { "texturer": { "<poly haven-id>": "1k" }, "himlar": { "<id>": "2k" }, "modeller": { "<id>": "1k" } }
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const rot = join(dirname(fileURLToPath(import.meta.url)), '..')
const ut = join(rot, 'public/tillgangar')
const bara = process.argv.slice(2)
const H = { 'user-agent': 'rallarringen-assets/1.0' }

async function hamta(url, fil) {
  if (existsSync(fil)) return
  const r = await fetch(url, { headers: H })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  mkdirSync(dirname(fil), { recursive: true })
  writeFileSync(fil, Buffer.from(await r.arrayBuffer()))
  console.log(fil.replace(rot + '/', ''))
}
const filer = async (id) => (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: H })).json()

for (const f of readdirSync(join(rot, 'tillgangar')).filter((f) => f.endsWith('.json') && (!bara.length || bara.includes(f.replace('.json', ''))))) {
  const m = JSON.parse(readFileSync(join(rot, 'tillgangar', f), 'utf8'))
  for (const [id, val] of Object.entries(m.texturer ?? {})) {
    const [res, ...kartor] = [val].flat(), a = await filer(id), mapp = join(ut, 'texturer', id)
    for (const [namn, kalla] of [['diff', 'Diffuse'], ['nor', 'nor_gl'], ['arm', 'arm']]) {
      if (!kartor.length || kartor.includes(namn)) await hamta(a[kalla][res].jpg.url, join(mapp, `${namn}.jpg`))
    }
  }
  for (const [id, res] of Object.entries(m.himlar ?? {})) await hamta((await filer(id)).hdri[res].hdr.url, join(ut, 'himlar', `${id}.hdr`))
  for (const [id, res] of Object.entries(m.modeller ?? {})) {
    const g = (await filer(id)).gltf[res].gltf, mapp = join(ut, 'modeller', id)
    await hamta(g.url, join(mapp, `${id}.gltf`))
    for (const [p, x] of Object.entries(g.include ?? {})) await hamta(x.url, join(mapp, p))
  }
}
