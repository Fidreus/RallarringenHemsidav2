import type { Camera, Object3D, Scene } from 'three/webgpu'

/** Vilket läge världen visar. */
export type Lage = 'dag' | 'jul'
export type Kvalitet = 'lag' | 'mellan' | 'hog'

export interface Sammanhang {
  lage: Lage
  kvalitet: Kvalitet
}

/** En del av världen. Allt i `grupp` är i meter, y upp. */
export interface Del {
  grupp: Object3D
  sattLage?(lage: Lage): void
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
