import type { Sammanhang, StudioScen } from '../typer'
import { skapaMark } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaMark(ctx), golv: false })
