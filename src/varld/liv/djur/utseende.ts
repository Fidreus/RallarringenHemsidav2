/**
 * Hur djuren ser ut. Ändra siffrorna och färgerna här, resten räknas ut. Alla längder i meter, alla färger som i en bild (sRGB).
 * Sigge och Vegas är gjorda efter film och foto, och den andra katten på 14 efter beställarens ord.
 */
export interface Utseende {
  namn: string
  matt: {
    /** Höftledens höjd över marken: större = högre ben. */
    ben: number
    /** 0 = böjda ben, 1 = nästan raka när den står. */
    rak: number
    /** Mellan bogen och höften. */
    kropp: number
    /** Halva kroppens tjocklek utan päls, och hur mycket magen putar (1 = lagom). */
    tjock: number
    mage: number
    /** Huvudets storlek (1 = vuxen katt) och öronens höjd. */
    huvud: number
    oron: number
    /** Ögonens storlek, 1 = lagom. */
    oga: number
    /** 0 = öronen rakt upp, 1 = lågt sittande och utåt, 1,5 = nästan liggande. */
    oronut: number
    svans: number
    /** Benens tjocklek, 1 = katt. */
    grov: number
  }
  /** Pälsens längd på olika ställen. */
  pals: { kropp: number; krage: number; mage: number; byxor: number; ben: number; ansikte: number; svans: number }
  /** 0 = slät päls, 1 = delar sig i tofsar. */
  tofs: { kropp: number; krage: number }
  farg: {
    rygg: string; sida: string; mage: string; krage: string
    /** Hjässan, masken runt ögonen och över nosryggen, kinderna och hakan. */
    hjassa: string; mask: string; kind: string
    ora: string; orainne: string; ben: string; tass: string; svans: string; svanstopp: string
    ogon: string; nos: string; halsband: string | null
  }
  /** 0 eller utelämnat = masken täcker ansiktet jämnt. Annars hur tydligt den ritas som smala stråk: från ögonvrån till nosen, bakom ögonen och i pannan. */
  strak?: number
  /** Det som sitter i halsbandet, och bandets bredd i meter (0,007 om inget sägs). */
  hange?: { slag: 'gps' | 'bricka'; farg: string }
  band?: number
  /** I skritt: halsens höjd (0 = huvudet i rygghöjd, 1 = högt), och om svansen reses rakt upp när den kommer mot en. */
  gang: { huvud: number; hej: boolean }
  /** Silverglans i pälsen, 0 till 1. */
  glans: number
  /** Mörka ränder, 0 till 1. */
  rander: number
  /** Hur mycket ögonen är slutna när den tar det lugnt. */
  kisar: number
  /** Hur mycket ögonlocken lutar ner mot nosen: större = strängare. */
  strang: number
}

export const SIGGE: Utseende = {
  namn: 'sigge',
  matt: { ben: 0.172, rak: 0.3, kropp: 0.248, tjock: 0.1, mage: 1.08, huvud: 1.38, oga: 0.74, oron: 0.05, oronut: 1.45, svans: 0.215, grov: 1.3 },
  pals: { kropp: 0.02, krage: 0.042, mage: 0.028, byxor: 0.03, ben: 0.01, ansikte: 0.0065, svans: 0.05 },
  tofs: { kropp: 0.18, krage: 0.95 },
  farg: {
    rygg: '#f8f6f3', sida: '#f8f6f3', mage: '#ede7df', krage: '#f9f7f4', hjassa: '#d8c8b0', mask: '#7d6a5c', kind: '#f5f0e8',
    ora: '#8d7d77', orainne: '#b09c93', ben: '#f3efe9', tass: '#f5f1ea', svans: '#b9a591', svanstopp: '#cfbda5', ogon: '#6a9ad0', nos: '#b98a85', halsband: '#0c0c0e'
  },
  strak: 1,
  hange: { slag: 'gps', farg: '#17171a' }, band: 0.012, // han är överallt och hälsar på, så han har gps
  gang: { huvud: 0.36, hej: false },
  glans: 0, rander: 0, kisar: 0.3, strang: 0
}

/** Den andra katten på 14 ser ut precis som Sigge (sagt av beställaren), men har inget halsband med gps. */
export const KATT14: Utseende = { ...SIGGE, namn: 'katt14', hange: undefined, matt: { ...SIGGE.matt, tjock: 0.094, mage: 1.02, huvud: 1.32 }, farg: { ...SIGGE.farg, halsband: null } }

/** Vegas på 66 är en katt, efter foto och film: stor, muskulös och korthårig, enfärgat grå (varm inne, blå i skuggan ute) med silverglans, brett huvud, höga öron och ljust gulgröna ögon. Tunt halsband med en avlång ljusgrön bricka. */
export const VEGAS: Utseende = {
  namn: 'vegas',
  matt: { ben: 0.205, rak: 1, kropp: 0.262, tjock: 0.078, mage: 1, huvud: 1.14, oga: 0.97, oron: 0.06, oronut: 0.22, svans: 0.29, grov: 1.12 },
  pals: { kropp: 0.0085, krage: 0.011, mage: 0.011, byxor: 0.011, ben: 0.005, ansikte: 0.0035, svans: 0.012 },
  tofs: { kropp: 0.2, krage: 0.26 },
  farg: {
    rygg: '#51545b', sida: '#4d5057', mage: '#585b62', krage: '#55585f', hjassa: '#50535a', mask: '#484a51', kind: '#55585f',
    ora: '#3c3e44', orainne: '#584f53', ben: '#565960', tass: '#575a61', svans: '#53565d', svanstopp: '#53565d', ogon: '#c9cf84', nos: '#1e1d22', halsband: '#26262a'
  },
  hange: { slag: 'bricka', farg: '#62d977' },
  gang: { huvud: 0.16, hej: true },
  glans: 1, rander: 0, kisar: 0.13, strang: 0.4
}
