// Röd Model 3 Performance och vit Model Y. (Tom tills modulen är byggd.)
import { Group } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'

export function skapaBilar(_ctx: Sammanhang): Del | Promise<Del> {
  return { grupp: new Group(), kasta() {} }
}
