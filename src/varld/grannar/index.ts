// Nr 64 och 68 samt förenklade hus och skog längre bort. (Tom tills modulen är byggd.)
import { Group } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'

export function skapaGrannar(_ctx: Sammanhang): Del | Promise<Del> {
  return { grupp: new Group(), kasta() {} }
}
