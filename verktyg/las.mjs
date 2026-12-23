// Samma lås som foto-, serie- och provverktygen: högst två webbläsare körs samtidigt.
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs'
const mapp = new URL('../.foto/', import.meta.url).pathname
/** Väntar på en ledig plats och ger en funktion som släpper den. */
export async function taLas() {
  mkdirSync(mapp, { recursive: true })
  let las
  for (; !las;) {
    for (const n of [1, 2]) {
      const f = `${mapp}las${n}`
      try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); las = f; break } catch {
        try { const p = Number(readFileSync(f, 'utf8')); try { process.kill(p, 0) } catch { if (p) unlinkSync(f) } } catch {}
      }
    }
    if (!las) await new Promise((r) => setTimeout(r, 300))
  }
  const slapp = () => { try { unlinkSync(las) } catch {} }
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { slapp(); process.exit(1) })
  process.on('exit', slapp)
  return slapp
}
