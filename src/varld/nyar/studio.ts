import type { Sammanhang, StudioScen } from '../typer'
import { skapaNyar } from './index'

export default (ctx: Sammanhang): StudioScen => ({ del: skapaNyar(ctx), kamera: [-60, 14, 30, -28, 30, -20, 60] })
