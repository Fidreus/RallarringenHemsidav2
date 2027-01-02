/**
 * Topplistan: tavlan genomskinligt över världen bredvid menyn, rutan med alla listor och beskedet i resultatet när poängen kom med.
 * Raderna står som tegel i en mur, varannan förskjuten.
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import type { Lage } from '../../../varld/typer'
import { useKrig, SVARIGHETER } from '../lager'
import { arMin, krigstopp, listnamn, MEST, NAMNLANGD, placering, useKrigstopp, visad, type Krigsrad } from '../topplista'
import { FIGURER, type Svarighet } from '../typer'
import { Figur } from './Bilder'
import { ARSTID, HEMLIG, Klossar, stort, SVAR } from './Delar'
import { useMenystyrning } from './fokus'

const SVARVAL = SVARIGHETER.map((s) => [s, SVAR[s]] as const)
const TIDVAL = [['dag', 'Sommar'], ['jul', 'Vinter']] as const
const dag = (nar: number) => (nar ? new Date(nar).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }).replace('.', '') : '')

/** Frågar servern om årstidens listor, och igen en gång i minuten så länge rutan är uppe. */
export function useHamtning(arstid: Lage) {
  useEffect(() => {
    void krigstopp.hamta(arstid)
    const igen = setInterval(() => { if (!document.hidden) void krigstopp.hamta(arstid) }, 6e4)
    return () => clearInterval(igen)
  }, [arstid])
}

const Rad = ({ r, plats, min, arstid, nar }: { r: Krigsrad; plats: number; min: boolean; arstid: Lage; nar?: boolean }) => (
  <li data-min={min || undefined}>
    <b className="sk-plats">{plats}</b>
    <span className="sk-mini"><Figur id={r.figur} sno={arstid === 'jul'} /></span>
    <span className="sk-radnamn"><b>{r.namn || HEMLIG}</b><span className="sk-dold">{min && ' (du)'} med {FIGURER[r.figur].namn}, </span>{nar && <small>{dag(r.nar)}</small>}</span>
    <b className="sk-radpoang">{r.poang}<span className="sk-dold"> poäng</span></b>
  </li>
)

const tomtext = (s: Svarighet) => `Ingen har kommit in på ${s} än.`

/** Bara att titta på, bredvid arket på breda skärmar. Hela listan öppnas med knappen i menyn. */
export function Tavla({ arstid, svarighet }: { arstid: Lage; svarighet: Svarighet }) {
  const s = useKrigstopp(), lista = listnamn(arstid, svarighet), { rader, gata, vantar } = visad(s, lista), r = useKrig((v) => v.rekord[arstid][svarighet])
  const vem = gata || vantar ? 'alla förare' : 'den här enheten'
  return (
    <section className="sk-tavla" aria-label={`Topplista, ${SVAR[svarighet].toLowerCase()}, ${ARSTID[arstid]}`}>
      <header>
        <h2>Topplista</h2>
        <p>{SVAR[svarighet]}, {ARSTID[arstid]}. {stort(vem.replace('förare', 'spelare'))}.</p>
      </header>
      {rader.length ? (
        <ol role="list">{rader.map((x, i) => <Rad key={x.id} r={x} plats={i + 1} min={arMin(s, lista, x)} arstid={arstid} />)}</ol>
      ) : <p className="sk-tavltom">{vantar ? 'Hämtar listan.' : `${tomtext(svarighet)} Din första match kan bli överst.`}</p>}
      {r && r.matcher > 0 && <p className="sk-egna">Ditt bästa <b>{r.poang}</b> poäng. Vunna matcher <b>{r.vinster} av {r.matcher}</b>.</p>}
    </section>
  )
}

export function Topplista({ arstid: har, svarighet: forst, stang }: { arstid: Lage; svarighet: Svarighet; stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang, true), s = useKrigstopp()
  const [arstid, sattArstid] = useState(har), [svarighet, sattSvar] = useState(forst), lista = listnamn(arstid, svarighet), { rader, gata, vantar } = visad(s, lista)
  useHamtning(arstid)
  return (
    <section ref={ref} className="sk-ark sk-sida sk-listor" role="dialog" aria-modal="true" aria-labelledby="sk-listor">
      <header>
        <h2 id="sk-listor" className="sk-rubrik">Topplista</h2>
        <button type="button" className="sk-kryss" data-forst aria-label="Stäng topplistan" onClick={stang}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" /></svg></button>
        <Klossar namn="listsvar" etikett="Svårighet" val={SVARVAL} nu={svarighet} valj={(v) => sattSvar(v)} />
        <Klossar namn="listtid" etikett="Årstid" val={TIDVAL} nu={arstid} valj={(v) => sattArstid(v)} />
      </header>
      <p className="sk-rad" aria-live="polite">Flest egna poäng i en match, {gata || vantar ? 'bland alla som spelat' : 'på den här enheten'}.{!gata && s.tyst && ' Den gemensamma listan svarar inte just nu.'}</p>
      {rader.length ? (
        <ol className="sk-rader" role="list">{rader.map((x, i) => <Rad key={x.id} r={x} plats={i + 1} min={arMin(s, lista, x)} arstid={arstid} nar />)}</ol>
      ) : <p className="sk-listtom">{vantar ? 'Hämtar listan.' : tomtext(svarighet)}</p>}
    </section>
  )
}

/** I resultatet: platsen och namnfältet om poängen kom med, annars hur långt det var kvar. `oppna` visar hela listan. */
export function Toppruta({ oppna }: { oppna(): void }) {
  const s = useKrigstopp(), { nya } = s, falt = useRef<HTMLInputElement>(null), arstid = nya?.arstid
  useEffect(() => { if (arstid) void krigstopp.hamta(arstid) }, [arstid])
  if (!nya) return null
  const p = placering(s, nya)
  if (!p.plats) return p.kvar ? <p className="sk-rad">Till plats {MEST} på topplistan fattades {p.kvar} poäng.</p> : null
  const hela = !!s.gata[listnamn(nya.arstid, nya.svarighet)]
  const spara = (e: FormEvent) => {
    e.preventDefault()
    lamna(falt.current!)
    krigstopp.spara()
  }
  return (
    <div className="sk-toppruta">
      <p role="status">
        <b>Plats {p.plats} {p.gata ? 'på topplistan' : hela ? 'på den här enheten' : 'på listan'}</b>
        <span>{SVAR[nya.svarighet]}, {ARSTID[nya.arstid]}. {p.poang} poäng.</span>
      </p>
      {!nya.klar && (
        <form onSubmit={spara}>
          <label className="sk-dold" htmlFor="sk-toppnamn">Ditt namn på topplistan</label>
          <Namnfalt falt={falt} namn={s.utkast} />
          <button type="submit">Spara</button>
        </form>
      )}
      {/* Finns från början, tom: skärmläsaren läser upp det som ändras i den */}
      <p className={nya.klar ? 'sk-sparat' : 'sk-dold'}>
        <span role="status">{nya.klar && <>Sparat som <b>{s.namn || HEMLIG}</b>.</>}</span>
        {nya.klar && <button type="button" className="sk-lank" onClick={oppna}>Se topplistan</button>}
      </p>
    </div>
  )
}

/** Fokus går från fältet till Kör igen, och telefonens tangentbord fälls ner. */
const lamna = (falt: HTMLElement) => falt.closest('.sk-ark')?.querySelector<HTMLElement>('[data-forst]')?.focus({ preventScroll: true })

/**
 * Får aldrig fokus av sig självt. Telefonens tangentbord lägger sig ovanpå sidan: så länge det är uppe slutar arket där tangentbordet börjar,
 * och fältet rullas fram.
 */
function Namnfalt({ falt, namn }: { falt: RefObject<HTMLInputElement | null>; namn: string }) {
  const fore = useRef(namn)
  /** Esc ger tillbaka det ifyllda namnet och lämnar fältet. */
  const angra = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    krigstopp.skriv(fore.current)
    lamna(falt.current!)
  }
  useEffect(() => {
    const f = falt.current!, ark = f.closest<HTMLElement>('.sk-ark')!, v = window.visualViewport, slut = new AbortController(), o = { signal: slut.signal }
    const flytta = () => {
      const ram = ark.parentElement!.getBoundingClientRect(), over = v && document.activeElement === f && v.scale < 1.1 ? Math.max(0, ram.bottom - v.offsetTop - v.height) : 0
      ark.toggleAttribute('data-skriver', over > 80)
      ark.style.top = over > 80 ? `${Math.max(0, v!.offsetTop - ram.top)}px` : ''
      ark.style.bottom = over > 80 ? `${over}px` : ''
      if (over > 80) f.scrollIntoView({ block: 'center' })
    }
    v?.addEventListener('resize', flytta, o)
    v?.addEventListener('scroll', flytta, o)
    return () => {
      slut.abort()
      ark.removeAttribute('data-skriver')
      ark.style.top = ark.style.bottom = ''
    }
  }, [falt])
  return <input ref={falt} id="sk-toppnamn" type="text" value={namn} maxLength={NAMNLANGD} placeholder="Förnamn eller smeknamn" autoComplete="off" autoCapitalize="words" autoCorrect="off" spellCheck={false} enterKeyHint="done" onKeyDown={angra} onChange={(e) => krigstopp.skriv(e.target.value)} />
}
