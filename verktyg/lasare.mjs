// Webbläsaren som alla prov- och fotoverktyg startar. Har datorn ett grafikkort är det kortet som ritar. Annars, som i en molnsession, ritar processorn.
// GRAFIK=mjuk låter alltid processorn rita, GRAFIK=kort stannar i stället för att falla tillbaka på den. Vad den här datorn klarar: node verktyg/dator.mjs
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)

/** Playwright: helst den i verktyg/node_modules (npm run verktyg), annars den som är angiven i PLAYWRIGHT eller den som finns i molnsessionen. */
export const pw = (() => {
  for (const q of ['playwright', process.env.PLAYWRIGHT, '/opt/node22/lib/node_modules/playwright']) if (q) try { return require(q) } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e }
  console.error('Playwright saknas. Kör "npm run verktyg" i projektmappen en gång, det hämtar Playwright och en egen Chromium.')
  process.exit(2)
})()

const PROCESSORN = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
/** Vägarna till grafikkortet, den bästa först. Bara den fulla Chromium kan använda kortet utan fönster, därför channel. */
const KORTET = ({ darwin: ['metal'], win32: ['d3d11'], linux: ['vulkan', 'gl-egl'] }[process.platform] ?? []).map((vag) => ({
  channel: 'chromium', args: ['--use-gl=angle', `--use-angle=${vag}`, '--ignore-gpu-blocklist', '--enable-gpu', '--force_high_performance_gpu', '--enable-unsafe-webgpu', ...(vag === 'vulkan' ? ['--enable-features=Vulkan,CDPScreenshotNewSurface', '--disable-vulkan-surface'] : [])]
}))
/** I Linux syns det direkt om det finns något kort att prova. */
const finnsKort = () => process.platform !== 'linux' || ['/dev/dri', '/dev/nvidiactl', '/dev/dxg'].some((f) => existsSync(f))

/** Vad som ritar i en startad webbläsare, till exempel "ANGLE (NVIDIA, NVIDIA GeForce …)". Tomt när WebGL 2 saknas. */
export async function ritar(lasare) {
  const s = await lasare.newPage()
  try { return await s.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), i = g?.getExtension('WEBGL_debug_renderer_info'); return g ? String(g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : '' }) } finally { await s.close() }
}
export const arProcessorn = (namn) => !namn || /swiftshader|llvmpipe|softpipe|lavapipe|basic render/i.test(namn)

/** Startar webbläsaren för sidor med 3D. args läggs till sist. lasare.kort är grafikkortets namn, eller null när processorn ritar. */
export async function startaLasare(args = []) {
  const val = process.env.GRAFIK ?? 'auto'
  if (!['auto', 'kort', 'mjuk'].includes(val)) { console.error(`GRAFIK=${val} finns inte. Välj auto, kort eller mjuk.`); process.exit(2) }
  const miss = []
  if (val !== 'mjuk' && (val === 'kort' || finnsKort())) for (const q of KORTET) {
    let l
    try {
      l = await pw.chromium.launch({ ...q, args: [...q.args, ...args] })
      const namn = await ritar(l)
      if (!arProcessorn(namn)) return Object.assign(l, { kort: namn })
      miss.push(`${q.args[1]}: ${namn || 'ingen WebGL 2'}`)
    } catch (e) { miss.push(`${q.args[1]}: ${String(e.message ?? e).split('\n')[0]}`) }
    await l?.close().catch(() => {})
  }
  if (val === 'kort') throw new Error(`Grafikkortet gick inte att använda.\n  ${miss.join('\n  ')}`)
  if (miss.length) console.log(`Grafikkortet gick inte att använda, processorn ritar i stället (${miss.join('; ')})`)
  return Object.assign(await pw.chromium.launch({ args: [...PROCESSORN.args, ...args] }), { kort: null })
}
