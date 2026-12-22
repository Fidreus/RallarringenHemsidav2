// Huskroppen på nr 66: väggar, tak, vindskivor, rännor, stolpe. (Tom tills modulen är byggd.)
import { Group } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'

export function skapaHus66(_ctx: Sammanhang): Del | Promise<Del> {
  return { grupp: new Group(), kasta() {} }
}
