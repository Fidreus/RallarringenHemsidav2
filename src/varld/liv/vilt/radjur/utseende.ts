/**
 * Hur rådjuren ser ut: europeiskt rådjur, get och bock, i sommar- och vinterpäls. Längder i meter, färger som i en bild (sRGB).
 * Måtten på skelettet står i kropp.ts (samma för båda), här står det som skiljer.
 */
export interface Pals {
  /** Pälsens längd på olika ställen. Vinterpälsen är tjock på kroppen och halsen, men benen och ansiktet är nästan lika korta som på sommaren. */
  langd: { kropp: number; hals: number; mage: number; spegel: number; larben: number; ben: number; ansikte: number; ora: number }
  /** 0 = slät, 1 = delar sig i tofsar. */
  tofs: number
  /** Silverglans utmed kanterna: den korta sommarpälsen blänker. I skymningen lyfter den också hela djuret, så att det inte blir en svart fläck mot snön. */
  glans: number
  /** Spegelns halva bredd och höjd, och hur tydlig den är. */
  spegel: [number, number, number]
  farg: {
    rygg: string; sida: string; mage: string; hals: string; strupe: string; spegel: string
    lar: string; ben: string; benfram: string
    ansikte: string; panna: string; kind: string; ora: string; oraskant: string; orainne: string
  }
  /** Den ljusa fläcken på halsen, 0 till 1. */
  haklapp: number
}
export interface Utseende { namn: string; bock: boolean; /** Halsens grovlek, 1 = get. */ hals: number; bringa: number; sommar: Pals; vinter: Pals }

const SOMMAR: Pals = {
  langd: { kropp: 0.0075, hals: 0.008, mage: 0.008, spegel: 0.011, larben: 0.006, ben: 0.0022, ansikte: 0.0028, ora: 0.0022 },
  tofs: 0.1, glans: 0.12, spegel: [0.034, 0.046, 0.5], haklapp: 0,
  farg: {
    rygg: '#674937', sida: '#785843', mage: '#9f866c', hals: '#745542', strupe: '#836c58', spegel: '#cdb48f',
    lar: '#765642', ben: '#7f634e', benfram: '#6a503e',
    ansikte: '#745a47', panna: '#4d3a2f', kind: '#816851', ora: '#6f5e50', oraskant: '#221b17', orainne: '#d3c8b7'
  }
}
const VINTER: Pals = {
  langd: { kropp: 0.022, hals: 0.025, mage: 0.024, spegel: 0.03, larben: 0.015, ben: 0.004, ansikte: 0.0045, ora: 0.0035 },
  tofs: 0.32, glans: 0.45, spegel: [0.072, 0.082, 1], haklapp: 0.55,
  farg: {
    rygg: '#70665b', sida: '#83786b', mage: '#a3978a', hals: '#7e7468', strupe: '#867c71', spegel: '#fbf9f4',
    lar: '#7f7267', ben: '#867769', benfram: '#6f6258',
    ansikte: '#766c62', panna: '#4f463f', kind: '#8a7f73', ora: '#70665d', oraskant: '#1f1a17', orainne: '#d6cfc4'
  }
}
/** Det som är lika sommar och vinter. */
export const FAST = { oga: '#2c1a10', ogonkant: '#15100d', nos: '#2a2527', lapp: '#f4efe6', mustasch: '#1d1816', klov: '#141214', horn: '#4b3a2b', hornljus: '#d9cbb0' } as const

export const GET: Utseende = { namn: 'rådjursgeten', bock: false, hals: 1, bringa: 1, sommar: SOMMAR, vinter: VINTER }
export const BOCK: Utseende = { namn: 'råbocken', bock: true, hals: 1.17, bringa: 1.05, sommar: { ...SOMMAR, farg: { ...SOMMAR.farg, rygg: '#604331', panna: '#423127' } }, vinter: VINTER }
