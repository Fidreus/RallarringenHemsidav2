/** Fyrverkerierna: ritar det som är igång i tablån (tabla.ts). Laddas först när nyårstemat visas. */
import { Group } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'

export function skapaNyar(_ctx: Sammanhang): Del {
  const grupp = new Group()
  grupp.name = 'nyar'
  return { grupp, sattNyar(pa) { grupp.visible = pa }, uppdatera() {}, kasta() {} }
}
