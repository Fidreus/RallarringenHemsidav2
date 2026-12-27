/** Bilarnas mått, utan three, så att även spelets regler och kameran kan läsa dem. */
export type Lack = 'rod' | 'vit' | 'gradd' | 'silver' | 'gra' | 'stalgra'

/** Mått i meter. fram och bak = överhäng från hjulaxeln till stötfångaren, spar = från mitten till hjulets mitt. */
export const BILMATT = {
  model3: { langd: 4.72, bredd: 1.85, hojd: 1.431, axelavstand: 2.875, fram: 0.868, bak: 0.977, spar: 0.785, hjulradie: 0.3365, lack: 'rod' as Lack },
  modelY: { langd: 4.79, bredd: 1.92, hojd: 1.624, axelavstand: 2.89, fram: 0.889, bak: 1.011, spar: 0.818, hjulradie: 0.356, lack: 'vit' as Lack },
  mini: { langd: 3.824, bredd: 1.727, hojd: 1.414, axelavstand: 2.495, fram: 0.763, bak: 0.566, spar: 0.7505, hjulradie: 0.3105, lack: 'gradd' as Lack },
  xc60: { langd: 4.714, bredd: 1.902, hojd: 1.658, axelavstand: 2.865, fram: 0.886, bak: 0.964, spar: 0.8275, hjulradie: 0.358, lack: 'silver' as Lack },
  passatgte: { langd: 4.917, bredd: 1.852, hojd: 1.497, axelavstand: 2.841, fram: 1.01, bak: 1.066, spar: 0.785, hjulradie: 0.334, lack: 'stalgra' as Lack },
  passat: { langd: 4.767, bredd: 1.832, hojd: 1.477, axelavstand: 2.791, fram: 0.874, bak: 1.102, spar: 0.78, hjulradie: 0.334, lack: 'vit' as Lack }
}
export type BilModell = keyof typeof BILMATT
/** Grannbilar som också har en högupplöst modell (<modell>_hog.glb). Den hämtas i hög kvalitet när kameran är nära. */
export const FINA: BilModell[] = ['passatgte']
/** Filen som grannens bil ritas med. Model 3 på 38 är en Long Range med egen stötfångare, 66:ans är en Performance. */
export const grannfil = (m: BilModell) => (m === 'model3' ? 'model3lr' : m)
export type Bilmatt = (typeof BILMATT)[BilModell]
/** Från modellens origo, mitt mellan axlarna, till bilens mitt. */
export const tillMitten = (m: Bilmatt) => (m.fram - m.bak) / 2
/** Måtten som trafiken i varld/liv vill ha dem: origo mitt under bilen, `fram` = därifrån till framaxeln. */
export const fordonsmatt = (modell: BilModell) => { const m = BILMATT[modell]; return { langd: m.langd, bredd: m.bredd, hjulbas: m.axelavstand, hojd: m.hojd, fram: m.axelavstand / 2 - tillMitten(m) } }
