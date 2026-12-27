import type { Kvalitet } from '../varld/typer'

/** Vad webbläsaren berättar om datorn. `kort` är grafikkortets namn, tomt om det inte går att få veta. */
export interface Maskin { kort: string; minne: number; karnor: number; pekskarm: boolean }

const INGET = /swiftshader|llvmpipe|software|basic render/i
const TELEFON = /apple|adreno.{0,8}[78]\d\d/i
// Firefox säger "GTX 980, or similar" om alla nyare Nvidia-kort. Övriga Radeon sitter oftast i själva processorn.
const STARKT = /apple (m\d|gpu)|\brtx\b|gtx (9[78]0|1\d{3})|quadro|\brx ?(4[78]0|5[5-9]0|\d{4})|radeon pro|\barc\b.*\b[ab]\d{3}/i

/** Räcker datorn till för gatorna runt om också i de vanliga vyerna? En telefon som inte säger hur mycket minne den har får klara sig utan. */
export const orkarRuntom = ({ minne, pekskarm }: { minne?: number; pekskarm: boolean }) => (pekskarm ? (minne ?? 0) >= 6 : (minne ?? 8) > 4)

/** Gissar en första nivå. Mätningen i världen rättar den nedåt om den var för hög. Okänt blir mellan. */
export function gissaNiva({ kort, minne, karnor, pekskarm }: Maskin): Kvalitet {
  if (INGET.test(kort) || minne <= 3 || karnor <= 3) return 'lag'
  if (pekskarm) return TELEFON.test(kort) ? 'mellan' : 'lag'
  return STARKT.test(kort) && minne > 4 ? 'hog' : 'mellan'
}
