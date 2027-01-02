// Visar den hemliga adressen till statistiken, eller byter den. Körs i containern medan servern går:
//   docker compose exec sida node server/adress.mjs        visar adressen
//   docker compose exec sida node server/adress.mjs ny     byter den. Den gamla slutar fungera genast
// Det som skrivs ut är till ägaren. Lägg det aldrig i git, i en delad logg eller i ett exempel.
import { avbryt, be } from './uttag.mjs'

const [vad, mer] = process.argv.slice(2)
if (mer || (vad && vad !== 'ny')) avbryt('Skriv inget efter kommandot för att se adressen, eller ny för att byta den.')
const { adress } = await be(vad ? 'POST' : 'GET', undefined, '/adress')
console.log(`https://${process.env.DOMAN || 'rallarringen.se'}/${adress}`)
