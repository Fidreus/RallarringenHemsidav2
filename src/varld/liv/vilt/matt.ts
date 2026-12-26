/**
 * Viltet på gatan: harar, rådjur och fåglar, både på sommaren och i snön. Här står det som delarna har gemensamt, utan three.
 * Regin (regi.ts) vet var hararna och rådjuren är och vad de vill, `hare/` och `radjur/` hur de ser ut, och `faglar/` sköter sina fåglar själv.
 * På vintern är det färre av alla. På nyår och i ett lopp håller sig hararna och rådjuren borta.
 */
import type { Kvalitet, Lage } from '../../typer'
import type { Figur, Rorelse } from '../typer'

/** Så många harar och rådjur som finns, sommar och vinter. Figurerna byggs för sommarens antal, och de första används på vintern. */
export const HARAR: Record<Lage, Record<Kvalitet, number>> = { dag: { lag: 2, mellan: 3, hog: 3 }, jul: { lag: 1, mellan: 1, hog: 1 } }
/** Nummer 0 är geten (hon är ute också på vintern), nummer 1 bocken med horn. */
export const RADJUR: Record<Lage, Record<Kvalitet, number>> = { dag: { lag: 2, mellan: 2, hog: 2 }, jul: { lag: 1, mellan: 1, hog: 1 } }

/** Meter. `rygg` = ryggens höjd när den står på alla fyra, `hojd` = så högt den når med huvudet uppe (utan öron), `langd` = nos till svans. */
export const HARE = { langd: 0.6, rygg: 0.3, hojd: 0.42, oron: 0.11 } as const
export const RADJURET = { langd: 1.15, rygg: 0.7, hojd: 1.08, oron: 0.14, horn: 0.2 } as const

/** En hare eller ett rådjur som regin styr. Samma objekt hela tiden, ändras i varje steg. Marken (och snön) under den räknar liv/index.ts ut. */
export interface Vild {
  readonly slag: 'hare' | 'radjur'
  /** Nummer i sitt slag, se HARAR och RADJUR. */
  readonly nr: number
  x: number; z: number
  /** 0 = mot +z och växer åt +x, som hos alla andra på gatan. */
  yaw: number
  syns: boolean
  readonly ror: Rorelse
  /** Vad den gör, efter namnet i listan "Följ någon": "äter gräs", "sitter och spanar", "springer över gatan". */
  gor: string
  /** Hur kul det är att titta på den just nu, 0 till 1. */
  intresse: number
}

/** Det i världen som viltet bryr sig om, i varje steg. */
export interface Omgivning {
  /** Katter, människor och nissar. `y` är null på marken, annars är de uppe på något. */
  alla: readonly { x: number; z: number; y: number | null; syns: boolean; ror: { fart: number } }[]
  /** Bilar, lådcykeln och hjullastaren. `v` = meter per sekund. */
  bilar: readonly { x: number; z: number; yaw: number; v: number; syns: boolean }[]
  /** Lövblåsen eller klipparen är igång här, annars null. */
  buller: { x: number; z: number } | null
  /** `foljd` = kameran följer just viltet, och då blir det inte rädd för den. */
  kamera: { x: number; y: number; z: number; foljd: boolean }
}

/**
 * Haren och rådjuret: `skapaHare(ctx, nr)` i hare/index.ts och `skapaRadjur(ctx, nr)` i radjur/index.ts.
 * Kroppens hopp och studs sköter figuren själv efter farten: regin flyttar bara origo längs marken.
 */
export interface Viltfigur extends Figur {
  /** Ställer den i en hållning direkt, som om den redan stått så en stund. */
  hoppa(r: Readonly<Rorelse>, sekunder?: number): void
  /** Sommar- eller vinterpäls. Bara uniformer och färger: inget får byggas om. */
  sattLage(lage: Lage): void
}
