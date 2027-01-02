// Sköter topplistan medan servern går. Körs i containern:
//   docker compose exec sida node server/topp.mjs                                  de tjugo bästa på varje lista, gokartens och snöbollskrigets
//   docker compose exec sida node server/topp.mjs jul-varv                         alla rader på en lista
//   docker compose exec sida node server/topp.mjs bort <id> <id>                   tar bort en eller flera rader. Id står sist på raden
//   docker compose exec sida node server/topp.mjs bort --samma-namn-som <id>       tar bort alla rader med samma namn som den raden, på alla listor
// Servern gör ändringen själv, så inget som kommer in samtidigt försvinner. En borttagen rad kommer inte in igen.
// Namnen är skrivna av okända. Därför behöver de aldrig skrivas i ett kommando.
import { request } from 'node:http'
import { idDuger, LISTOR, VISAS } from './regler.mjs'

const socketPath = process.env.SKOTSEL ?? '/tmp/rallarringen.sock', [vad, ...val] = process.argv.slice(2), KORT = 20
const avbryt = (text) => { console.error(text); process.exit(1) }

const be = (method, v) => new Promise((klar) => {
  const f = request({ socketPath, method, path: '/' }, async (svar) => {
    const s = JSON.parse(Buffer.concat(await svar.toArray()))
    if (svar.statusCode === 200) klar(s)
    else avbryt(`Det gick inte: ${s.fel}`)
  })
  f.on('error', (e) => avbryt(`Servern svarar inte (${e.code}). Kommandot ska köras i samma container som servern, och servern måste vara igång.`))
  f.end(v && JSON.stringify(v))
})

const nar = (ms) => (ms ? new Date(ms).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : '')
// Gokartens rader har en tid, snöbollskrigets poäng. Svårigheten för en sådan står i listans namn
const skrivRad = (r, plats) => {
  const krig = r.poang !== undefined
  const resultat = krig ? `${String(r.poang).padStart(4)} poäng` : `${r.tid.toFixed(3).padStart(8)} s`, vem = (krig ? r.figur : r.forare).padEnd(8)
  const hur = krig ? ''.padEnd(17) : `${(r.svarighet ?? 'ensam').padEnd(6)}  ${(r.hjalpratt ? 'hjälpratt' : '').padEnd(9)}`
  console.log(`${plats.padStart(4)}  ${resultat}  ${(r.namn || '(hemlig)').padEnd(14)}  ${vem}  ${hur}  ${nar(r.nar).padEnd(16)}  ${r.id}`)
}

if (vad === 'bort') {
  const lika = val[0] === '--samma-namn-som' && val.shift()
  if (!val.length || (lika && val.length > 1) || !val.every(idDuger)) avbryt('Skriv ett eller flera id, eller --samma-namn-som och ett id. Ett id har bara bokstäver, siffror, bindestreck och understreck.')
  const borta = await be('POST', lika ? { sammaNamnSom: val[0] } : { id: val })
  if (!borta.length) avbryt('Ingen rad passade. Inget är ändrat.')
  console.log(`Borttaget: ${borta.length}`)
  for (const { lista, rad } of borta) skrivRad(rad, lista)
} else if (vad && !LISTOR.includes(vad)) avbryt(`Okänt: ${vad}. Listorna heter ${LISTOR.join(', ')}.`)
else {
  const alla = await be('GET')
  for (const lista of vad ? [vad] : LISTOR) {
    const rader = alla[lista]
    console.log(`\n${lista}: ${rader.length || 'inga'} rader${rader.length > VISAS ? `, de ${VISAS} första syns i spelet` : ''}`)
    rader.slice(0, vad ? undefined : KORT).forEach((r, i) => skrivRad(r, String(i + 1)))
    if (!vad && rader.length > KORT) console.log(`      och ${rader.length - KORT} till. Skriv ${lista} efter kommandot för att se alla`)
  }
}
