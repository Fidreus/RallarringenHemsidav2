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

/** Halva bildernas bredd och höjd, för den lägsta nivån. Texturer som redan är hämtade kastas, så anropa innan världen byggs. */
export function halvaTexturer(pa: boolean) {
  if (pa === halv) return
  halv = pa
  cache.forEach((t) => t.dispose())
  cache.clear()
}

/** Hämtar en bild till en textur. Går det inte görs ett försök till. */
export function hamtaBild(t: Texture, fil: string, o: { klar?(): void; misslyckad?(): void; halv?: boolean } = {}, forsok = 2) {
  const url = `${import.meta.env.BASE_URL}tillgangar/${fil}`
  const satt = (bild: unknown) => { t.image = bild; t.needsUpdate = true; o.klar?.() }
  bilder.load(url, (bild) => {
    if (!o.halv || Math.max(bild.width, bild.height) <= 512) return satt(bild)
    filer.itemStart(url)
    // En ImageBitmap vänds inte när den laddas upp, så det görs här.
    createImageBitmap(bild, { resizeWidth: bild.width >> 1, resizeHeight: bild.height >> 1, resizeQuality: 'high', imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      .then((liten) => { t.flipY = false; satt(liten) }, () => satt(bild)).finally(() => filer.itemEnd(url))
  }, undefined, () => {
    if (forsok < 2) return o.misslyckad?.()
    filer.itemStart(url)
    setTimeout(() => { hamtaBild(t, fil, o, forsok - 1); filer.itemEnd(url) }, 1500)
  })
}

export function textur(fil: string, o: { farg?: boolean; meter?: number } = {}): Texture {
  const nyckel = `${fil}|${o.farg}|${o.meter}`
  let t = cache.get(nyckel)
  if (!t) {
    const ny = (t = new Texture())
    hamtaBild(ny, fil, { halv, misslyckad: () => { if (cache.get(nyckel) === ny) cache.delete(nyckel) } }) // nästa bygge får försöka igen
    t.colorSpace = o.farg ? SRGBColorSpace : NoColorSpace
    t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = 8
    if (o.meter) t.repeat.set(1 / o.meter, 1 / o.meter)
    cache.set(nyckel, t)
  }
  return t
}

/**
 * PBR-uppsättning från Poly Haven, som parametrar till MeshStandardNodeMaterial.
 * UV ska vara i METER. `meter` = hur stor yta texturen täcker i verkligheten.
 */
export function pbr(namn: string, meter: number) {
  const arm = textur(`texturer/${namn}/arm.jpg`, { meter })
  return {
    map: textur(`texturer/${namn}/diff.jpg`, { farg: true, meter }),
    normalMap: textur(`texturer/${namn}/nor.jpg`, { meter }),
    aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1
  }
}
