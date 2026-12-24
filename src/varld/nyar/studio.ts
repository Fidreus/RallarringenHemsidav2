/**
 * studio.html?modul=nyar&lage=nyar                          tablån som den går
 * studio.html?modul=nyar&lage=nyar&visa=krysantemum&t=1.2   ett slag i taget, stilla, t sekunder efter smällen (minus = på väg upp)
 * visa kan vara flera med komma, och då står de bredvid varandra. farg och farg2 är namn i FARG, storlek i meter.
 * sned=1 låter raketen gå som när nissarna tappat den: slingrande över snön och upp på sniskan (t=-0.6 är 0,6 sekunder före smällen).
 * svart=1 byter himlen mot en mörk, så att bara fyrverkeriet syns. Från konsolen eller ett skript: __visa('palm', 0.8, { farg: 'guld' }).
 */
import type { Camera } from 'three/webgpu'
import { mix, normalWorldGeometry, vec3 } from 'three/tsl'
import type { Sammanhang, StudioScen } from '../typer'
import { skapaNyar } from './index'
import { FARG, smaller, tabla, type Bestallning } from './tabla'
import type { Slag, V3 } from './typer'

type Val = { farg?: keyof typeof FARG; farg2?: keyof typeof FARG; storlek?: number; sned?: boolean }
const MARK: Slag[] = ['fontan', 'smallare', 'snopuff']

export default (ctx: Sammanhang): StudioScen => {
  const q = new URLSearchParams(location.search), del = skapaNyar(ctx), rita = del.uppdatera!
  let fast: number | null = null
  const visa = (vad: string, t = 1, v: Val = {}) => {
    if (fast !== null) tabla.tid = fast += 60 // förra bildens rök är borta
    const lista = vad.split(',') as Slag[], n = lista.length
    for (const s of tabla.igang) s.nr = 0
    tabla.smallar.length = 0; tabla.mangd = 0
    lista.forEach((slag, i) => {
      const mark = MARK.includes(slag), u = i - (n - 1) / 2, x = -30 + u * (mark ? 3.2 : 34), z = mark ? -2 : -20
      const b: Bestallning = { slag, x, y: 0, z, fro: 100 + i * 7, farg: v.farg && (FARG[v.farg] as V3), farg2: v.farg2 && (FARG[v.farg2] as V3), storlek: v.storlek, mx: x + (mark ? 0 : 3), mz: z }
      if (v.sned) { b.vag = [[0, 0.1, 0], [2, 0.3, 1], [4.5, 0.4, -0.6], [7, 0.5, 0.8], [9, 2.2, 0], [10.5, 5, -1.5], [13, 7.5, -1]].flatMap(([a, h, c]) => [x + a - 6, h, z + c + 16]); b.stig = 2.4; b.slag = 'snopuff'; b.storlek = 1.7 } else if (!mark) b.my = 45
      tabla.skjut(b)
    })
    // Allt smäller samtidigt, och tiden står still
    const langst = Math.max(...tabla.igang.map((s) => (s.nr ? s.stig : 0)))
    for (const s of tabla.igang) if (s.nr) s.start = tabla.tid - t - s.stig
    for (const s of tabla.igang) if (s.nr && t > 0 && smaller(s.slag)) tabla.smallar.push({ nr: s.nr, tid: tabla.tid - t, x: s.mx, y: s.my, z: s.mz, slag: s.slag, fran: s.fran, farg: s.farg, styrka: 0.9 })
    fast = tabla.tid
    return langst
  }
  ;(window as unknown as { __visa: typeof visa }).__visa = visa
  if (q.get('visa')) visa(q.get('visa')!, Number(q.get('t') ?? 1), { farg: (q.get('farg') as keyof typeof FARG) ?? undefined, farg2: (q.get('farg2') as keyof typeof FARG) ?? undefined, storlek: q.has('storlek') ? Number(q.get('storlek')) : undefined, sned: q.has('sned') })
  del.uppdatera = (dt: number, tid: number, k: Camera) => { if (fast !== null) tabla.tid = fast; rita.call(del, dt, tid, k) }
  return {
    del, kamera: [-60, 14, 30, -28, 30, -20, 60],
    forbered(scen) { if (q.has('svart')) { (scen as unknown as { backgroundNode: unknown }).backgroundNode = mix(vec3(0.014, 0.018, 0.034), vec3(0.003, 0.004, 0.01), normalWorldGeometry.y.max(0).pow(0.5)); scen.environmentIntensity = 0.22 } }
  }
}
