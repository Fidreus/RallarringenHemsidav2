// Gata, marksten, murar, gräsmark, grus, brunnar, lykta. (Tom tills modulen är byggd.)
import { Group } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'

export function skapaMark(_ctx: Sammanhang): Del | Promise<Del> {
  return { grupp: new Group(), kasta() {} }
}
