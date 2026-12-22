import type { Sammanhang, StudioScen } from '../typer'
import { skapaOppningar } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaOppningar(ctx) })
