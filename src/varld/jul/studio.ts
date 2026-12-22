import type { Sammanhang, StudioScen } from '../typer'
import { skapaJul } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaJul(ctx) })
