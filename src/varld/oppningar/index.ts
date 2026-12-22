// Fönster, dörr, garageport och rummen innanför. (Tom tills modulen är byggd.)
import { Group } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'

export function skapaOppningar(_ctx: Sammanhang): Del | Promise<Del> {
  return { grupp: new Group(), kasta() {} }
}
