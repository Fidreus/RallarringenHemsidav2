// Får webbläsaren i den här miljön att hålla samma gränser som ett vanligt grafikkort. Den tillåter 32 texturer per shader, riktiga datorer och telefoner 16.
// Utan det här syns en för tung yta på provbilderna men är helt borta hos besökaren. Går en shader över gränsen ritas den inte, och det skrivs som ett fel i konsolen.
// Används av foto-, serie- och provverktygen: await sida.addInitScript(riktigaGranser)
export function riktigaGranser() {
  const G = window.WebGL2RenderingContext?.prototype, MAX = 16
  if (!G || G.__granser) return
  G.__granser = true
  const kalla = G.shaderSource, fast = G.attachShader, anvand = G.useProgram, lanka = G.linkProgram, fraga = G.getParameter, antal = new WeakMap(), prog = new WeakMap(), sagt = new WeakSet()
  window.__shaders = []
  // Texturer som deklareras och används i koden
  const rakna = (t) => [...t.matchAll(/^\s*uniform\s+(?:(?:high|medium|low)p\s+)?[iu]?sampler\w+\s+(\w+)\s*(?:\[(\d+)\])?/gm)].reduce((n, m) => n + (t.split(new RegExp(`\\b${m[1]}\\b`)).length > 2 ? Number(m[2] ?? 1) : 0), 0)
  G.shaderSource = function (s, t) { antal.set(s, { n: rakna(t), t }); return kalla.call(this, s, t) }
  G.attachShader = function (p, s) { prog.set(p, [...(prog.get(p) ?? []), s]); return fast.call(this, p, s) }
  G.linkProgram = function (p) {
    const d = (prog.get(p) ?? []).map((s) => ({ typ: this.getShaderParameter(s, this.SHADER_TYPE), ...antal.get(s) })), rad = { vert: 0, frag: 0, kod: '' }
    for (const x of d) if (x.typ === this.FRAGMENT_SHADER) { rad.frag = x.n; rad.kod = x.t } else rad.vert = x.n
    // Det som skickas från hörn till bildpunkt, i hela rader om fyra tal: minst 15 är utlovat i alla webbläsare
    rad.mellan = [...rad.kod.matchAll(/^\s*(?:layout\s*\([^)]*\)\s*)?(?:flat\s+|smooth\s+|centroid\s+)*in\s+\w+\s+\w+/gm)].length
    window.__shaders.push(rad); prog.set(p, prog.get(p) ?? []); p.__rad = rad
    return lanka.call(this, p)
  }
  G.useProgram = function (p) {
    const r = p?.__rad
    if (!r || (r.frag <= MAX && r.vert <= MAX)) return anvand.call(this, p)
    if (!sagt.has(p)) { sagt.add(p); console.error(`[riktigaGranser] En shader använder ${r.frag} texturer (${r.vert} i hörnen), men högst ${MAX} är tillåtet. Ytan ritas inte på en vanlig dator.`) }
    return anvand.call(this, null)
  }
  G.getParameter = function (n) { const v = fraga.call(this, n); return n === this.MAX_TEXTURE_IMAGE_UNITS || n === this.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? Math.min(MAX, v) : n === this.MAX_COMBINED_TEXTURE_IMAGE_UNITS ? Math.min(32, v) : v }
}
