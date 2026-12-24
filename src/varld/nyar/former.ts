/**
 * Hur varje slags fyrverkeri ser ut, i tal: farten ut, luftens broms, svansarna, färgerna. stjarnor.ts räknar banorna ur dem i vertexsteget.
 * Ren räkning utan three, så att den går att prova i Node.
 */
import type { Igang, Slag, V3 } from './typer'

/** Hur stjärnorna sprids. */
export const FORM = { boll: 0, ring: 1, hjarta: 2, gren: 3, ingen: 4 } as const

interface Utseende {
  form: number
  /** Luftens broms, per sekund: stor = ut fort och sedan nästan stilla. */
  broms: number
  /** Hur tungt stjärnorna faller, m/s². Mindre än 9,8: de lyfts av sin egen hetta och av smällens moln. */
  tyngd: number
  /** Svansens längd, sekunder. Några hundradelar är bara ögats egen tröghet. */
  svans: number
  /** Andel av stjärnorna som används, och hur många grenar de samlas i (bara palm). */
  antal: number
  grenar?: number
  /** Halva bredden på en stjärna, meter. */
  bredd: number
  /** Ljuset i huvudet och i svansen, och hur mycket svansen glittrar, 0 till 1. */
  huvud: number; ljus: number; glitter: number
  /** Olika fart ut, 0 = ett tunt skal. */
  sprid: number
  /** Andel av stjärnorna som blir en egen liten boll i mitten, i den andra färgen. */
  mitt: number
  /** Hur mycket den andra färgen tar över på slutet. */
  skifte: number
  /** Hur ojämnt de slocknar, andel av brinntiden. */
  ojamn: number
  sprak?: number
}
const U: Record<Slag, Utseende> = {
  pion: { form: FORM.boll, broms: 3.1, tyngd: 6.5, svans: 0.09, antal: 0.85, bredd: 0.17, huvud: 2.4, ljus: 1.5, glitter: 0, sprid: 0.1, mitt: 0.16, skifte: 0.9, ojamn: 0.3 },
  krysantemum: { form: FORM.boll, broms: 2.7, tyngd: 6, svans: 0.8, antal: 1, bredd: 0.13, huvud: 2.6, ljus: 1.35, glitter: 0.6, sprid: 0.12, mitt: 0, skifte: 0.75, ojamn: 0.25 },
  palm: { form: FORM.gren, broms: 1.75, tyngd: 7.5, svans: 1.25, antal: 1, grenar: 21, bredd: 0.17, huvud: 2.8, ljus: 2.2, glitter: 0.75, sprid: 0.42, mitt: 0, skifte: 0.35, ojamn: 0.3 },
  vide: { form: FORM.boll, broms: 1.8, tyngd: 6.6, svans: 2.8, antal: 0.9, bredd: 0.12, huvud: 1.3, ljus: 1.9, glitter: 1, sprid: 0.3, mitt: 0, skifte: 0.15, ojamn: 0.3 },
  ring: { form: FORM.ring, broms: 3, tyngd: 6, svans: 0.16, antal: 0.75, bredd: 0.17, huvud: 2.4, ljus: 1.4, glitter: 0, sprid: 0.03, mitt: 0.42, skifte: 0.4, ojamn: 0.2 },
  knaster: { form: FORM.boll, broms: 2.9, tyngd: 5.5, svans: 0.3, antal: 0.9, bredd: 0.13, huvud: 2.6, ljus: 1.4, glitter: 0.7, sprid: 0.28, mitt: 0, skifte: 0.2, ojamn: 0.2, sprak: 1 },
  hjarta: { form: FORM.hjarta, broms: 3, tyngd: 5, svans: 0.1, antal: 0.7, bredd: 0.17, huvud: 2.4, ljus: 1.5, glitter: 0, sprid: 0.02, mitt: 0, skifte: 0.45, ojamn: 0.15 },
  komet: { form: FORM.ingen, broms: 1, tyngd: 0, svans: 0, antal: 1, bredd: 0.12, huvud: 6, ljus: 3, glitter: 0, sprid: 0, mitt: 0, skifte: 0, ojamn: 0 },
  fontan: { form: FORM.ingen, broms: 0.9, tyngd: 9.8, svans: 0.1, antal: 1, bredd: 0.01, huvud: 4.8, ljus: 3.5, glitter: 0, sprid: 0.24, mitt: 0, skifte: 0, ojamn: 0.5 },
  smallare: { form: FORM.boll, broms: 9, tyngd: 5, svans: 0.05, antal: 0.3, bredd: 0.011, huvud: 9, ljus: 6, glitter: 0, sprid: 0.7, mitt: 0, skifte: 0.6, ojamn: 0.6 },
  snopuff: { form: FORM.boll, broms: 3.2, tyngd: 9.8, svans: 0.05, antal: 0.6, bredd: 0.02, huvud: 0.2, ljus: 0.15, glitter: 0, sprid: 0.8, mitt: 0, skifte: 0, ojamn: 0.5 }
}

/** Tal per skott i shadern: så här många rader om fyra. */
export const RADER = 16
/** Punkter längs raketens bana. */
export const PUNKTER = 8
const VIT: V3 = [1, 0.95, 0.86], SNOLJUS: V3 = [0.8, 0.88, 1]

/** Allt om ett skott som inte ändras medan det är igång. ut[bas] är första talet. Rad 0 har tiden i sitt fjärde tal, och den sätts varje bild. axel = ringens lutning eller hjärtats framsida. */
export function packa(q: Igang, axel: V3, lage: (s: Igang, t: number, ut: { x: number; y: number; z: number }) => unknown, ut: Float32Array, bas: number) {
  const u = U[q.slag], s4 = (rad: number, a: number, b: number, c: number, d: number) => { const i = bas + rad * 4; ut[i] = a; ut[i + 1] = b; ut[i + 2] = c; ut[i + 3] = d }
  const komet = q.slag === 'komet', mark = q.slag === 'fontan' || q.slag === 'smallare' || q.slag === 'snopuff', sno = q.slag === 'snopuff', farg = sno ? SNOLJUS : q.farg, farg2 = q.slag === 'knaster' ? VIT : q.farg2
  // En liten smäll har färre stjärnor, men inte lika mycket färre som den är mindre
  const antal = mark || komet ? u.antal : u.antal * Math.min(1, 0.3 + q.storlek / 22)
  s4(0, q.mx, q.my, q.mz, 0)
  s4(1, q.stig, q.langd, q.storlek, q.fro % 65536)
  s4(2, ...farg, u.form)
  s4(3, ...farg2, u.mitt)
  s4(4, u.broms, u.tyngd, u.svans, antal)
  s4(5, u.bredd * (mark ? 1 : Math.min(1, 0.55 + q.storlek / 40)), u.huvud, u.ljus, u.glitter)
  s4(6, ...axel, u.skifte)
  s4(7, u.sprid, u.ojamn, u.sprak ?? 0, u.grenar ?? 0)
  // Raketmotorn brinner ut en bit före smällen, och den sista biten går den i mörker. Kometen lyser hela vägen
  const brinn = komet ? q.stig : q.stig * 0.72, p = { x: 0, y: 0, z: 0 }
  const extra = [
    [brinn, komet ? Math.max(1.2, q.langd * 2) : Math.min(1.2, q.stig * 0.42), komet ? 0.5 : 0.75, mark && !q.vag ? 0 : komet ? 1.3 : 1], // hur länge den brinner, gnistans liv, hur gnistorna sprids, styrka
    q.slag === 'fontan' ? [1, 0, 0, 0] : [0, 0, 0, 0]
  ].flat()
  for (let k = 0; k < PUNKTER; k++) { lage(q, (q.stig * k) / (PUNKTER - 1), p); s4(8 + k, p.x, p.y, p.z, extra[k]) }
}

/** Ringen lutar olika varje gång men syns alltid som en ring från marken. Hjärtat vänder framsidan mot den som tittar: x, z är riktningen dit. */
export function axeln(q: Igang, x: number, z: number): V3 {
  const l = Math.hypot(x, z) || 1
  if (q.slag === 'hjarta') return [x / l, 0, z / l]
  const v = ((q.fro * 0.61803) % 1) * Math.PI * 2, lut = 0.45 + ((q.fro * 0.7549) % 1) * 0.6
  return [Math.sin(lut) * Math.cos(v), Math.cos(lut), Math.sin(lut) * Math.sin(v)]
}
