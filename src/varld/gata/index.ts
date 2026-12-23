/**
 * Resten av gatan, en post per del. varld.ts lägger in dem bland sina egna DELAR, så att ett fel i en av dem inte fäller de andra.
 * Varje del hämtas för sig, och sidan visar `vad` medan den byggs. Id:t är också namnet i app/budget.ts (lägg till det i DELAR och TAK där).
 * En ny del läggs till sist i listan när den är hel i studion och har ett tak i budgeten.
 */
import type { Del, Sammanhang } from '../typer'

export const GATUDELAR: { id: string; vad: string; skapa(ctx: Sammanhang): Del | Promise<Del> }[] = [
  { id: 'gatumark', vad: 'Lägger resten av gatan', skapa: async (ctx) => (await import('./mark')).skapaGatumark(ctx) },
  { id: 'husA', vad: 'Bygger husen på västra sidan', skapa: async (ctx) => (await import('./husA')).skapaHusA(ctx) },
  { id: 'husB', vad: 'Bygger husen på östra sidan', skapa: async (ctx) => (await import('./husB')).skapaHusB(ctx) },
  { id: 'gatuvaxter', vad: 'Planterar längs gatan', skapa: async (ctx) => (await import('./vaxter')).skapaGatuvaxter(ctx) },
  { id: 'gatuprylar', vad: 'Sätter upp brevlådor och staket', skapa: async (ctx) => (await import('./prylar')).skapaGatuprylar(ctx) },
  { id: 'gatujul', vad: 'Tänder ljusslingorna längs gatan', skapa: async (ctx) => (await import('./jul')).skapaGatujul(ctx) },
  { id: 'grannbilar', vad: 'Parkerar grannarnas bilar', skapa: async (ctx) => (await import('../bilar/grannbilar')).skapaGrannbilar(ctx) }
]
