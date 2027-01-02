// Så skrivs alla filer i datamappen, både topplistan (lager.mjs) och statistiken (statistik.mjs).
import { open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'

/** Datumet här (TZ), `bort` dagar bakåt: 2026-12-23. */
export function datum(ms = Date.now(), bort = 0) {
  const d = new Date(ms)
  d.setDate(d.getDate() - bort)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

/**
 * En ny version skrivs i en egen fil, trycks ner på disken och byter sedan namn. Går strömmen mitt i finns antingen den gamla eller den nya, aldrig en halv.
 * `slut` = så slutar den egna filens namn tills den är klar. `mode` = vem som får läsa den.
 */
export async function skriv(mapp, fil, text, { slut = '.ny', mode } = {}) {
  const mal = join(mapp, fil), ny = mal + slut
  try {
    const f = await open(ny, 'w', mode)
    try { await f.writeFile(text); await f.sync() } finally { await f.close() }
    await rename(ny, mal)
  } catch (e) { await rm(ny, { force: true }).catch(() => {}); throw e }
  // Namnbytet ska också ner på disken. Alla filsystem klarar inte det, och då räcker det som redan är gjort
  try { const m = await open(mapp, 'r'); try { await m.sync() } finally { await m.close() } } catch {}
}
