/** Topplistan: rutan med alla listor, och beskedet i resultatet när en ny tid kom med. */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { BANID, BANOR } from '../banor/lista'
import { useSpel } from '../lager'
import { arMin, listnamn, LISTSLAG, MEST, NAMNLANGD, placering, topplista, useTopp, visad, type Listslag, type Topprad } from '../topplista'
import { FORARE, type BanId } from '../typer'
import { Portratt } from './Bilder'
import { Segment } from './Delar'
import { useMenystyrning } from './fokus'
import { dagtext, HEMLIG, LISTA, listflik, SVAR, tidtext } from './text'

const ARSTIDER = [['dag', 'Sommar'], ['jul', 'Vinter']] as const

/** Hur tiden sattes, i så få ord att det får plats under namnet. */
const markning = (r: Topprad, slag: Listslag) => {
  const om = r.svarighet ? SVAR[r.svarighet] : slag === 'varv' ? 'Tidskörning' : ''
  return !r.hjalpratt ? om : om ? `${om}, hjälpratt` : 'Hjälpratt'
}

/** En lista med rader och inte en tabell, så att den kan stå i två spalter på en telefon på tvären. */
export function Topplista({ slag: forst, bana: forstBana, stang }: { slag: Listslag; bana: BanId; stang(): void }) {
  const ref = useMenystyrning<HTMLElement>(stang, true), har = useSpel((s) => s.arstid), s = useTopp()
  const [bana, sattBana] = useState(forstBana), [valt, sattSlag] = useState(forst), slag = BANOR[bana].listor.includes(valt) ? valt : 'varv' // banan bredvid saknar kanske listan
  const [arstid, sattArstid] = useState(har), lista = listnamn(bana, arstid, slag), { rader, gata, vantar } = visad(s, lista)
  useEffect(() => void topplista.hamta(bana, arstid), [bana, arstid])
  return (
    <section ref={ref} className="rr-ark rr-topplista" role="dialog" aria-modal="true" aria-labelledby="rr-topplista">
      <div className="rr-remsa" />
      <header>
        <h2 id="rr-topplista" className="rr-rubrik">Topplista</h2>
        <Segment namn="listbana" etikett="Bana" val={BANID.map((b) => [b, BANOR[b].namn] as const)} nu={bana} valj={(b: BanId) => sattBana(b)} />
        <Segment namn="lista" etikett="Lista" val={BANOR[bana].listor.map((l) => [l, listflik(l, arstid)] as const)} nu={slag} valj={(l) => sattSlag(l)} />
        <Segment namn="listtid" etikett="Årstid" val={ARSTIDER} nu={arstid} valj={(l) => sattArstid(l)} />
        <button type="button" className="rr-kryss" data-forst aria-label="Stäng topplistan" onClick={stang}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" /></svg></button>
      </header>
      <p className="rr-rad" aria-live="polite"><b>{LISTA[slag].namn}</b> {gata || vantar ? `på ${BANOR[bana].ord.i}, bland alla som kört` : 'på den här enheten'}.{!gata && s.tyst && ' Den gemensamma listan svarar inte just nu.'}</p>
      {rader.length ? (
        <ol className="rr-topprader" role="list">
          {rader.map((r, i) => {
            const om = markning(r, slag), min = arMin(s, lista, r)
            return (
              <li key={r.id} data-min={min || undefined}>
                <b className="rr-topplats">{i + 1}</b>
                <span className="rr-mini" style={{ background: FORARE[r.forare].farg }}><Portratt id={r.forare} arstid={arstid} /></span>
                <span className="rr-toppnamn"><b>{r.namn || HEMLIG}</b><span className="rr-dold">{min && ' (du)'} med {FORARE[r.forare].namn}, </span>{om && <small>{om}</small>}</span>
                <span className="rr-topptid"><b>{tidtext(r.tid)}</b><small>{dagtext(r.nar)}</small></span>
              </li>
            )
          })}
        </ol>
      ) : <div className="rr-topptom">{!vantar && <><b aria-hidden="true">1</b><p>{LISTA[slag].tom[arstid]}</p></>}</div>}
    </section>
  )
}

/** I resultatet: platsen och namnfältet om tiden kom med, annars hur långt det var kvar. `oppna` visar hela listan. */
export function Toppruta({ oppna }: { oppna(slag: Listslag): void }) {
  const s = useTopp(), { nya } = s, falt = useRef<HTMLInputElement>(null), arstid = nya?.arstid, bana = nya?.bana
  useEffect(() => { if (bana && arstid) void topplista.hamta(bana, arstid) }, [bana, arstid])
  if (!nya) return null
  const alla = LISTSLAG.flatMap((slag) => nya.rader[slag] ? [placering(s, slag, nya, nya.rader[slag])] : [])
  const [b, ...fler] = alla.filter((p) => p.plats).sort((x, y) => Number(y.gata) - Number(x.gata) || x.plats! - y.plats!), c = fler.find((p) => p.gata === b.gata), sek = (t: number) => t.toFixed(2).replace('.', ',')
  if (!b) {
    const kvar = alla.filter((p) => p.kvar)
    return kvar.length > 0 && <p className="rr-rad">Till plats tio på topplistan fattades {kvar.map((p) => `${sek(p.kvar!)} sekunder ${LISTA[p.slag].pa}`).join(' och ')}.</p>
  }
  const hela = !!s.gata[listnamn(nya.bana, nya.arstid, b.slag)]
  const spara = (e: FormEvent) => {
    e.preventDefault()
    lamna(falt.current!)
    topplista.spara()
  }
  return (
    <div className="rr-toppruta">
      <b className="rr-topprosett" data-plats={b.plats} aria-hidden="true">{b.plats}</b>
      <p className="rr-topptext" role="status">
        <b>Plats {b.plats} {b.gata ? `på topplistan för ${BANOR[nya.bana].ord.i}` : hela ? 'på den här enheten' : 'på topplistan'}</b>
        <span>{LISTA[b.slag].satt} {tidtext(b.tid)}.{c && ` ${LISTA[c.slag].det} gav plats ${c.plats}.`}{b.kvar && ` ${sek(b.kvar)} sekunder till plats ${MEST}.`}</span>
      </p>
      {!nya.klar && (
        <form onSubmit={spara}>
          <label className="rr-dold" htmlFor="rr-toppnamn">Ditt namn på topplistan</label>
          <Namnfalt falt={falt} namn={s.utkast} />
          <button type="submit">Spara</button>
        </form>
      )}
      {/* Finns från början, tom: skärmläsaren läser upp det som ändras i den */}
      <p className={nya.klar ? 'rr-toppsparat' : 'rr-dold'}>
        <span role="status">{nya.klar && <>Sparat som <b>{s.namn || HEMLIG}</b>.</>}</span>
        {nya.klar && <button type="button" className="rr-liten" onClick={() => oppna(b.slag)}>Se topplistan</button>}
      </p>
    </div>
  )
}

/** Fokus går från fältet till Kör igen, och telefonens tangentbord fälls ner. */
const lamna = (falt: HTMLElement) => falt.closest('.rr-ark')?.querySelector<HTMLElement>('[data-forst]')?.focus({ preventScroll: true })

/**
 * Får aldrig fokus av sig självt. Telefonens tangentbord lägger sig ovanpå sidan: så länge det är uppe slutar arket där tangentbordet börjar,
 * och fältet rullas fram.
 */
function Namnfalt({ falt, namn }: { falt: RefObject<HTMLInputElement | null>; namn: string }) {
  const fore = useRef(namn)
  /** Esc ger tillbaka det ifyllda namnet och lämnar fältet. Först nästa Esc stänger arket, och då sparas det. */
  const angra = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    topplista.skriv(fore.current)
    lamna(falt.current!)
  }
  useEffect(() => {
    const f = falt.current!, ark = f.closest<HTMLElement>('.rr-ark')!, v = window.visualViewport, slut = new AbortController(), o = { signal: slut.signal }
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
  return <input ref={falt} id="rr-toppnamn" type="text" value={namn} maxLength={NAMNLANGD} placeholder="Förnamn eller smeknamn" autoComplete="off" autoCapitalize="words" autoCorrect="off" spellCheck={false} enterKeyHint="done" onKeyDown={angra} onChange={(e) => topplista.skriv(e.target.value)} />
}
