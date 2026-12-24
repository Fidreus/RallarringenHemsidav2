/** Grannarna som firar nyår på gräset i triangeln: tomtebloss, skålar och någon som tänder en tårta. Byggs först när nyårstemat visas. */
import { Group, type Object3D, type Vector3 } from 'three/webgpu'
import type { Sammanhang } from '../../typer'
import type { Foljbar } from '../typer'
import { FEST } from '../../nyar/platser'

export interface Firare {
  grupp: Object3D
  foljbar: Foljbar
  /** Ställer alla på plats som när nyåret börjar visas. */
  borja(): void
  /** I ett lopp stannar alla på gräset. */
  lopp(pagar: boolean): void
  uppdatera(dt: number, tid: number, kamera: Vector3): void
  kasta(): void
}

export async function skapaFirare(_ctx: Sammanhang): Promise<Firare> {
  const grupp = new Group()
  grupp.name = 'firare'
  return {
    grupp,
    foljbar: { id: 'firare', namn: 'Grannarna på gräset', plats: { x: FEST.x, y: 1, z: FEST.z, yaw: 0 }, hojd: 1.8, finns: () => false },
    borja() {}, lopp() {}, uppdatera() {}, kasta() {}
  }
}
