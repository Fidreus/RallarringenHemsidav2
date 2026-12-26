/**
 * Solens skugga av ett djur, på mellan och hög. Pälsens lager är för många att rita i skuggkartan, så djuret har en enkel kropp till:
 * samma hud och skelett utan päls, som bara solens kartor ser (SKUGGLAGER). Den kostar inget i bilden. Låg har bara fläcken på marken, och den flyttas dit solen kastar kroppens skugga.
 */
import { InstancedBufferGeometry, Matrix4, MeshBasicNodeMaterial, Quaternion, SkinnedMesh, Vector3, type BufferAttribute, type OrthographicCamera } from 'three/webgpu'
import { SOL } from '../../../ljus'
import { SKUGGLAGER } from '../../../miljo'
import { solriktning } from '../../../plats'

/** Kartan ritas bara var tredje bild. Kroppen flyttas så här många meter bort från solen, annars skuggar djuret sig självt i ränder när det rör sig. Skuggan på marken blir densamma. */
const UNDAN = 0.05
/** Så stor halv ruta har bara solens stora karta. Den ritas så sällan att skuggan skulle ligga kvar där djuret en gång var. Den skarpa når ungefär LANGST meter. */
const STORRUTA = 40, LANGST = 45
const sol = solriktning(SOL.dag.azimut, SOL.dag.hojd), q = new Quaternion(), v = new Vector3()

export interface Solskugga { geometri: InstancedBufferGeometry; /** Anropas i varje bild, med djurets avstånd till kameran. */ folj(avstand: number): void; kasta(): void }

/** Hur långt åt sidan och framåt skuggan faller i djurets ram, för en kropp som är `hojd` meter upp. */
export function solvag(djur: SkinnedMesh, hojd: number, ut: { x: number; z: number }) {
  v.copy(sol).applyQuaternion(q.copy(djur.quaternion).invert())
  ut.x = (-v.x / v.y) * hojd; ut.z = (-v.z / v.y) * hojd
}

/** `del` = var i indexet kroppen börjar och hur lång den är, utan fläckarna på marken. */
export function solskugga(djur: SkinnedMesh, lika: { position: BufferAttribute; skinIndex: BufferAttribute; skinWeight: BufferAttribute; index: BufferAttribute }, del: readonly [number, number]): Solskugga {
  const g = new InstancedBufferGeometry(), m = new MeshBasicNodeMaterial(), s = new SkinnedMesh(g, m)
  g.setAttribute('position', lika.position); g.setAttribute('skinIndex', lika.skinIndex); g.setAttribute('skinWeight', lika.skinWeight); g.setIndex(lika.index)
  g.instanceCount = 1; g.setDrawRange(...(del as [number, number]))
  s.name = `${djur.name} skugga`
  s.bindMode = 'detached'; s.bind(djur.skeleton, new Matrix4())
  s.boundingSphere = djur.boundingSphere!.clone()
  s.layers.set(SKUGGLAGER); s.castShadow = true; s.receiveShadow = false
  s.onBeforeShadow = (_r, _o, _k, ljus) => { if ((ljus as OrthographicCamera).right > STORRUTA) g.setDrawRange(0, 0) }
  s.onAfterShadow = () => { g.setDrawRange(...(del as [number, number])) }
  djur.add(s)
  return {
    geometri: g,
    folj(avstand) { s.visible = avstand < LANGST; s.position.copy(sol).applyQuaternion(q.copy(djur.quaternion).invert()).multiplyScalar(-UNDAN) },
    kasta() { s.removeFromParent(); m.dispose() }
  }
}
