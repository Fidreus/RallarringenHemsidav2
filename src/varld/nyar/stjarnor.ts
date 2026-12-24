/**
 * Allt som glöder: raketernas gnistsvansar, stjärnorna, svansarna, fontänerna och blixtarna, i ett enda ritanrop.
 * Varje stjärna är ett smalt band längs sin egen bana, som räknas ut i vertexsteget ur tiden sedan smällen. Processorn skriver bara
 * några tal per skott (former.ts). Före smällen är samma band gnistor i raketens svans.
 */
import { AdditiveBlending, BufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Vector4 } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { uTid, uVind } from '../miljo'
import type { Kvalitet } from '../typer'
import { FORM, packa, PUNKTER, RADER } from './former'
import { FLEST, lage } from './tabla'
import type { Igang, V3 } from './typer'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

/** Stjärnor per skott, och hur många leder deras band böjs i. */
export const STJARNOR: Record<Kvalitet, [antal: number, leder: number]> = { lag: [104, 3], mellan: [190, 5], hog: [290, 8] }
/** Vindens riktning, samma som röken ur skorstenarna, och farten uppe i luften vid full vind. */
export const VINDEN = [0.94, 0.34] as const, VINDFART = 6
/** Så mycket bredare än själva stjärnan är bandet, för glorian runt om. */
const GLORIA = 2.6
const GULD = T.vec3(1, 0.5, 0.15), GNISTA = T.vec3(1, 0.56, 0.2), VITT = T.vec3(1, 0.93, 0.82), GLOD = T.vec3(1, 0.27, 0.07)
/** Så bred får en gnista vara som mest på nära håll, radianer: det är ögats och kamerans suddighet som gör den bred, inte gnistan själv. Annars blir en komet på tio meters håll en vit pelare. */
const SMAL = 0.0024

/** Bandets hörn: [rad, sida]. Första och sista raden är de rundade ändarna. */
function band(leder: number) {
  const g = new InstancedBufferGeometry(), p: number[] = [], i: number[] = []
  for (let r = 0; r <= leder + 2; r++) p.push(r, -1, 0, r, 1, 0)
  for (let r = 0; r < leder + 2; r++) { const a = r * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setIndex(i)
  return g
}

export function skapaStjarnor(kval: Kvalitet, lugn: boolean) {
  const [N, LEDER] = STJARNOR[kval], data = Array.from({ length: FLEST * RADER }, () => new Vector4()), skott: Nod = T.uniformArray(data, 'vec4')
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
  const vPlats: Nod = T.varyingProperty('vec4', 'vRaketplats'), vLjus: Nod = T.varyingProperty('vec4', 'vRaketljus') // [längs, tvärs, plats i glittret, sken], [färg, glitter]
  const f = (x: number): Nod => T.float(x), uDamp = T.uniform(1)

  m.vertexNode = T.Fn(() => {
    const g = T.positionGeometry, exemplar = T.instanceIndex, plats = exemplar.div(T.uint(N)).toVar(), i = T.float(exemplar.sub(plats.mul(T.uint(N)))).toVar(), bas = T.int(plats).mul(RADER).toVar()
    const S = (k: number): Nod => skott.element(bas.add(k)).toVar()
    const P0 = S(0), P1 = S(1), P2 = S(2), P3 = S(3), P4 = S(4), P5 = S(5), P6 = S(6), P7 = S(7)
    const t = P0.w, stig = P1.x, langd = P1.y, storlek = P1.z, form = P2.w, broms = P4.x, tau = t.sub(stig).toVar()
    const fro = T.uint(P1.w).mul(T.uint(8191)).add(T.uint(i)).mul(T.uint(32)).toVar(), r = (k: number): Nod => T.hash(fro.add(T.uint(k))).toVar()
    const bump = (k: number): Nod => T.vec3(T.hash(fro.add(T.uint(k))), T.hash(fro.add(T.uint(k + 1))), T.hash(fro.add(T.uint(k + 2)))).sub(0.5).mul(2)
    const vind = T.vec3(VINDEN[0], 0, VINDEN[1]).mul(uVind.mul(VINDFART)).toVar()
    const kontroll = (j: Nod): Nod => skott.element(bas.add(8).add(j.clamp(0, PUNKTER - 1))).xyz
    /** En bildpunkts bredd i meter så här långt bort. */
    const punkt = (d: Nod): Nod => d.mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y))
    /** Raketens bana, u = 0 vid starten och 1 vid smällen. */
    const bana = (u: Nod): Nod => {
      const x = u.clamp(0, 1).mul(PUNKTER - 1).toVar(), j = T.int(x.floor().min(PUNKTER - 2)).toVar(), q = x.sub(T.float(j)).toVar(), a = kontroll(j.sub(1)).toVar(), b = kontroll(j).toVar(), c = kontroll(j.add(1)).toVar(), d = kontroll(j.add(2)).toVar()
      return b.add(c.sub(a).add(a.mul(2).sub(b.mul(5)).add(c.mul(4)).sub(d).add(b.sub(c).mul(3).add(d).sub(a).mul(q)).mul(q)).mul(q).mul(0.5))
    }
    /** Raketer går aldrig spikrakt: en liten spiral som växer med farten och dör ut före smällen. */
    const vobbel = (s: Nod): Nod => { const u = s.div(stig); return T.vec3(s.mul(15).add(P1.w).sin(), 0, s.mul(13).add(P1.w.mul(1.7)).cos()).mul(T.smoothstep(0.04, 0.35, u)).mul(u.oneMinus().max(0)).mul(0.16) }

    const rad = g.x, u = rad.sub(1).div(LEDER).clamp(0, 1).toVar(), topp = T.step(f(LEDER + 1.5), rad).sub(T.step(rad, f(0.5))).toVar() // -1 i huvudets runda ände, 1 i svansens
    const p = T.vec3(0).toVar(), langs = T.vec3(0, 1e-4, 0).toVar(), bredd = f(0).toVar(), farg = T.vec3(0).toVar(), glans = f(0).toVar(), glitter = f(0).toVar(), cell = f(0).toVar(), skiva = f(0).toVar(), fram = f(0).toVar()
    const mark = T.step(0.5, S(8 + 4).w).toVar() // en fontän
    const liten = T.step(storlek, 3).toVar() //      en smällare eller en snöpuff vid marken. Nissarnas är 2,1 m, och den minsta bomben 7

    T.If(i.lessThan(1.5), () => {
      // De två första är runda sken: motorn och blixten, och det lugna skenet i röken runt smällen
      skiva.assign(1); cell.assign(i) // 0 = het punkt med lång svag kant, 1 = jämnt mjukt sken
      const brinn = S(8).w, styrka = S(11).w
      T.If(mark.greaterThan(0.5), () => {
        const pa = T.smoothstep(0, 0.6, t).mul(T.smoothstep(langd, langd.sub(1.2), t))
        p.assign(kontroll(T.int(0)).add(T.vec3(0, storlek.mul(i.mul(0.45).add(0.08)), 0))); fram.assign(0.5)
        bredd.assign(T.mix(f(0.2), storlek.mul(0.75), i)); glans.assign(T.mix(f(1.3), f(0.22), i).mul(pa).mul(t.mul(31).sin().mul(0.07).add(1))); farg.assign(T.mix(GNISTA, P2.xyz, i.mul(0.6).add(0.25)))
      }).ElseIf(tau.lessThan(0), () => {
        const huvud = bana(t.div(stig)).add(vobbel(t)), tand = T.exp(t.mul(-13))
        p.assign(T.mix(huvud, kontroll(T.int(0)), i)); fram.assign(i.mul(0.45))
        // En hel solfjäder av kometer tänds på samma ställe: varje sken får vara litet, annars blir de tillsammans en vit sol på gräset
        bredd.assign(T.mix(T.cameraPosition.distance(huvud).mul(0.011).clamp(0.12, 0.7), f(1), i)); farg.assign(T.mix(GNISTA, P2.xyz, f(0.35)))
        glans.assign(T.select(styrka.greaterThan(0), T.mix(T.smoothstep(brinn, brinn.sub(0.12), t).mul(1.1), tand.mul(0.55), i), T.mix(t.mul(61).sin().mul(0.6).add(1.2), f(0), i)))
        bredd.assign(T.select(styrka.greaterThan(0), bredd, f(0.07))) // stubinen på en smällare
        fram.assign(T.max(fram, T.step(styrka, 0).mul(0.3)))
      }).ElseIf(form.lessThan(3.5), () => {
        const tand = T.smoothstep(0, lugn ? 0.12 : 0.05, tau)
        p.assign(P0.xyz.sub(T.vec3(0, T.mix(tau.mul(1.6), f(-0.12), liten), 0))); fram.assign(liten.mul(0.55))
        const blixt = T.exp(tau.mul(T.mix(f(-9), f(-20), liten))).mul(tand).mul(P5.y.mul(0.8).min(4.5)).mul(uDamp), sken = T.smoothstep(0, 0.2, tau).mul(T.exp(tau.div(langd).mul(-1.6))).mul(T.smoothstep(langd, langd.mul(0.6), tau)).mul(kval === 'lag' ? 0.065 : 0.045).mul(liten.oneMinus()).mul(uDamp)
        bredd.assign(T.mix(T.mix(storlek.mul(0.36), storlek.mul(0.6).max(0.4), liten), T.mix(storlek.mul(1.7), storlek.mul(1.9), liten), i)); glans.assign(T.mix(blixt.mul(lugn ? 0.3 : 1).mul(T.mix(f(1), f(0.4), liten)), T.mix(sken, blixt.mul(0.05), liten), i))
        farg.assign(T.mix(T.mix(VITT, P2.xyz, 0.35), P2.xyz, i))
      })
    }).ElseIf(mark.greaterThan(0.5), () => {
      // Fontän: varje band är en gnista som kastas upp, faller och börjar om
      const r1 = r(1), varv = T.sqrt(storlek).mul(0.52).mul(r1.mul(0.5).add(0.62)).toVar(), q = t.div(varv).add(r(2)).toVar(), nr = q.floor(), a = q.fract().mul(varv).toVar(), fodd = t.sub(a)
      const h = (k: number): Nod => T.hash(fro.add(T.uint(k)).add(T.uint(nr.max(0)).mul(T.uint(40503)))), v = h(3).mul(6.2832).toVar(), lut = h(4).pow(0.7).mul(P7.x).toVar(), v0 = T.sqrt(storlek.mul(19.6)).mul(h(5).mul(0.42).add(0.78)).toVar()
      const rikt = T.vec3(v.cos().mul(lut.sin()), lut.cos(), v.sin().mul(lut.sin())), kast = (b: Nod): Nod => rikt.mul(v0.mul(f(1).sub(T.exp(b.mul(broms).negate())).div(broms))).sub(T.vec3(0, b.mul(b).mul(4.3), 0)).add(vind.mul(b).mul(b).mul(0.2))
      const kvar = a.div(varv).toVar(), b = T.max(a.sub(P4.z.mul(u)), 0).toVar(), har = kast(b).toVar(), start = kontroll(T.int(0))
      p.assign(start.add(T.vec3(har.x, har.y.max(0.02), har.z))); langs.assign(kast(b.add(0.02)).sub(kast(b.sub(0.02))))
      bredd.assign(P5.x); farg.assign(T.mix(T.mix(VITT, GNISTA, 0.4), P2.xyz, kvar.mul(1.8).min(1)))
      glans.assign(P5.y.mul(kvar.oneMinus().pow(1.3)).mul(T.exp(u.mul(-1.4))).mul(T.step(0, fodd)).mul(T.step(fodd, langd.sub(0.4))).mul(T.smoothstep(langd.sub(0.4), langd.sub(1.8), fodd).mul(0.7).add(0.3)))
    }).ElseIf(tau.lessThan(0).or(form.greaterThan(3.5)), () => {
      // Raketens svans: gnistor som lämnats längs banan, bromsas och faller
      const brinn = S(8).w, gnistliv = S(9).w, sprid = S(10).w, styrka = S(11).w, komet = T.step(3.5, form).toVar()
      T.If(i.lessThan(4.5).and(t.lessThan(brinn)), () => {
        // Tre band ovanpå varandra: lågan närmast motorn, och bakom den ett allt svagare och glittrigare stråk som binder ihop gnistorna. Utan det blir svansen en streckad linje
        const n = i.sub(2), s = t.sub(u.mul(T.mix(f(0.07), f(0.11), komet)).mul(n.mul(n).mul(1.7).add(1))).max(0)
        p.assign(bana(s.div(stig)).add(vobbel(s))); langs.assign(bana(s.div(stig).add(0.01)).sub(bana(s.div(stig).sub(0.01)))); bredd.assign(T.mix(f(0.08), f(0.17), komet).mul(n.mul(0.25).add(1)))
        farg.assign(T.mix(T.mix(T.mix(VITT, GNISTA, 0.5), T.mix(VITT, P2.xyz, 0.75), komet), GULD, n.mul(0.4).mul(u))); glans.assign(T.mix(f(4), f(3.2), komet).mul(T.exp(u.mul(-2.4))).div(n.mul(n).mul(0.7).add(1))); glitter.assign(n.mul(0.45)); cell.assign(s.mul(40).add(P1.w))
      }).Else(() => {
        const fodd = i.sub(5).add(r(1)).div(N - 5).max(0).mul(brinn).toVar(), a = t.sub(fodd).toVar(), liv = gnistliv.mul(r(2).mul(0.8).add(0.35)).toVar(), v = fodd.div(stig).toVar(), rikt = bana(v.add(0.012)).sub(bana(v.sub(0.012))).add(T.vec3(0, 1e-3, 0)).normalize().toVar(), ut = bump(3).toVar(), k = a.div(liv).toVar()
        const slapp = f(1).sub(T.exp(a.mul(-5))).toVar(), langst = T.mix(r(7).mul(0.3).add(0.1), r(7).mul(0.45).add(0.15), komet).mul(k.oneMinus().max(0.2))
        const har = bana(v).add(vobbel(fodd)).add(ut.mul(ut.length()).mul(sprid).mul(slapp.add(a.mul(0.5)))).sub(rikt.mul(slapp.mul(0.9))).add(vind.mul(a).mul(0.35)).sub(T.vec3(0, a.mul(a).mul(1.7), 0))
        p.assign(har.sub(rikt.mul(langst.mul(u)))); langs.assign(rikt)
        bredd.assign(T.mix(f(0.032), f(0.05), komet).mul(r(6).mul(0.6).add(0.7))); farg.assign(T.mix(T.mix(T.mix(VITT, GNISTA, k.mul(3).add(0.25).min(1)), T.mix(P2.xyz, GULD, k), komet.mul(0.75)), GLOD, k.mul(k)))
        glans.assign(T.step(0, a).mul(T.step(a, liv)).mul(styrka).mul(k.oneMinus().max(0).pow(1.4)).mul(4.6).mul(T.exp(u.mul(-1.2))).mul(r(8).mul(0.9).add(0.35)))
      })
    }).Else(() => {
      // Stjärnorna. Riktningen först, efter formen
      const j = i.sub(2).toVar(), G = T.floor(T.mul(N - 2, P4.w)).toVar(), yttre = T.floor(G.mul(P3.w.oneMinus())).max(1).toVar(), inre = T.step(yttre, j).toVar(), nr = T.mix(j, j.sub(yttre), inre).toVar(), av = T.mix(yttre, G.sub(yttre).max(1), inre).toVar()
      const r1 = r(1), r2 = r(2), r3 = r(3), d = T.vec3(0, 1, 0).toVar(), fart = r1.mul(P7.x).oneMinus().toVar(), tjock = T.vec3(0).toVar()
      /** Jämnt spridda riktningar på en boll, som i en packad bomb. */
      const boll = (k: Nod, n: Nod): Nod => { const y = f(1).sub(k.mul(2).add(1).div(n)).toVar(), w = k.mul(2.39996323).add(P1.w), h = y.mul(y).oneMinus().max(0).sqrt(); return T.vec3(w.cos().mul(h), y, w.sin().mul(h)) }
      T.If(form.equal(FORM.gren), () => {
        const n = P7.w, gren = j.mod(n).toVar(), trad = j.div(n).floor().div(G.div(n)).toVar(), h = (k: number): Nod => T.hash(T.uint(P1.w).mul(T.uint(64)).add(T.uint(gren)).mul(T.uint(8)).add(T.uint(k))), q = boll(gren, n).add(T.vec3(h(1), h(2), h(3)).sub(0.5).mul(0.5))
        d.assign(T.vec3(q.x, q.y.mul(0.8).add(0.3), q.z).normalize()); fart.assign(trad.mul(P7.x).oneMinus().mul(h(4).mul(0.3).add(0.85))); tjock.assign(bump(4).mul(trad.mul(0.03).add(0.022)).mul(storlek))
      }).ElseIf(form.equal(FORM.ring).and(inre.lessThan(0.5)), () => {
        const n = P6.xyz, a = T.cross(n, T.vec3(0.31, 0.2, 0.93)).normalize().toVar(), b = T.cross(n, a), w = nr.add(r2.mul(0.7)).div(av).mul(6.28318)
        d.assign(a.mul(w.cos()).add(b.mul(w.sin())))
      }).ElseIf(form.equal(FORM.hjarta), () => {
        const w = nr.add(0.5).div(av).mul(6.28318).toVar(), s = w.sin(), x = s.mul(s).mul(s), y = w.cos().mul(13).sub(w.mul(2).cos().mul(5)).sub(w.mul(3).cos().mul(2)).sub(w.mul(4).cos()).div(16).add(0.1)
        d.assign(T.vec3(P6.z, 0, P6.x.negate()).mul(x).add(T.vec3(0, y, 0)))
      }).Else(() => { d.assign(boll(nr, av).add(bump(4).mul(0.09)).normalize()); d.y.assign(T.mix(d.y, d.y.abs().mul(0.9).add(0.25), liten)) }) // nere i snön går det bara uppåt
      fart.mulAssign(T.mix(f(1), r2.mul(0.12).add(0.38), inre))

      const fall = P4.y.div(broms), ut = (s: Nod): Nod => { const e = f(1).sub(T.exp(s.mul(broms).negate())).toVar(); return d.mul(storlek.mul(fart)).add(tjock).mul(e).add(T.vec3(vind.x.mul(0.6), fall.negate(), vind.z.mul(0.6)).mul(s.sub(e.div(broms)))) }
      const liv = langd.mul(P7.y.mul(r3).oneMinus()).toVar(), svans = P4.z.mul(r(7).mul(0.5).add(0.75)).toVar(), s1 = T.min(tau, liv).toVar(), s0 = T.max(tau.sub(svans), 0).toVar(), s = T.mix(s1, s0, u).toVar(), a = tau.sub(s).toVar(), alder = tau.div(liv).toVar(), vid = s.div(liv).toVar()
      // Långt bort ryms inte alla: där blir en boll av hundra svansar en vit fläck. Så många som går att skilja åt får vara kvar
      const Rpx = storlek.div(punkt(T.cameraPosition.distance(P0.xyz))).toVar(), ryms = Rpx.mul(Rpx).mul(T.mix(f(0.12), f(0.05), T.smoothstep(0.2, 1, P4.z))).max(24)
      const syns = T.step(j.add(0.5), G).mul(T.step(s0.add(1e-4), s1)).mul(ryms.div(G).sub(r(11)).mul(8).add(1).clamp(0, 1)).toVar()
      // Gnistorna i svansen sjunker medan de falnar
      p.assign(P0.xyz.add(ut(s)).add(T.vec3(vind.x.mul(0.3), -1.15, vind.z.mul(0.3)).mul(a))); langs.assign(ut(s.add(0.012)).sub(ut(s.sub(0.012).max(0))).add(T.vec3(0, 0.02, 0)))
      const mjukt = r(8).sub(0.5).mul(0.24), byt = (v: Nod): Nod => T.mix(P2.xyz, P3.xyz, T.max(inre, T.smoothstep(0.42, 0.66, v.add(mjukt)).mul(P6.w)))
      const huvud = T.exp(a.div(-0.045)).mul(T.step(tau, liv)).mul(P5.y).mul(T.smoothstep(1, 0.72, alder)).mul(alder.mul(-0.45).add(1)), sv = P5.z.mul(T.exp(a.div(svans).mul(-2.3))).mul(T.smoothstep(1.02, 0.7, vid)), tand = T.exp(tau.mul(-11)).toVar()
      farg.assign(T.mix(T.mix(byt(vid), T.mix(GULD, GLOD, a.div(svans).min(1)), P5.w.pow(3).mul(0.85).mul(T.smoothstep(0.02, 0.12, a))), VITT, tand.mul(0.45)))
      // En stjärna tar eld först när den kommit loss ur smällen. Mitten är därför mörk, i stället för en vit sol där alla svansar möts
      const eld = T.smoothstep(r(12).mul(0.04).add(0.01), r(12).mul(0.1).add(0.13), s).max(liten)
      // På slutet flämtar den, var och en i sin egen takt
      const flamt = T.mix(f(1), T.hash(fro.add(T.uint(13)).add(T.uint(tau.mul(17).add(r(10).mul(5)))).mul(T.uint(40503))).mul(1.1).add(0.35), T.smoothstep(0.55, 0.95, alder).mul(lugn ? 0.25 : 0.7))
      glans.assign(huvud.add(sv).mul(tand.mul(0.7).add(1)).mul(eld).mul(flamt).mul(syns).mul(uDamp.sqrt()).mul(T.mix(f(1), f(0.8), inre))); glitter.assign(P5.w.mul(T.smoothstep(0, 0.1, a))); cell.assign(s.mul(24).add(r2.mul(4000)))
      bredd.assign(P5.x.mul(a.div(svans).mul(P5.w).mul(0.8).add(1)))
      // De som ligger kvar i snön efter en smällare studsar inte genom marken
      p.y.assign(T.select(liten.greaterThan(0.5), p.y.max(P0.y.add(0.02)), p.y))

      // Knastret: när stjärnan nästan brunnit ut sprakar den till, som små blixtar som hoppar runt
      const spraktid = langd.mul(r(9).mul(0.42).add(0.3)).toVar(), sp = tau.sub(spraktid).toVar()
      T.If(P7.z.greaterThan(0.5).and(sp.greaterThan(0)), () => {
        const steg = sp.mul(lugn ? 9 : 21).add(r(10).mul(9)).floor(), h = (k: number): Nod => T.hash(fro.add(T.uint(k)).add(T.uint(steg.max(0)).mul(T.uint(40503))))
        p.assign(P0.xyz.add(ut(tau)).add(T.vec3(h(1), h(2), h(3)).sub(0.5).mul(sp.mul(1.6).add(0.9).min(2.4)))); langs.assign(T.vec3(0, 1e-4, 0)); glitter.assign(0)
        farg.assign(T.mix(P3.xyz, GULD, h(4).mul(0.6))); glans.assign(T.step(0.42, h(5)).mul(lugn ? 5 : 11).mul(h(6).mul(0.8).add(0.4)).mul(T.smoothstep(1, 0.45, sp)).mul(T.step(j.add(0.5), G))); bredd.assign(h(7).mul(0.1).add(0.1))
      })
    })

    const vy = T.cameraViewMatrix.mul(T.vec4(p, 1)).xyz.toVar(), avst = vy.length().toVar(), px = punkt(avst).toVar(), smal = bredd.min(avst.mul(SMAL).max(0.012)).toVar()
    const hit = vy.div(avst.max(1e-3)).toVar(), tv = T.cameraViewMatrix.mul(T.vec4(langs, 0)).xyz, sida0 = T.cross(tv, hit).toVar(), l = sida0.length().toVar()
    const sida = T.mix(T.select(l.greaterThan(1e-6), sida0.div(l.max(1e-7)), T.vec3(1, 0, 0)), T.vec3(1, 0, 0), skiva).toVar(), upp = T.mix(T.cross(hit, sida), T.vec3(0, 1, 0), skiva)
    // Aldrig smalare än en bildpunkt: då flimrar inte det som är långt bort. Ljuset minskas i stället, men aldrig så mycket att det försvinner
    const R = T.mix(T.max(smal, px.mul(0.8)).mul(GLORIA), bredd, skiva).toVar(), tunn = T.max(smal.div(px.mul(0.8)), 0.3).min(1)
    const lx = T.mix(topp, rad.div(LEDER + 2).mul(2).sub(1), skiva), syns = T.step(1e-3, glans)
    const ut = vy.add(sida.mul(g.y).sub(upp.mul(T.mix(topp, lx.negate(), skiva))).mul(R).mul(syns))
    vPlats.assign(T.vec4(lx, g.y, cell, skiva))
    vLjus.assign(T.vec4(farg.mul(1.1).sub(0.11).max(-0.03).mul(glans).mul(T.mix(tunn, f(1), skiva)).mul(T.exp(avst.div(-1500))), glitter))
    // Sken nere vid marken får ligga framför snön: djupet räknas som om de var närmare, men plats och storlek är kvar
    const klipp = T.cameraProjectionMatrix.mul(T.vec4(ut, 1)).toVar(), nara = T.cameraProjectionMatrix.mul(T.vec4(ut.mul(f(1).sub(fram)), 1)).toVar()
    return T.vec4(klipp.xy, nara.z.div(nara.w).mul(klipp.w), klipp.w)
  })()

  const profil: Nod = T.Fn(() => {
    const r2 = vPlats.x.mul(vPlats.x).add(vPlats.y.mul(vPlats.y)), k = r2.oneMinus().max(0).toVar(), nr = vPlats.z.floor().toVar(), q = vPlats.z.sub(nr)
    // Glittret sitter kvar där gnistan släpptes, tindrar och slocknar
    const h = T.hash(T.uint(nr.add(uTid.mul(6).add(T.hash(T.uint(nr))).floor().mul(977)))), gnist = h.mul(h).mul(h).mul(5.5).mul(q.mul(q.oneMinus()).mul(4)).add(0.1)
    // En het kärna och en svag gloria i stjärnans egen färg, som i ögat eller en kamera
    const karna = T.exp(r2.mul(-15)), gloria = T.exp(r2.mul(-3.6)).mul(0.2)
    return T.mix(karna.add(gloria).mul(k).mul(T.mix(1, gnist, vLjus.w)), T.mix(f(0.05).div(r2.add(0.05)).mul(k), T.exp(r2.mul(-4.5)), vPlats.z).mul(k), vPlats.w)
  })()
  // Färgen är lite mättad utöver skärmens omfång (vLjus ovan): bildtonen bleker det som är starkt, och kärnorna ska ändå ha färg
  m.colorNode = vLjus.xyz.mul(profil)
  // Tidsfiltret i 'hog' suddar bort det som rör sig: där en stjärna syns kastas historiken, precis som för snöflingorna. De stora mjuka skenen får vara kvar
  if (kval === 'hog') m.mrtNode = T.mrt({ velocity: T.vec4(9, 9, 0, T.step(0.12, T.max(vLjus.x, T.max(vLjus.y, vLjus.z)).mul(profil)).mul(vPlats.w.oneMinus())) })

  const geo = band(LEDER), mesh = new Mesh(geo, m), tal = new Float32Array(FLEST * RADER * 4), kanda = new Int32Array(FLEST)
  geo.instanceCount = N
  mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = 'stjärnor' // syns tills första bilden: då byggs shadern medan sidan laddas
  return {
    mesh, uDamp: uDamp as { value: number },
    /** Skriver in det som är igång, tätt packat, så att bara det som syns ritas. axel(plats) = se axeln i former.ts. */
    uppdatera(igang: readonly Igang[], tid: number, axel: (i: number) => V3) {
      let n = 0
      for (let i = 0; i < igang.length; i++) {
        const q = igang[i]
        if (!q.nr) { kanda[i] = 0; continue }
        const bas = i * RADER * 4
        if (kanda[i] !== q.nr || (q.slag === 'hjarta' && tid < q.start + q.stig)) { packa(q, axel(i), lage, tal, bas); kanda[i] = q.nr }
        for (let k = 0; k < RADER; k++) data[n * RADER + k].fromArray(tal, bas + k * 4)
        data[n++ * RADER].w = tid - q.start
      }
      geo.instanceCount = Math.max(1, n * N)
      mesh.visible = n > 0
    },
    kasta() { geo.dispose(); m.dispose() }
  }
}
