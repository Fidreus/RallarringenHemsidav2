// Låset som alla verktyg med webbläsare delar: högst två körs samtidigt. Den som väntat längst går först, annars kan en körning bli stående medan nyare går före.
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, unlinkSync, writeSync } from 'node:fs'
const mapp = new URL('../.foto/', import.meta.url).pathname, ko = `${mapp}ko/`
const lever = (p) => { try { process.kill(p, 0); return true } catch { return false } }
const bort = (f) => { try { unlinkSync(f) } catch {} }
/** Väntar på en ledig plats och ger en funktion som släpper den. */
export async function taLas() {
  mkdirSync(ko, { recursive: true })
  const lapp = `${Date.now()}-${process.pid}`
  let las
  const slapp = () => { bort(ko + lapp); if (las) bort(las); las = undefined }
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { slapp(); process.exit(1) })
  process.on('exit', slapp)
  closeSync(openSync(ko + lapp, 'w'))
  for (; !las;) {
    // Lappar efter program som inte finns längre räknas inte
    const forst = readdirSync(ko).sort().find((l) => lever(Number(l.split('-')[1])) || bort(ko + l))
    if (forst === lapp) for (const n of [1, 2]) {
      const f = `${mapp}las${n}`
      try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); las = f; break } catch {
        try { const p = Number(readFileSync(f, 'utf8')); if (p && !lever(p)) bort(f) } catch {}
      }
    }
    if (!las) await new Promise((r) => setTimeout(r, 100))
  }
  bort(ko + lapp)
  return slapp
}
