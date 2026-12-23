import { DefaultLoadingManager as filer, ImageLoader, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three/webgpu'

/** Så många sekunder får gå utan att någon fil blir klar. Sedan visas världen ändå, och det som kommer senare hamnar på plats då. */
const TALAMOD = 20
const bilder = new ImageLoader(), cache = new Map<string, Texture>()
let aktiva = false, klara = 0, halv = false
let vantande: (() => void)[] = []
let folj: ((andel: number) => void) | null = null, fran = 0

filer.onStart = () => { aktiva = true }
filer.onProgress = (_, k, alla) => { klara = k; folj?.((k - fran) / Math.max(1, alla - fran)) }
filer.onLoad = () => { aktiva = false; const v = vantande; vantande = []; v.forEach((f) => f()) }
filer.onError = (url) => console.error(`Kunde inte ladda ${url}`)

/** Rapporterar hur stor del av filerna som är hämtade, räknat från nu. null = sluta. */
export function foljFiler(cb: ((andel: number) => void) | null) { folj = cb; fran = klara }

/**
 * Väntar på något som hänger på nedladdningar. Ger null om filerna slutat komma.
 * Räknar egna slag: när sidan är upptagen med att bygga går de långsammare, och det ska inte räknas som väntan på nätet.
 */
export function talamod<T>(p: Promise<T>): Promise<T | null> {
  return new Promise((klar, fel) => {
    let sek = 0, sedda = klara
    const t = setInterval(() => {
      if (sedda !== klara || !aktiva) { sedda = klara; sek = 0 } else if ((sek += 0.5) >= TALAMOD) { clearInterval(t); console.warn('Några filer kommer inte fram. Visar det som finns.'); klar(null) }
    }, 500)
    p.then((v) => { clearInterval(t); klar(v) }, (e) => { clearInterval(t); fel(e) })
  })
}

/** Löses när alla påbörjade filer (texturer, modeller, himlar) är laddade, eller när de slutat komma. */
export const alltLaddat = (): Promise<void> => (aktiva ? talamod(new Promise<void>((r) => vantande.push(r))).then(() => {}) : Promise.resolve())

/** Halva bildernas bredd och höjd, för den lägsta nivån (tillgangar/halv, görs av verktyg/halva.py). Texturer som redan är hämtade kastas, så anropa innan världen byggs. */
export function halvaTexturer(pa: boolean) {
  if (pa === halv) return
  halv = pa
  if (vilar) vilar = []
  cache.forEach((t) => t.dispose())
  cache.clear()
}

/** Bilderna som bara syns i jul. På dagen hämtas de efter den första bilden, så att den kommer fortare. */
const BARA_JUL = /jul\/|sno_n|snow_/
let vilar: (() => void)[] | null = null
export function julenVantar(pa: boolean) {
  const v = vilar
  vilar = pa ? v ?? [] : null
  if (!pa) v?.forEach((f) => f())
}

/** Hämtar en bild till en textur. Går det inte görs ett försök till. */
export function hamtaBild(t: Texture, fil: string, o: { klar?(): void; misslyckad?(): void } = {}, forsok = 2) {
  const url = `${import.meta.env.BASE_URL}tillgangar/${fil}`
  bilder.load(url, (bild) => { t.image = bild; t.needsUpdate = true; o.klar?.() }, undefined, () => {
    if (forsok < 2) return o.misslyckad?.()
    filer.itemStart(url)
    setTimeout(() => { hamtaBild(t, fil, o, forsok - 1); filer.itemEnd(url) }, 1500)
  })
}

export function textur(fil: string, o: { farg?: boolean } = {}): Texture {
  const nyckel = `${fil}|${o.farg}`
  let t = cache.get(nyckel)
  if (!t) {
    const ny = (t = new Texture())
    const hamta = () => hamtaBild(ny, halv ? `halv/${fil}` : fil, { misslyckad: () => { if (cache.get(nyckel) === ny) cache.delete(nyckel) } }) // nästa bygge får försöka igen
    if (vilar && BARA_JUL.test(fil)) vilar.push(hamta)
    else hamta()
    t.colorSpace = o.farg ? SRGBColorSpace : NoColorSpace
    t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = 8
    cache.set(nyckel, t)
  }
  return t
}
