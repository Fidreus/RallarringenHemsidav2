// Så pratar topp.mjs och adress.mjs med servern som är igång, genom skötselns uttag (SKOTSEL i server.mjs).
import { request } from 'node:http'

export const avbryt = (text) => { console.error(text); process.exit(1) }

/** Ger svaret, eller avslutar med en förklaring. */
export const be = (method, v, path = '/') => new Promise((klar) => {
  const f = request({ socketPath: process.env.SKOTSEL ?? '/tmp/rallarringen.sock', method, path }, async (svar) => {
    const s = JSON.parse(Buffer.concat(await svar.toArray()))
    if (svar.statusCode === 200) klar(s)
    else avbryt(`Det gick inte: ${s.fel}`)
  })
  f.on('error', (e) => avbryt(`Servern svarar inte (${e.code}). Kommandot ska köras i samma container som servern, och servern måste vara igång.`))
  f.end(v && JSON.stringify(v))
})
