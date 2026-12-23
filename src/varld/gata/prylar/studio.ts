import type { Sammanhang, StudioScen } from '../../typer'
import { skapaGatuprylar } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaGatuprylar(ctx) })
