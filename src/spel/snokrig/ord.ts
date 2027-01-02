/** Det som heter olika på vintern och sommaren. Rutorna och skärmläsaren tar orden härifrån. */
import type { Lage } from '../../varld/typer'

export interface Ord {
  spel: string
  boll: string; bollar: string; Bollar: string
  /** Mätaren för träffar som sitter kvar, och vad man är när den är full. */
  matare: string; full: string
  mur: string
  /** Det Johnny skjuter ihop mitt på fältet. */
  hog: string
  /** Det man gör med knappen `gor`. */
  gorBoll: string; lagar: string
  /** Det som står när man måste hem. */
  hem: string; varmer: string
}
export const ORD: Record<Lage, Ord> = {
  jul: { spel: 'Snöbollskriget', boll: 'snöboll', bollar: 'snöbollar', Bollar: 'Snöbollar', matare: 'Nersnöad', full: 'nersnöad', mur: 'snömur', hog: 'driva', gorBoll: 'Krama snöbollar', lagar: 'Laga muren', hem: 'Hem till fortet och värm dig', varmer: 'Varm choklad' },
  dag: { spel: 'Vattenkriget', boll: 'vattenballong', bollar: 'vattenballonger', Bollar: 'Ballonger', matare: 'Genomblöt', full: 'genomblöt', mur: 'halmbal', hog: 'halmhög', gorBoll: 'Fyll ballonger', lagar: 'Laga muren', hem: 'Hem till fortet och torka dig', varmer: 'Handduk och saft' }
}
