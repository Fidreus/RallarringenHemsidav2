import type { Sammanhang, StudioScen } from '../typer'
import { skapaVaxter } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaVaxter(ctx) })
