import type { Sammanhang, StudioScen } from '../typer'
import { skapaBilar } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => ({ del: await skapaBilar(ctx) })
