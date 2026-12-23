import type { Sammanhang, StudioScen } from '../../typer'
import { skapaHusA } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaHusA(ctx) })
