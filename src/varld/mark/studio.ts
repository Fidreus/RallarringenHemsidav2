import type { Sammanhang, StudioScen } from '../typer'
import { skapaMark } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: skapaMark(ctx), golv: false })
