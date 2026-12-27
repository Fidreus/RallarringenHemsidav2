import type { Camera, Object3D, Scene } from 'three/webgpu'

/** Vilket läge världen visar. */
export type Lage = 'dag' | 'jul'
export type Kvalitet = 'lag' | 'mellan' | 'hog'

export interface Sammanhang {
  lage: Lage
  kvalitet: Kvalitet
  /** Nyår: julläget med djupare natt och fyrverkerier. Bara i jul. */
  nyar?: boolean
  /** Vinter: julläget utan tomten och hans nissar. Bara i jul, och aldrig på nyår. */
  vinter?: boolean
}

/** En del av världen. Allt i `grupp` är i meter, y upp. */
export interface Del {
  grupp: Object3D
  /** Bara för det som hämtas efter första bilden: delen står i scenen med färdiga shaders, och nu ska den synas. */
  fram?(): void
  sattLage?(lage: Lage): void
  /** Bygger det som syns först i det andra läget, lite i taget medan bilden går, så att den inte stannar mitt i bytet. */
  forbered?(): Promise<void>
  /** Bygger det som bara finns på nyår, första gången det behövs. Ger det nya, som ska vara dolt: världen bygger dess shaders innan det visas. */
  forberedNyar?(): Promise<Object3D[] | void>
  /** Nyår av eller på. Anropas efter sattLage om båda ändras, och bara när det ändras. */
  sattNyar?(pa: boolean): void
  /** Vintervyn av eller på: jul utan tomten och hans nissar. Anropas som sattNyar. */
  sattVinter?(pa: boolean): void
  /** dt = sekunder sedan förra bilden, tid = sekunder sedan start. */
  uppdatera?(dt: number, tid: number, kamera: Camera): void
  kasta(): void
}

/** Renderar scenen med efterbehandling. */
export interface Bildkedja {
  rendera(): void
  /** Bygger shaders för det som syns, i bakgrunden där det går. */
  kompilera(): Promise<void>
  sattLage(lage: Lage): void
  /** Djup natt: glöden anpassas till mörkret. */
  sattNyar(pa: boolean): void
  kasta(): void
}

export interface StudioScen {
  del: Del | Del[]
  /** Kamera om inget anges i adressen: [x,y,z, målX,målY,målZ, fov] */
  kamera?: [number, number, number, number, number, number, number]
  /** false = studion lägger inte till ett eget markplan. */
  golv?: boolean
  forbered?(scen: Scene): void
}
