// Låset som alla verktyg med webbläsare delar: högst två körs samtidigt på en dator med fyra kärnor, fler på en större (SAMTIDIGT=antal väljer själv). Den som väntat längst går först, annars kan en körning bli stående medan nyare går före.
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, unlinkSync, writeSync } from 'node:fs'
import { availableParallelism, uptime } from 'node:os'
import { fileURLToPath } from 'node:url'
const mapp = fileURLToPath(new URL('../.foto/', import.meta.url)), ko = `${mapp}ko/`
/** Så många webbläsare som får vara igång på en gång. */
export const SAMTIDIGT = Math.max(1, Math.floor(Number(process.env.SAMTIDIGT)) || Math.min(6, Math.max(2, Math.floor(availableParallelism() / 4))))
/** När datorn startade. Lappar och lås som är äldre än så gäller inte, även om numret har gått till ett annat program. */
const START = Date.now() - uptime() * 1000
const lever = (p) => { try { process.kill(p, 0); return true } catch { return false } }
const bort = (f) => { try { unlinkSync(f) } catch {} }
/** Väntar på en ledig plats och ger en funktion som släpper den. */
export async function taLas() {
  mkdirSync(ko, { recursive: true })
  const lapp = `${Date.now()}-${process.pid}`
  let las
  const slapp = () => { bort(ko + lapp); if (las) bort(las); las = undefined }
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { slapp(); process.exit(1) })
  process.on('exit', slapp)
  closeSync(openSync(ko + lapp, 'w'))
  let sagt = false
  for (const t0 = Date.now(); !las;) {
    // Lappar efter program som inte finns längre räknas inte
    const forst = readdirSync(ko).sort().find((l) => (Number(l.split('-')[0]) > START && lever(Number(l.split('-')[1]))) || bort(ko + l))
    if (forst === lapp) for (let n = 1; n <= SAMTIDIGT; n++) {
      const f = `${mapp}las${n}`
      try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); las = f; break } catch {
        try { const p = Number(readFileSync(f, 'utf8')); if (p && (!lever(p) || statSync(f).mtimeMs < START)) bort(f) } catch {}
      }
    }
    if (!las && !sagt && Date.now() - t0 > 3000) { sagt = true; console.log(`Väntar på sin tur: ${readdirSync(ko).filter((l) => l < lapp).length} före i kön, och ${SAMTIDIGT} webbläsare får köra samtidigt.`) }
    if (!las) await new Promise((r) => setTimeout(r, 100))
  }
  bort(ko + lapp)
  return slapp
}
