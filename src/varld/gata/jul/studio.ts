import type { Sammanhang, StudioScen } from '../../typer'
import { skapaGatujul } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaGatujul(ctx) })
