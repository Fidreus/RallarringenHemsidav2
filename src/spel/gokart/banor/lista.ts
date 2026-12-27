/**
 * Banorna man kan välja mellan. Bara namn, regler och ord: inga kartdata och inget Three.js, så menyn, rekorden och topplistan läser härifrån
 * utan att dra in banan själv. Hur en bana ser ut står i banor/<id>.ts.
 *
 * En ny bana: 1) id i BanId (typer.ts), 2) en rad här, 3) banor/<id>.ts, 4) gränserna i server/regler.mjs, och en rad i lager.ts, ui/banform.ts och
 * bana.ts. Se docs/SPEL.md.
 */
import type { BanId, Banregler, Spellage } from '../typer'
import type { Lage } from '../../../varld/typer'

export interface Baninfo {
  namn: string
  /** Kort, till banvalet: "310 m". */
  langd: string
  /** Vilka lägen som går att välja, och vilka topplistor banan har. */
  lagen: readonly Spellage[]
  listor: readonly ('varv' | 'lopp' | 'bullar')[]
  /** Gömda bullar i fri körning. 0 = fri körning är att köra runt i egen takt, utan att räkna något. */
  gomda: number
  /** Orden i rutorna. */
  ord: {
    /** Efter "på" och "för": "på gatans plats" blir "på gatan", "för Stora varvet". */
    i: string
    /** Affischens vänstra hörn, och samma sak på nyår. */
    horn: string
    nyar: string
    /** Loppets varv i högra hörnet, och hur långt ett varv är. */
    varv: string
    varvlangd: string
    /** Raden under läget. */
    lopp: string
    nattlopp: string
    fri(arstid: Lage): string
    /** Raden under svårigheten Vild. Bara banor med genväg säger något om den. */
    vild: string
  }
  /** Reglerna, räknade ur banans verkliga längd i meter. */
  regler(langd: number): Banregler
}

export const BANOR: Record<BanId, Baninfo> = {
  gatan: {
    namn: 'Gatan', langd: '310 m', lagen: ['lopp', 'tid', 'fri'], listor: ['varv', 'lopp', 'bullar'], gomda: 10,
    ord: {
      i: 'gatan', horn: 'Gokart på gatan', nyar: 'Nyår på gatan', varv: 'Tre varv', varvlangd: 'drygt 300 m',
      lopp: 'Tre varv mot fem andra, med paket att plocka på vägen.', nattlopp: 'Nattlopp i tre varv mot fem andra, med paket att plocka på vägen.',
      fri: (a) => `Kör var du vill på gatan och leta efter tio gömda ${a === 'jul' ? 'pepparkakor' : 'bullar'}.`, vild: 'De andra sladdar, kastar och tar genvägen.'
    },
    // Samma uttryck som alltid, så att loppen på gatan blir exakt likadana
    regler: (L) => ({ varv: { lopp: 3, tid: 3 }, langst: 420, genvag: 50, kliv: 50, snoddin: 0.6 * L, spoktid: 240 })
  },
  stora: {
    namn: 'Stora varvet', langd: '2,5 km', lagen: ['lopp', 'tid', 'fri'], listor: ['varv', 'lopp'], gomda: 0,
    ord: {
      i: 'Stora varvet', horn: 'Stora varvet', nyar: 'Stora varvet', varv: 'Ett varv', varvlangd: '2,5 km',
      lopp: 'Ett varv mot fem andra, med paket att plocka på vägen.', nattlopp: 'Nattlopp i ett varv mot fem andra, med paket att plocka på vägen.',
      fri: () => 'Kör hela vägen runt i din egen takt.', vild: 'De andra sladdar och kastar.'
    },
    // Den som tar innerkant hela vägen kör 94 m kortare än mitten av vägen
    regler: () => ({ varv: { lopp: 1, tid: 1 }, langst: 900, genvag: 100, kliv: 50, snoddin: 190, spoktid: 600 })
  }
}
export const BANID = Object.keys(BANOR) as BanId[]
/** Ett id utifrån, från adressen eller webbläsarens minne. Okänt blir gatan. */
export const tolkaBana = (v: unknown): BanId => (BANID.includes(v as BanId) ? (v as BanId) : 'gatan')
