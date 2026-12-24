// Lampornas ljus på det som redan står i bilden: snön under granen, väggen bakom slingan, bladen runt lamporna i busken.
import { BufferGeometry, Color, CustomBlending, DstColorFactor, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, OneMinusSrcAlphaFactor, Vector3, type Node } from 'three/webgpu'
import { attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, float, max, mix, modelWorldMatrix, positionGeometry, smoothstep, uniform, vec3, varying, vec4 } from 'three/tsl'
import { lampandel, uNatt } from '../miljo'
import { v3 } from './bygge'

/** Lampljusets färg delad med skymningens på snö: så mycket ljusare blir varje kanal när en yta lyses upp. */
const VARMT = [1, 0.54, 0.17] as const
/** Lampljuset på vit snö, för djup natt. */
const LAMPLJUS = [0.082, 0.054, 0.028] as const
/** Så mycket ljus en lampa med styrka 1 ger på en meters håll, i andel av skymningsljuset. */
export const LAMPA = 0.105
/** Skymningsljuset i samma mått som en glödande yta: infall gånger detta kan läggas i emissiveNode. */
export const SKYMNING = 0.046

/** Ljuset från lampor mot en yta: cosinus och avstånd i kvadrat. syns = hur mycket av lampan som når fram, 0..1. mjuk = lampans utbredning i kvadrat. */
export function infall(lampor: { p: Vector3; styrka: number }[], p: Vector3, n: Vector3, syns?: (l: Vector3, p: Vector3) => number, mjuk = 0.01) {
  let e = 0
  for (const l of lampor) {
    const dx = l.p.x - p.x, dy = l.p.y - p.y, dz = l.p.z - p.z, d2 = dx * dx + dy * dy + dz * dz, c = dx * n.x + dy * n.y + dz * n.z
    if (c > 0) e += (l.styrka * c) / (Math.sqrt(d2) * (d2 + mjuk)) * (syns ? syns(l.p, p) : 1)
  }
  return e * LAMPA
}

/**
 * Ytorna multiplicerar bilden bakom sig i stället för att läggas ovanpå. Bladen, panelen och snön behåller då sin egen färg och form
 * och blir bara ljusare, precis som av en lampa, utan att deras material behöver känna till julen. Allt ritas i ett anrop.
 */
export class Skenytor {
  private p: number[] = []; private k: number[] = []; private s: number[] = []; private r: number[] = []; private i: number[] = []

  private horn(p: Vector3, k: [number, number, number], e: number, m: number, x: number, y: number, r?: Vector3) {
    this.p.push(p.x, p.y, p.z); this.k.push(...k); this.s.push(e, m, x, y); this.r.push(r?.x ?? 0, r?.y ?? 0, r?.z ?? 0)
  }

  /** Rutnät som ligger på en yta. e = ljus, m = mörker (skuggad himmel) i varje punkt. */
  yta(n: number, m: number, f: (u: number, v: number) => { p: Vector3; e: number; m?: number }) {
    const bas = this.p.length / 3
    for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) { const q = f(a / n, b / m); this.horn(q.p, [0, 0, 0], q.e, q.m ?? 0, 0, 0) }
    for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { const q = bas + a * (m + 1) + b; this.i.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1) }
  }

  /**
   * Rund fläck runt en lampa, vänd mot kameran och flyttad `fram` meter mot den så att det närmaste runt lampan kommer med.
   * ut = sidan lampan sitter på: fläcken släcks när man ser den bakifrån eller från kanten.
   */
  kort(p: Vector3, R: number, fram: number, e: number, ut?: Vector3) {
    const bas = this.p.length / 3
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.horn(p, [x * R, y * R, fram], e, 0, x, y, ut)
    this.i.push(bas, bas + 1, bas + 2, bas, bas + 2, bas + 3)
  }

  /** ljus = lampornas ljus på vit snö i djup natt. Lägre där riktiga ljuskällor redan lyser på samma yta. En uniform, så att alla får samma program. */
  mesh(ljus: readonly [number, number, number] = LAMPLJUS) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3)); g.setAttribute('kort', new Float32BufferAttribute(this.k, 3)); g.setAttribute('sken', new Float32BufferAttribute(this.s, 4)); g.setAttribute('normal', new Float32BufferAttribute(this.r, 3))
    g.setIndex(this.i); g.computeBoundingSphere()
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
    m.blending = CustomBlending; m.blendSrc = DstColorFactor; m.blendDst = OneMinusSrcAlphaFactor
    const k = attribute('kort', 'vec3'), s = varying(attribute('sken', 'vec4')) as unknown as Node<'vec4'>, w = modelWorldMatrix.mul(vec4(positionGeometry, 1)), vy = cameraViewMatrix.mul(w)
    const ut = attribute('normal', 'vec3'), mot = modelWorldMatrix.mul(vec4(ut, 0)).xyz.dot(cameraPosition.sub(w.xyz).normalize()), syns = varying(mix(float(1), smoothstep(0.1, 0.75, mot), ut.dot(ut)))
    m.vertexNode = cameraProjectionMatrix.mul(vec4(vy.xyz.mul(float(1).sub(k.z.div(max(vy.xyz.length(), 0.3)).min(0.7))).add(vec3(k.xy, 0)), 1))
    const r2 = s.zw.dot(s.zw), kant = float(1).sub(r2).max(0)
    m.colorNode = lampandel(VARMT, uniform(new Color(...ljus)) as unknown as Node<'vec3'>).mul(s.x.mul(kant.mul(kant)).div(r2.mul(9).add(1))).mul(syns).mul(uNatt)
    m.opacityNode = s.y.mul(uNatt)
    const mesh = new Mesh(g, m)
    mesh.renderOrder = 2
    return mesh
  }
}

/** Marken runt en gran med lampor: varm utanför grenspetsarna, mörk innanför dem där kronan skymmer himlen. hojd = markens höjd, bredd = hur långt skenet når. */
export function granbotten(ut: Skenytor, lampor: { p: Vector3; styrka: number }[], x: number, z: number, radie: number, hojd: (x: number, z: number) => number, bredd: number, styrka: number, nat: [number, number]) {
  const upp = v3(0, 1, 0), syns = (l: Vector3, p: Vector3) => {
    // Lampan sitter ytterst i kronan: den når marken på sin egen sida, men inte tvärs igenom granen
    const ax = l.x - x, az = l.z - z, a = Math.hypot(ax, az) + 1e-4, px = p.x - x, pz = p.z - z, q = (ax * (px - ax) + az * (pz - az)) / a / (Math.hypot(px - ax, pz - az) + 1e-4)
    return Math.min(1, Math.max(0.03, q * 0.7 + 0.55))
  }
  ut.yta(...nat, (u, v) => {
    const r = u ** 1.25 * bredd, a = v * Math.PI * 2, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, p = v3(X, hojd(X, Z) + 0.04, Z)
    const kant = Math.max(0, 1 - u ** 3) ** 1.5, inne = Math.min(1, Math.max(0, (radie * 1.5 - r) / (radie * 1.1)))
    return { p, e: infall(lampor, p, upp, syns, 0.06) * kant * styrka, m: inne * inne * (3 - 2 * inne) * 0.8 }
  })
}
