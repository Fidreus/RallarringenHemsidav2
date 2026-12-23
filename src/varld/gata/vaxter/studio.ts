import type { Sammanhang, StudioScen } from '../../typer'
import { skapaGatuvaxter } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaGatuvaxter(ctx) })
