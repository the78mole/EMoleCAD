import { useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { TYPEN, kennbuchstaben, standardPole, typDef } from '../model/library'
import { aktualisieren, neuNummerieren } from '../model/ops'
import {
  TE, aufZaehlerplatz, mitVerteilerbloecken, ausbauen, bauform, beschriftungEntfernen, beschriftungSetzen, bloecke, brauchtAdapter, breiteMm, einbauParams,
  einbauGeraete, einbauStandard, einzelPole, einbaubar, einbauen, einrasten, einbaureihenfolge, fundort, klemmenMass, komponentenMap, lageMm, mitAdapter, planId,
  neuerSchrank, ortLesen, platzMass, platzNutzbreite, PLATZ_RAND, FELD_RAND, luftMm, PRAEFIX_STANDARD, praefixVon, ortText, ortVoll, pruefen, segmentVerschieben, teBreite, teJeReihe, teilVonMm, umbauen, zeilen, type Ort, type Zeile,
} from '../model/schrank'
import { NAR_ARTEN, type NarArt } from '../model/types'
import type { Belegung, Feld, FeldVorlage, Komponente, NpeLage, ParamWert, Projekt, Schrank } from '../model/types'

const VORLAGEN: Record<Schrank['art'], [FeldVorlage, string][]> = {
  zaehlerschrank: [['ehz', 'eHZ (2 Plätze)'], ['dreipunkt', 'Dreipunkt (1 Platz)'], ['dreipunkt-2', 'Dreipunkt (2 übereinander)'], ['verteiler', 'Verteiler'], ['leer', 'Leerfeld']],
  verteiler: [['verteiler', 'Verteiler']],
}
const NPE: [NpeLage | 'leer', string][] = [['oben', 'N/PE oben'], ['unten', 'N/PE unten'], ['keine', 'ohne N/PE'], ['leer', 'Leerer Block']]
/** Abstand der Hutschiene vom linken Feldrand (mm) */
const RAND = FELD_RAND
const NAR_TEXT: Record<NarArt, string> = { sammelschiene: 'NAR Sammelschienen', hutschiene: 'NAR Hutschiene', frei: 'NAR frei (NH)' }
const ZOOM = 'molecad.schrankZoom'
const MAX_NR = 999
/** Pseudo-Gerät „freie Beschriftung“ in der Liste */
const TEXT = '__text'
let blockZaehler = 0
const AKTIV = 'molecad.schrank'

interface Ziel { seg: number; zeile: number; teil: number; mm?: number; fehler: string; kante: boolean }
type Dialog = { art: 'geraet'; id: string } | { art: 'text'; nr: number; e: Belegung }

const farbeVon = (k?: Komponente) => (k ? TYPEN[k.typ]?.farbe ?? '#9aa5ad' : '#9aa5ad')
const kurzVon = (k: Komponente) => k.name || typDef(k.typ).kurz?.(k.params ?? {}) || typDef(k.typ).label
const leiterFarbe = (l: string) => (/^PE/i.test(l) ? 'repeating-linear-gradient(90deg,#3a9a3a 0 3px,#e8c51a 3px 6px)' : /^N/i.test(l) ? '#2f6fd0' : /^L/i.test(l) ? '#8e959b' : '#c9ccd0')

function lies<T>(key: string, d: T, f: (s: string) => T): T {
  try { const v = localStorage.getItem(key); return v === null ? d : f(v) } catch { return d }
}

export function SchrankEditor({ projekt, onChange }: { projekt: Projekt; onChange: (p: Projekt) => void }) {
  const schraenke = projekt.schraenke ?? []
  const [aktiv, setAktiv] = useState(() => lies(AKTIV, 0, Number))
  const [s, setS] = useState(() => lies(ZOOM, 0.8, Number))
  const [sel, setSel] = useState<string>()
  const [msg, setMsg] = useState('')
  const [ziel, setZiel] = useState<Ziel>()
  const [dialog, setDialog] = useState<Dialog>()
  /** Rückgängig: je Schritt Stand davor und danach; gilt nur, solange das Projekt noch der Stand danach ist
   *  (nach Öffnen einer anderen Datei oder Änderungen anderswo nicht mehr) */
  const [hist, setHist] = useState<{ vor: Projekt; nach: Projekt }[]>([])
  const [segOrdnung, setSegOrdnung] = useState<number[]>()
  const zieh = useRef<string | undefined>(undefined)
  const segZieh = useRef<number | undefined>(undefined)
  /** Für die Darstellung: gerade gezogenes Gerät bzw. Segment */
  const [ziehId, setZiehId] = useState<string>()
  const [segZiehI, setSegZiehI] = useState<number>()
  const klick = useRef({ k: '', t: 0 })

  const idx = Number.isInteger(aktiv) && aktiv >= 0 ? Math.min(aktiv, Math.max(0, schraenke.length - 1)) : 0
  const schrank = schraenke[idx]
  const ks = useMemo(() => komponentenMap(projekt), [projekt])
  useEffect(() => { try { localStorage.setItem(ZOOM, String(s)); localStorage.setItem(AKTIV, String(idx)) } catch { /* egal */ } }, [s, idx])

  const aendern = (p: Projekt, m = '') => {
    const basis = hist.length && hist[hist.length - 1].nach === projekt ? hist : []
    setHist([...basis.slice(-49), { vor: projekt, nach: p }])
    onChange(p)
    setMsg(m)
  }
  const rueckgaengig = () => {
    const letzt = hist[hist.length - 1]
    if (!letzt || letzt.nach !== projekt) return
    setHist((h) => h.slice(0, -1))
    onChange(letzt.vor)
    setMsg('Rückgängig gemacht')
  }
  const umbauMeldung = (raus: string[], m: string) => (raus.length ? `Passt nicht mehr, zurück in die Bibliothek: ${raus.join(', ')}` : m)

  const doppel = (k: string) => {
    const n = Date.now()
    const ja = klick.current.k === k && n - klick.current.t < 400
    klick.current = { k: ja ? '' : k, t: n }
    return ja
  }

  // ---------- ohne Schrank ----------
  if (!schrank) {
    return (
      <div className="schrank-leer">
        <p>Dieses Projekt hat noch keinen Schrank. Lege einen Zählerschrank oder Verteiler an und ziehe die Geräte aus dem Plan hinein.</p>
        <div className="reihe">
          <button className="primaer" onClick={() => aendern({ ...projekt, schraenke: [neuerSchrank(1, 'zaehlerschrank')] }, 'Zählerschrank angelegt')}>+ Zählerschrank</button>
          <button onClick={() => aendern({ ...projekt, schraenke: [neuerSchrank(1, 'verteiler')] }, 'Verteiler angelegt')}>+ Verteiler</button>
        </div>
      </div>
    )
  }

  const teN = teJeReihe(schrank)
  const nr = schrank.nr
  // Einzel-LS erscheinen als ihre Einzelpole (FC2.1 …), die getrennt eingebaut werden
  const geraete = einbauGeraete(projekt).filter(einbaubar)
  const frei = geraete.filter((k) => !fundort(projekt, k.id))
  const verbaut = geraete.length - frei.length

  // ---------- Schränke ----------
  const schrankNeu = (art: Schrank['art']) => {
    const n = Math.max(0, ...schraenke.map((x) => x.nr)) + 1
    if (n > MAX_NR) { setMsg(`Schranknummern gehen bis ${MAX_NR}`); return }
    const neu = neuerSchrank(n, art)
    if (art === 'verteiler') neu.name = `Verteiler ${n}`
    aendern({ ...projekt, schraenke: [...schraenke, neu] }, `Schrank ${n} angelegt`)
    setAktiv(schraenke.length)
  }
  const schrankSetzen = (neu: Partial<Schrank>) => aendern({ ...projekt, schraenke: schraenke.map((x, i) => (i === idx ? { ...x, ...neu } : x)) })
  const schrankLoeschen = () => {
    if (!confirm(`Schrank ${nr} „${schrank.name ?? ''}“ mit seiner Belegung löschen? Die Geräte bleiben im Plan.`)) return
    const rest = schraenke.filter((_, i) => i !== idx)
    aendern({ ...projekt, schraenke: rest.length ? rest : undefined }, `Schrank ${nr} gelöscht`)
    setAktiv(Math.max(0, idx - 1))
  }
  const nrSetzen = (v: number) => {
    if (!Number.isInteger(v) || v < 1 || v > MAX_NR) { setMsg(`Schranknummer 1 bis ${MAX_NR}`); return }
    if (schraenke.some((x, i) => i !== idx && x.nr === v)) { setMsg(`Schrank ${v} gibt es schon`); return }
    schrankSetzen({ nr: v })
  }
  const teSetzen = (v: number) => {
    if (!Number.isInteger(v) || v < 1 || v > 48) return
    const r = umbauen(projekt, nr, (x) => { x.te = v })
    aendern(r.projekt, umbauMeldung(r.raus, `${v} TE je Reihe`))
  }

  // ---------- Felder ----------
  const feldAendern = (i: number, fn: (f: Feld, ids: string[], x: Schrank) => void) => {
    const r = umbauen(projekt, nr, (x, ids) => fn(x.felder[i], ids[i], x))
    aendern(r.projekt, umbauMeldung(r.raus, `Segment ${i + 1} geändert, Koordinaten angepasst`))
  }
  const vorlageSetzen = (i: number, v: FeldVorlage) => feldAendern(i, (f) => {
    const warZaehlerfeld = f.vorlage !== 'verteiler' && f.vorlage !== 'leer'
    f.vorlage = v
    // Verteilerblöcke eines Zählerfelds bleiben beim Wechsel der Bauform (auch zum Verteilerfeld) erhalten
    if (v === 'verteiler') { if (!f.bloecke?.length) f.bloecke = [{ reihen: 4, npe: 'oben' }] } else { if (v === 'leer' || !warZaehlerfeld) delete f.bloecke; delete f.apz }
    if (v === 'verteiler' || v === 'leer') { delete f.aar; delete f.nar }
  })
  const segmentNeu = () => {
    const r = umbauen(projekt, nr, (x) => { x.felder.push(x.art === 'verteiler' ? { vorlage: 'verteiler', bloecke: [{ reihen: 4, npe: 'oben' }] } : { vorlage: 'ehz' }) })
    aendern(r.projekt, `Segment ${schrank.felder.length + 1} angefügt`)
  }
  const segmentLoeschen = (i: number) => {
    if (schrank.felder.length < 2) { setMsg('Ein Schrank braucht mindestens ein Segment'); return }
    const r = umbauen(projekt, nr, (x) => { x.felder.splice(i, 1) })
    aendern(r.projekt, umbauMeldung(r.raus, `Segment ${i + 1} entfernt, Koordinaten angepasst`))
  }
  const segmentZiehen = (von: number, nach: number) => {
    if (nach === von || nach === von + 1) return
    const r = segmentVerschieben(projekt, nr, von, nach)
    const neu = nach > von ? nach : nach + 1
    aendern(r.projekt, umbauMeldung(r.raus, `Segment ${von + 1} verschoben, jetzt Segment ${neu}; Koordinaten angepasst`))
  }

  // ---------- Einbauen ----------
  const setzen = (id: string, z: Ziel) => {
    if (z.fehler) { setMsg(z.fehler); return }
    if (id === TEXT) {
      try {
        const o = { seg: z.seg, zeile: z.zeile, teil: z.teil }
        const p = beschriftungSetzen(projekt, nr, o, 'Reserve', 1, undefined, z.mm)
        aendern(p, `Beschriftung auf ${ortVoll(schrank, o)}; Doppelklick zum Ändern`)
        const e = p.schraenke?.find((x) => x.nr === nr)?.belegung?.find((x) => !x.id && x.ort === ortText(o))
        if (e) setDialog({ art: 'text', nr, e })
        setSel(undefined)
      } catch (e) { setMsg((e as Error).message) }
      return
    }
    try {
      aendern(einbauen(projekt, nr, id, { seg: z.seg, zeile: z.zeile, teil: z.teil }, z.mm), `${id} eingebaut auf ${ortVoll(schrank, z)}`)
      setSel(id)
    } catch (e) { setMsg((e as Error).message) }
  }
  const ausbau = (id: string) => { aendern(ausbauen(projekt, id), `${id} ausgebaut`); setSel(undefined) }
  const nummerieren = () => {
    const vorher = projekt.komponenten.map((k) => k.id)
    const p = neuNummerieren(projekt, einbaureihenfolge(projekt))
    const wechsel = p.komponenten.map((k, i) => [vorher[i], k.id]).filter(([a, b]) => a !== b)
    aendern(p, wechsel.length ? `Neu nummeriert: ${wechsel.map(([a, b]) => `${a}→${b}`).join(', ')}` : 'Nummerierung war schon in Einbaureihenfolge')
    setSel(undefined)
  }

  /** Zielplatz aus Mausposition in einer Zeile; auf Reihen Einrasten am TE-Raster oder an der Kante eines Nachbargeräts */
  const zielVon = (ev: { clientX: number; currentTarget: HTMLElement; target: EventTarget }, si: number, zi: number, z: Zeile, id: string): Ziel => {
    const o0 = { seg: si + 1, zeile: zi + 1 }
    const was = id === TEXT ? { breite: 1 } : { id }
    if (z.art === 'platz') {
      const pl = (ev.target as HTMLElement).closest<HTMLElement>('[data-platz]')
      const teil = pl ? Number(pl.dataset.platz) : 1
      return { ...o0, teil, fehler: pl ? pruefen(schrank, ks, { ...o0, teil }, was) : 'Auf einen Zählerplatz oder in den Zählerbauch ziehen', kante: false }
    }
    if (z.art !== 'reihe' || (id !== TEXT && !ks.get(id))) return { ...o0, teil: 1, fehler: pruefen(schrank, ks, { ...o0, teil: 1 }, was), kante: false }
    const r = ev.currentTarget.getBoundingClientRect()
    return { ...o0, ...einrasten(schrank, ks, o0.seg, o0.zeile, (ev.clientX - r.left) / s - RAND, was) }
  }

  const zeileDragOver = (ev: DragEvent<HTMLDivElement>, si: number, zi: number, z: Zeile) => {
    const id = zieh.current
    if (!id) return
    const zz = zielVon(ev, si, zi, z, id)
    setZiel(zz)
    if (!zz.fehler) ev.preventDefault()
  }
  const zeileDrop = (ev: DragEvent<HTMLDivElement>, si: number, zi: number, z: Zeile) => {
    ev.preventDefault()
    const id = zieh.current
    ziehEnde()
    if (id) setzen(id, zielVon(ev, si, zi, z, id))
  }
  const zeileKlick = (ev: ReactMouseEvent<HTMLDivElement>, si: number, zi: number, z: Zeile) => {
    const t = ev.target as HTMLElement
    if (t.closest('.sg-geraet')) return
    if (sel && !fundort(projekt, sel)) setzen(sel, zielVon(ev, si, zi, z, sel))
    else if (sel) { const zz = zielVon(ev, si, zi, z, sel); if (!zz.fehler) setzen(sel, zz); else setMsg(zz.fehler) }
  }
  const zeileMaus = (ev: ReactMouseEvent<HTMLDivElement>, si: number, zi: number, z: Zeile) => {
    if (zieh.current) return
    if (sel && !fundort(projekt, sel)) { setZiel(zielVon(ev, si, zi, z, sel)); return }
    const r = ev.currentTarget.getBoundingClientRect()
    const teil = z.art === 'reihe' ? Math.max(1, Math.min(teN, teilVonMm((ev.clientX - r.left) / s - RAND))) : Number((ev.target as HTMLElement).closest<HTMLElement>('[data-platz]')?.dataset.platz ?? 1)
    setZiel({ seg: si + 1, zeile: zi + 1, teil, fehler: '', kante: false })
  }

  const ziehStart = (ev: DragEvent, id: string) => {
    zieh.current = id
    setZiehId(id)
    ev.dataTransfer.setData('text/plain', id)
    ev.dataTransfer.effectAllowed = 'move'
    ev.stopPropagation()
  }
  const ziehEnde = () => { zieh.current = undefined; setZiehId(undefined); setZiel(undefined) }

  // ---------- Darstellung ----------
  const geraetKlick = (ev: ReactMouseEvent, e: Belegung) => {
    ev.stopPropagation()
    if (doppel(e.id ?? e.ort)) { setDialog(e.id ? { art: 'geraet', id: e.id } : { art: 'text', nr, e }); return }
    if (e.id) { setSel(e.id === sel ? undefined : e.id); setMsg('') }
  }

  const geraet = (e: Belegung, o: Ort, z: Zeile, oben: number) => {
    const k = e.id ? ks.get(e.id) : undefined
    const links = (RAND + lageMm(e, o)) * s
    const titel = k ? `${k.id} ${kurzVon(k)}` : e.text ?? ''
    const gemeinsam = {
      title: titel, draggable: !!e.id, 'data-id': e.id,
      onDragStart: e.id ? (ev: DragEvent) => ziehStart(ev, e.id!) : undefined, onDragEnd: ziehEnde,
      onClick: (ev: ReactMouseEvent) => geraetKlick(ev, e),
    }
    if (k?.typ === 'klemmleiste') {
      const m = klemmenMass(k)
      return (
        <div key={e.id ?? e.ort} {...gemeinsam} className={`sg-geraet sg-kl${sel === e.id ? ' sel' : ''}`} style={{ left: links, top: oben - 24, width: m.mm * s, height: 70 }}>
          <em>{k.id}</em><small>1…{m.n}</small>
          <div className="sg-kls">
            {m.endLinks && <u style={{ width: m.ehb * s }} title="Endklemme" />}
            {m.namen.map((l, j) => {
              const ap = m.ab.includes(j + 1) ? <b key="a" className="sg-ap" style={{ width: m.abb * s }} title={`Abdeckplatte an Klemme ${j + 1}`} /> : null
              const kl = <span key="k" style={{ width: m.kb * s, background: leiterFarbe(l) }} title={`Klemme ${j + 1}: ${l}`} />
              return <span key={j} className="sg-klemme">{m.abSeite === 'links' ? [ap, kl] : [kl, ap]}</span>
            })}
            {m.endRechts && <u style={{ width: m.ehb * s }} title="Endklemme" />}
          </div>
        </div>
      )
    }
    const b = k ? teBreite(k) : Math.max(1, e.breite ?? 1)
    return (
      <div key={e.id ?? e.ort} {...gemeinsam} className={`sg-geraet${sel && sel === e.id ? ' sel' : ''}${k ? '' : ' frei'}`} style={{ left: links + luftMm(k, b * TE) * s, top: oben - 24, width: (b * TE - 2 * luftMm(k, b * TE)) * s, height: 70 }}>
        <i style={{ background: farbeVon(k) }} />
        <span>{e.id ?? e.text}</span>
        {z.sammelschiene && k && mitAdapter(k) && <b title="mit Sammelschienenadapter">A</b>}
      </div>
    )
  }

  const geist = (si: number, zi: number, z: Zeile, oben: number) => {
    if (!ziel || ziel.seg !== si + 1 || ziel.zeile !== zi + 1) return null
    const id = ziehId ?? (sel && (sel === TEXT || !fundort(projekt, sel)) ? sel : undefined)
    const k = id ? ks.get(id) : undefined
    if (!k && id !== TEXT) return null
    if (z.art === 'reihe') {
      const x = ziel.mm ?? (ziel.teil - 1) * TE
      return <div className={`sg-geist${ziel.fehler ? ' schlecht' : ''}`} style={{ left: (RAND + x) * s, top: oben - 24, width: (k ? breiteMm(k) : TE) * s, height: 70 }} />
    }
    if (z.art === 'platz') {
      const p = platzMass(z, ziel.teil)
      return <div className={`sg-geist${ziel.fehler ? ' schlecht' : ''}`} style={{ left: p.l * s, top: p.t * s, width: p.w * s, height: p.h * s }} />
    }
    return null
  }

  const reihenfolge = segOrdnung ?? schrank.felder.map((_, i) => i)
  const front = (
    <div className="sg-front">
      {reihenfolge.map((si) => {
        const f = schrank.felder[si]
        return (
          <div key={si} className="sg-seg" style={{ width: (teN * TE + 2 * RAND) * s }}>
            <div className="sg-seg-kopf">Segment {si + 1}</div>
            {zeilen(f, schrank).map((z, zi) => {
              const hoch = z.h * s
              const oben = ((z.npeOben ?? 0) + (z.h - (z.npeOben ?? 0) - (z.npeUnten ?? 0)) / 2) * s - 11
              const hier = (schrank.belegung ?? []).map((e) => ({ e, o: ortLesen(e.ort) })).filter((x): x is { e: Belegung; o: Ort } => !!x.o && x.o.seg === si + 1 && x.o.zeile === zi + 1)
              return (
                <div key={zi} className={`sg-zeile ${z.art}${z.beginn ? ' beginn' : ''}${z.bereich === 'apz' ? ' apz' : ''}`} style={{ height: hoch }}
                  onDragOver={(ev) => zeileDragOver(ev, si, zi, z)} onDrop={(ev) => zeileDrop(ev, si, zi, z)}
                  onMouseMove={(ev) => zeileMaus(ev, si, zi, z)} onMouseLeave={() => { if (!zieh.current) setZiel(undefined) }} onClick={(ev) => zeileKlick(ev, si, zi, z)}>
                  <span className="sg-zn">Z{zi + 1}</span>
                  {(z.beginn || z.art !== 'reihe') && <span className="sg-bn">{z.name}</span>}
                  {z.npeOben ? <div className="sg-npe" style={{ left: RAND * s, top: 19 * s, width: teN * TE * s, height: 30 * s }}><span>N</span><span>PE</span></div> : null}
                  {z.npeUnten ? <div className="sg-npe" style={{ left: RAND * s, top: hoch - 34 * s, width: teN * TE * s, height: 30 * s }}><span>N</span><span>PE</span></div> : null}
                  {z.art === 'reihe' && (z.sammelschiene
                    ? ['L1', 'L2', 'L3', 'N', 'PE'].map((n, j) => [
                      <div key={n} className="sg-ss" style={{ left: RAND * s, width: teN * TE * s, top: oben - 36 + j * 20 }} />,
                      <span key={n + 't'} className="sg-ssl" style={{ left: (RAND + teN * TE + 2) * s, top: oben - 40 + j * 20 }}>{n}</span>,
                    ])
                    : z.frei
                      ? <div className="sg-platte" style={{ left: RAND * s, width: teN * TE * s, top: 20 * s, height: (z.h - 40) * s }} />
                      : <div className="sg-schiene" style={{ left: RAND * s, width: teN * TE * s, top: oben }} />)}
                  {z.art === 'reihe' && <div className="sg-raster" style={{ left: RAND * s, top: oben - 14 }}>{Array.from({ length: teN }, (_, i) => <span key={i} style={{ width: TE * s }} />)}</div>}
                  {z.art === 'reihe' && hier.map(({ e, o }) => geraet(e, o, z, oben))}
                  {z.art === 'platz' && Array.from({ length: z.plaetze ?? 1 }, (_, i) => {
                    const p = platzMass(z, i + 1)
                    const e = hier.find((x) => x.o.teil === i + 1)?.e
                    const k = e?.id ? ks.get(e.id) : undefined
                    const zaehler = !!k && aufZaehlerplatz(k) && p.art === 'zaehler'
                    // belegt ohne Zähler: kurze Hutschiene, Gerät in seiner Breite links darauf
                    const schiene = !!e && !zaehler
                    const gw = Math.min(platzNutzbreite(p), e ? (k ? breiteMm(k) : Math.max(1, e.breite ?? 1) * TE) : p.w), gh = Math.min(90, p.h - 8)
                    const titel = k ? `${k.id} ${kurzVon(k)}` : e?.text ?? ''
                    return [
                      <div key={'p' + i} className={`sg-platz${p.art === 'bauch' ? ' bauch' : ''}`} data-platz={i + 1} style={{ left: p.l * s, top: p.t * s, width: p.w * s, height: p.h * s }}>
                        {!e && <>Platz {i + 1}<br />{p.art === 'bauch' ? 'Zählerbauch' : z.platz === 'ehz' ? 'eHZ' : 'Dreipunkt'}</>}
                      </div>,
                      schiene ? <div key={'s' + i} className="sg-schiene" style={{ left: (p.l + PLATZ_RAND) * s, width: platzNutzbreite(p) * s, top: (p.t + p.h / 2) * s - 3 }} /> : null,
                      e ? (
                        <div key={'z' + i} className={`sg-geraet${zaehler ? ' sg-zaehler' : ''}${k ? '' : ' frei'}${sel && sel === e.id ? ' sel' : ''}`} data-platz={i + 1} draggable={!!e.id} title={titel}
                          onDragStart={e.id ? (ev) => ziehStart(ev, e.id!) : undefined} onDragEnd={ziehEnde} onClick={(ev) => geraetKlick(ev, e)}
                          style={zaehler
                            ? { left: p.l * s + 4, top: p.t * s + 4, width: p.w * s - 8, height: p.h * s - 8 }
                            : { left: (p.l + PLATZ_RAND + luftMm(k, gw)) * s, top: (p.t + (p.h - gh) / 2) * s, width: (gw - 2 * luftMm(k, gw)) * s, height: gh * s }}>
                          <i style={{ background: farbeVon(k) }} /><span>{zaehler ? <>{k!.id}<br />{kurzVon(k!)}</> : e.id ?? e.text}</span>
                        </div>
                      ) : null,
                    ]
                  })}
                  {geist(si, zi, z, oben)}
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )

  // ---------- Segment-Einstellungen ----------
  const segKarten = reihenfolge.map((i) => {
    const f = schrank.felder[i]
    return (
      <div key={i} className={`sg-segkarte${segZiehI === i ? ' zieht' : ''}`}
        onDragOver={(ev) => {
          const von = segZieh.current
          if (von === undefined) return
          ev.preventDefault()
          if (von === i) return
          const r = ev.currentTarget.getBoundingClientRect()
          const vor = ev.clientX < r.left + r.width / 2
          const ord = reihenfolge.filter((x) => x !== von)
          const pos = ord.indexOf(i) + (vor ? 0 : 1)
          ord.splice(pos, 0, von)
          if (ord.join() !== reihenfolge.join()) setSegOrdnung(ord)
        }}
        onDrop={(ev) => {
          ev.preventDefault()
          const von = segZieh.current
          segZieh.current = undefined
          setSegZiehI(undefined)
          const ord = segOrdnung
          setSegOrdnung(undefined)
          if (von === undefined || !ord) return
          const j = ord.indexOf(von)
          segmentZiehen(von, j > von ? j + 1 : j)
        }}>
        <span className="sg-griff" draggable title="Ziehen zum Umsortieren" aria-label={`Segment ${i + 1} verschieben`}
          onDragStart={(ev) => { segZieh.current = i; setSegZiehI(i); ev.dataTransfer.setData('text/plain', 'segment'); ev.dataTransfer.effectAllowed = 'move' }}
          onDragEnd={() => { segZieh.current = undefined; setSegZiehI(undefined); setSegOrdnung(undefined) }}>⠿</span>
        <b>Segment {i + 1}</b>
        <select value={f.vorlage} onChange={(ev) => vorlageSetzen(i, ev.target.value as FeldVorlage)} aria-label="Vorlage">
          {VORLAGEN[schrank.art].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {f.vorlage !== 'verteiler' && f.vorlage !== 'leer' && (
          <select value={mitVerteilerbloecken(f) ? 'bloecke' : f.aar ?? 2} aria-label="Reihen im AAR" onChange={(ev) => feldAendern(i, (x, ids) => {
            const a = ev.target.value
            if (a === 'bloecke') {
              // ältere Schränke: Hutschienen mit N/PE-Klemmen über dem Zählerplatz statt AAR
              delete x.aar
              if (!x.bloecke?.length) { x.bloecke = [{ reihen: 2, npe: 'oben' }]; ids.splice(0, ids.length, `neu${++blockZaehler}`) }
              return
            }
            delete x.bloecke
            ids.splice(0, ids.length)
            if (a === '0' || a === '1') x.aar = Number(a) as 0 | 1; else delete x.aar
          })}>
            <option value={2}>AAR 2 Reihen</option><option value={1}>AAR 1 Reihe</option><option value={0}>kein AAR</option><option value="bloecke">Verteilerblöcke</option>
          </select>
        )}
        {f.vorlage !== 'verteiler' && f.vorlage !== 'leer' && (
          <select value={f.nar ?? 'sammelschiene'} onChange={(ev) => feldAendern(i, (x) => { const n = NAR_ARTEN[ev.target.selectedIndex]; if (n && n !== 'sammelschiene') x.nar = n; else delete x.nar })} aria-label="Ausführung NAR">
            {NAR_ARTEN.map((n) => <option key={n} value={n}>{NAR_TEXT[n]}</option>)}
          </select>
        )}
        {schrank.art === 'zaehlerschrank' && (
          <label className="check"><input type="checkbox" checked={!!f.aufsatz} onChange={(ev) => feldAendern(i, (x) => { if (ev.target.checked) x.aufsatz = true; else delete x.aufsatz })} /> Aufsatz</label>
        )}
        {f.vorlage === 'verteiler' && schrank.art === 'zaehlerschrank' && (
          <label className="check"><input type="checkbox" checked={!!f.apz} onChange={(ev) => feldAendern(i, (x) => { if (ev.target.checked) x.apz = true; else delete x.apz })} /> APZ</label>
        )}
        {(f.vorlage === 'verteiler' || mitVerteilerbloecken(f)) && bloecke(f).map((b, bi) => (
          <span key={bi} className="sg-block">
            Block {bi + 1}:
            <input type="number" min={1} max={12} value={b.reihen} aria-label={`Reihen in Block ${bi + 1}`}
              onChange={(ev) => { const v = Number(ev.target.value); if (v >= 1 && v <= 12) feldAendern(i, (x) => { x.bloecke = bloecke(x); x.bloecke[bi].reihen = v }) }} /> R.
            <select value={b.leer ? 'leer' : b.npe} aria-label="N/PE-Leiste" onChange={(ev) => feldAendern(i, (x) => {
              x.bloecke = bloecke(x)
              const v = ev.target.value as NpeLage | 'leer'
              if (v === 'leer') x.bloecke[bi] = { reihen: x.bloecke[bi].reihen, npe: 'keine', leer: true }
              else x.bloecke[bi] = { reihen: x.bloecke[bi].reihen, npe: v }
            })}>
              {NPE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {bloecke(f).length > 1 && <button aria-label={`Block ${bi + 1} entfernen`} onClick={() => feldAendern(i, (x, ids) => { x.bloecke = bloecke(x); x.bloecke.splice(bi, 1); ids.splice(bi, 1) })}>✕</button>}
          </span>
        ))}
        {(f.vorlage === 'verteiler' || mitVerteilerbloecken(f)) && <button onClick={() => feldAendern(i, (x, ids) => { x.bloecke = [...bloecke(x), { reihen: 2, npe: 'oben' }]; ids.push(`neu${++blockZaehler}`) })}>+ Block</button>}
        <span className="spacer" />
        <button onClick={() => segmentLoeschen(i)} aria-label={`Segment ${i + 1} entfernen`} title="Segment entfernen">✕</button>
      </div>
    )
  })

  // ---------- Info ----------
  const selK = sel ? ks.get(sel) : undefined
  const selFund = sel ? fundort(projekt, sel) : undefined
  let info: React.ReactNode
  if (ziel) {
    const ab = ziel.mm !== undefined ? ziel.mm - (ziel.teil - 1) * TE : 0
    const id = ziehId ?? (sel && !selFund ? sel : undefined)
    const z = zeilen(schrank.felder[ziel.seg - 1], schrank)[ziel.zeile - 1]
    info = <>
      <span className="sg-koord">{ortVoll(schrank, ziel)}</span>
      {ab > 0.05 && <span className="leise">+{ab.toFixed(1).replace('.', ',')} mm{ziel.kante ? ' · an Gerätekante' : ''}</span>}
      {id && <span className={ziel.fehler ? 'fehler' : 'leise'}>{ziel.fehler || (z?.sammelschiene && ks.get(id) && mitAdapter(ks.get(id)!) ? 'frei · mit Sammelschienenadapter' : 'frei')}</span>}
    </>
  } else if (sel === TEXT) {
    info = <span className="leise">Freie Beschriftung: Platz auf einer Reihe anklicken</span>
  } else if (selK) {
    info = <>
      <b>{selK.id}</b> <span>{typDef(selK.typ).label} {kurzVon(selK)}</span>
      {selFund
        ? <><span className="sg-koord">{ortVoll(selFund.schrank, selFund.ort)}</span><button onClick={() => setDialog({ art: 'geraet', id: selK.id })}>Bearbeiten</button><button onClick={() => ausbau(selK.id)}>Ausbauen</button></>
        : <span className="leise">Platz im Schrank anklicken oder Gerät hineinziehen</span>}
    </>
  }

  return (
    <div className="schrank-editor">
      <aside className="sg-bibliothek" onDragOver={(ev) => { if (zieh.current && fundort(projekt, zieh.current)) ev.preventDefault() }}
        onDrop={(ev) => { ev.preventDefault(); const id = zieh.current; ziehEnde(); if (id && fundort(projekt, id)) ausbau(id) }}>
        <h3>Geräte aus dem Plan</h3>
        <p className="leise">{verbaut} von {verbaut + frei.length} eingebaut</p>
        {frei.length === 0 && <p className="sg-alle">Alles verbaut ✓<br /><span className="leise">Ein Gerät hierher zurückziehen baut es wieder aus.</span></p>}
        {frei.map((k) => (
          <div key={k.id} className={`sg-eintrag${sel === k.id ? ' sel' : ''}`} draggable tabIndex={0}
            onDragStart={(ev) => ziehStart(ev, k.id)} onDragEnd={ziehEnde}
            onClick={() => { if (doppel('b' + k.id)) { setDialog({ art: 'geraet', id: k.id }); return } setSel(k.id === sel ? undefined : k.id); setMsg('') }}
            onKeyDown={(ev) => { if (ev.key === 'Enter') setSel(k.id) }}>
            <i style={{ background: farbeVon(k) }} /><b>{k.id}</b><span className="k">{kurzVon(k)}</span>
            <span className="te">{aufZaehlerplatz(k) ? (bauform(k) === 'ehz' ? 'eHZ' : '3-Pkt') : k.typ === 'klemmleiste' ? `${klemmenMass(k).mm.toFixed(1).replace('.', ',')} mm` : `${teBreite(k)} TE`}</span>
          </div>
        ))}
        <div className={`sg-eintrag sg-text${sel === TEXT ? ' sel' : ''}`} draggable tabIndex={0} title="Freie Beschriftung (z. B. Reserve) in eine Reihe ziehen"
          onDragStart={(ev) => ziehStart(ev, TEXT)} onDragEnd={ziehEnde} onClick={() => { setSel(sel === TEXT ? undefined : TEXT); setMsg('') }}>
          <i style={{ background: '#9aa5ad' }} /><b>Text</b><span className="k">Beschriftung, z. B. Reserve</span><span className="te">1 TE</span>
        </div>
        {frei.length > 0 && <p className="leise">Ein Gerät aus dem Schrank hierher zurückziehen baut es aus. Doppelklick öffnet die Eigenschaften.</p>}
      </aside>
      <div className="sg-haupt">
        <div className="sg-reiter">
          {schraenke.map((x, i) => <button key={x.nr} className={i === idx ? 'aktiv' : ''} onClick={() => { setAktiv(i); setMsg(''); setSel(undefined) }}>+{x.nr} {x.name ?? ''}</button>)}
          <button onClick={() => schrankNeu('zaehlerschrank')}>+ Zählerschrank</button>
          <button onClick={() => schrankNeu('verteiler')}>+ Verteiler</button>
        </div>
        <div className="sg-schrank-kopf">
          <label>Nr. <input type="number" min={1} value={nr} onChange={(ev) => nrSetzen(Number(ev.target.value))} style={{ width: 60 }} /></label>
          <label>Name <input value={schrank.name ?? ''} onChange={(ev) => schrankSetzen({ name: ev.target.value || undefined })} /></label>
          <span className="leise">{schrank.art === 'verteiler' ? 'Verteiler' : 'Zählerschrank'}</span>
          {schrank.art === 'zaehlerschrank' && (['nar', 'zaehlerplatz'] as const).map((b) => (
            <label key={b} title={b === 'nar'
              ? 'Präfix in der Nummer für Geräte auf der Sammelschiene und im APZ beim Neu nummerieren (0 → FC01, FA01; leer = ohne)'
              : 'Präfix in der Nummer für Geräte im Zählerbauch und auf freien Zählerplätzen (0 → KE01); Zähler behalten PG1, PG2 …'}>
              {b === 'nar' ? 'Präfix Sammelschiene' : 'Präfix Zählerplätze'}{' '}
              <input value={praefixVon(schrank, b)} maxLength={3} inputMode="numeric" style={{ width: 40 }}
                onChange={(ev) => {
                  const v = ev.target.value.replace(/\D/g, '').slice(0, 3)
                  const pr = { ...(schrank.praefix ?? {}), [b]: v }
                  if (pr[b] === PRAEFIX_STANDARD) delete pr[b]
                  schrankSetzen({ praefix: Object.keys(pr).length ? pr : undefined })
                }} />
            </label>
          ))}
          {schrank.art === 'verteiler' && (
            <label title="Unterverteilung im Plan, zu der dieser Verteiler gehört: Ihr Teil des Plans kommt in die Dokumentationsmappe">
              Unterverteilung{' '}
              <select value={schrank.uv ?? ''} onChange={(ev) => schrankSetzen({ uv: ev.target.value || undefined })}>
                <option value="">– keine –</option>
                {schrank.uv && !projekt.komponenten.some((k) => k.id === schrank.uv && k.typ === 'unterverteilung') && <option value={schrank.uv}>{schrank.uv} (fehlt im Plan)</option>}
                {projekt.komponenten.filter((k) => k.typ === 'unterverteilung').map((k) => {
                  // eine UV gehört zu genau einem Verteiler
                  const anderer = schraenke.find((x, i) => i !== idx && x.uv === k.id)
                  return <option key={k.id} value={k.id} disabled={!!anderer}>{k.id}{k.name ? ` ${k.name}` : ''}{anderer ? ` (Schrank ${anderer.nr})` : ''}</option>
                })}
              </select>
            </label>
          )}
          {schrank.art === 'verteiler' && <label>TE je Reihe <input type="number" min={1} max={48} value={teN} onChange={(ev) => teSetzen(Number(ev.target.value))} style={{ width: 60 }} /></label>}
          <span className="spacer" />
          <button className="sg-loeschen" onClick={schrankLoeschen}>Schrank löschen</button>
        </div>
        <div className="sg-segkarten">{segKarten}<button onClick={segmentNeu}>+ Segment</button></div>
        <div className="sg-leiste">
          <button className="primaer" onClick={nummerieren} title="Kennzeichen in Einbaureihenfolge vergeben (Schrank 1 zuerst, dann Segment, Zeile, von links); Sammelschiene und Zählerplätze mit eigenem Präfix (FC01, KE01)">Neu nummerieren (Einbaureihenfolge)</button>
          <button onClick={rueckgaengig} disabled={!hist.length || hist[hist.length - 1].nach !== projekt}>Rückgängig</button>
          <button onClick={() => setS((x) => Math.min(2, Math.round((x + 0.1) * 10) / 10))}>Größer</button>
          <button onClick={() => setS((x) => Math.max(0.4, Math.round((x - 0.1) * 10) / 10))}>Kleiner</button>
        </div>
        <div className="sg-front-rahmen">{front}</div>
        <div className="sg-info">{info ?? <span className="leise">Mit der Maus über den Schrank fahren, um die Koordinate zu sehen.</span>}{msg && <span className="leise">{msg}</span>}</div>
      </div>
      {dialog && <SchrankDialog projekt={projekt} dialog={dialog} schrank={schrank} onSchliessen={() => setDialog(undefined)}
        onAendern={(p, m) => { aendern(p, m); setDialog(undefined); if (dialog.art === 'geraet' && sel === dialog.id) setSel(undefined) }} />}
    </div>
  )
}

// ---------- Eigenschaften-Dialog ----------

function SchrankDialog({ projekt, dialog, schrank, onSchliessen, onAendern }: {
  projekt: Projekt; dialog: Dialog; schrank: Schrank; onSchliessen: () => void; onAendern: (p: Projekt, msg: string) => void
}) {
  // Einzelpol (FC2.1): bearbeitet wird der Einzel-LS FC2
  const kid = dialog.art === 'geraet' ? planId(komponentenMap(projekt), dialog.id) : undefined
  const pol = dialog.art === 'geraet' && kid !== dialog.id ? dialog.id : undefined
  const k = kid ? projekt.komponenten.find((x) => x.id === kid) : undefined
  const [id, setId] = useState(k?.id ?? '')
  const [name, setName] = useState(k?.name ?? '')
  const [fest, setFest] = useState<Komponente['fest']>(k?.fest)
  const [pole, setPole] = useState(k?.pole ? `${k.pole}${k.voreilend ? 'v' : ''}` : '')
  const [params, setParams] = useState<Record<string, ParamWert>>({ ...(k?.params ?? {}) })
  const [text, setText] = useState(dialog.art === 'text' ? dialog.e.text ?? '' : '')
  const [breite, setBreite] = useState(dialog.art === 'text' ? dialog.e.breite ?? 1 : 1)
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onSchliessen() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onSchliessen])

  const setP = (key: string, v: string | number | boolean) => setParams((p) => {
    const n = { ...p }
    if (v === '' || v === undefined) delete n[key]
    else n[key] = v
    return n
  })

  const uebernehmen = () => {
    if (dialog.art === 'text') {
      const o = ortLesen(dialog.e.ort)!
      try { onAendern(beschriftungSetzen(projekt, dialog.nr, o, text, Math.max(1, Math.round(breite)), dialog.e), 'Beschriftung geändert') } catch (e) { setFehler((e as Error).message) }
      return
    }
    if (!k) return
    const neuId = id.trim()
    if (!/^[A-Za-z]+[0-9]+$/.test(neuId) && neuId !== k.id) { setFehler('Kennzeichen wie FC12 (Buchstaben + Zahl)'); return }
    if (neuId !== k.id && projekt.komponenten.some((x) => x.id === neuId)) { setFehler(`${neuId} gibt es schon`); return }
    const neu: Komponente = { ...k, id: neuId, fest, name: name.trim() || undefined, params: Object.keys(params).length ? params : undefined }
    if (!neu.fest) delete neu.fest
    delete neu.pole
    delete neu.voreilend
    if (pole) { neu.pole = Number(pole[0]) as 1 | 2 | 3 | 4; if (pole.endsWith('v')) neu.voreilend = true }
    if (!neu.name) delete neu.name
    if (!neu.params) delete neu.params
    const p = aktualisieren(projekt, k.id, neu)
    // eingebaute Geräte (bei Einzel-LS jeder Pol) müssen am Einbauort weiter passen
    const ksNeu = komponentenMap(p)
    for (const gid of [neuId, ...einzelPole(neu).map((x) => x.id)]) {
      const f = fundort(p, gid)
      if (!f || f.eintrag.id !== gid) continue
      const grund = pruefen(f.schrank, ksNeu, f.ort, { id: gid, mm: f.eintrag.mm })
      if (grund) { setFehler(`${gid} passt am Einbauort nicht: ${grund}. Erst verschieben oder ausbauen.`); return }
    }
    onAendern(p, `${neuId !== k.id ? `${k.id} heißt jetzt ${neuId}. ` : ''}Eigenschaften übernommen`)
  }

  const fund = k ? fundort(projekt, pol ?? k.id) : undefined
  const vorschau: Komponente | undefined = k ? { ...k, params, pole: pole ? (Number(pole[0]) as 1 | 2 | 3 | 4) : undefined } : undefined
  return (
    <div className="dialog-hintergrund" onMouseDown={(e) => { if (e.target === e.currentTarget) onSchliessen() }}>
      <form className="dialog sg-dialog" onSubmit={(e) => { e.preventDefault(); uebernehmen() }}>
        {dialog.art === 'text' ? <>
          <h3>Freie Beschriftung</h3>
          <div className="leise">Einbauort {ortVoll(schrank, dialog.e.ort)}</div>
          <label><span>Text</span><input autoFocus value={text} onChange={(e) => setText(e.target.value)} /></label>
          <label><span>Breite (TE)</span><input type="number" min={1} max={48} value={breite} onChange={(e) => setBreite(Number(e.target.value))} /></label>
        </> : k && vorschau && <>
          <h3>{pol ? `${pol} · Einzelpol von ${k.id}` : `${k.id} · ${typDef(k.typ).label}`}</h3>
          <div className="leise">{fund ? `Einbauort ${ortVoll(fund.schrank, fund.ort)}${brauchtAdapter(fund.schrank, fund.eintrag, komponentenMap(projekt)) ? ' · mit Sammelschienenadapter' : ''}` : 'nicht eingebaut'}</div>
          <label><span>Kennzeichen</span><input autoFocus value={id} onChange={(e) => { setId(e.target.value); if (e.target.value.trim() !== k.id && !fest) setFest(true) }} placeholder={kennbuchstaben(k.typ, k.params) + '1'} /></label>
          <div className="fest-zeile">
            <label className="check" title="Neu nummerieren lässt das Kennzeichen stehen und vergibt es an kein anderes Gerät"><input type="checkbox" checked={!!fest} onChange={(e) => setFest(e.target.checked ? true : undefined)} /> Kennzeichen festschreiben</label>
            <select value={fest === 'aussparen' ? 'aussparen' : 'fort'} disabled={!fest} onChange={(e) => setFest(e.target.value === 'aussparen' ? 'aussparen' : true)}
              title="Fortfahren: die Zählung läuft danach mit der nächsten Nummer weiter (FC101 → FC102). Nur aussparen: die übrigen zählen normal (FC1, FC2 …), nur diese Nummer wird übersprungen.">
              <option value="fort">Nummerierung fährt danach fort</option>
              <option value="aussparen">nur aussparen</option>
            </select>
          </div>
          <label><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
          {vorschau.typ === 'klemmleiste' && <div className="leise">Belegt {klemmenMass(vorschau).mm.toFixed(1).replace('.', ',')} mm inkl. Endklemmen und Abdeckplatten = {teBreite(vorschau)} TE</div>}
          {(typDef(k.typ).poleWaehlbar || typDef(k.typ).nSchaltbar) && (
            <label><span>Polzahl</span>
              {typDef(k.typ).nImmer ? <select value={pole} onChange={(e) => setPole(e.target.value)}>
                <option value="">Standard ({standardPole(typDef(k.typ))}-polig)</option>
                <option value="2">2-polig (L, N)</option>
                <option value="4">4-polig (L1, L2, L3, N)</option>
              </select> : <select value={pole} onChange={(e) => setPole(e.target.value)}>
                <option value="">Standard ({typDef(k.typ).pole}-polig)</option>
                <option value="1">1-polig</option>
                {(typDef(k.typ).nSchaltbar || pole === '2') && <option value="2">2-polig (L/N)</option>}
                {typDef(k.typ).nSchaltbar && pole === '2v' && <option value="2v">2-polig voreilend</option>}
                <option value="3">3-polig</option>
                {(typDef(k.typ).nSchaltbar || pole === '4') && <option value="4">4-polig (L1, L2, L3, N)</option>}
                {typDef(k.typ).nSchaltbar && <option value="4v">4-polig voreilend</option>}
              </select>}
            </label>
          )}
          <div className="eig-abschnitt">Einbau</div>
          {einbauParams(vorschau).map((d) => (
            <label key={d.key}>
              <span>{d.label}{d.hilfe && <span className="sg-hilfe" tabIndex={0} role="button" aria-label="Hilfe">?<span className="sg-tip" role="tooltip">{d.hilfe}</span></span>}</span>
              {d.art === 'auswahl'
                ? <select value={String(params[d.key] ?? einbauStandard(vorschau, d.key))} onChange={(e) => setP(d.key, e.target.value)}>{d.optionen!.map((o) => <option key={o}>{o}</option>)}</select>
                : <input type={d.art === 'zahl' ? 'number' : 'text'} min={1} value={String(params[d.key] ?? '')} placeholder={d.platzhalter} onChange={(e) => setP(d.key, d.art === 'zahl' && e.target.value !== '' ? Number(e.target.value) : e.target.value)} />}
            </label>
          ))}
          {typDef(k.typ).params.length > 0 && <div className="eig-abschnitt">Parameter</div>}
          {typDef(k.typ).params.map((pd) => {
            const w = params[pd.key]
            if (pd.art === 'bool') return <label key={pd.key} className="check"><input type="checkbox" checked={(w ?? pd.standard) === true} onChange={(e) => setP(pd.key, e.target.checked)} /> {pd.label}</label>
            if (pd.art === 'auswahl' && !pd.frei) return (
              <label key={pd.key}><span>{pd.label}</span>
                <select value={String(w ?? pd.standard ?? '')} onChange={(e) => setP(pd.key, e.target.value)}>
                  {(pd.optionen ?? []).map((o) => <option key={o}>{o}</option>)}
                  {w !== undefined && !(pd.optionen ?? []).includes(String(w)) && <option>{String(w)}</option>}
                </select>
              </label>
            )
            return <label key={pd.key}><span>{pd.label}{pd.einheit ? ` (${pd.einheit})` : ''}</span><input type={pd.art === 'zahl' ? 'number' : 'text'} value={String(w ?? '')} onChange={(e) => setP(pd.key, pd.art === 'zahl' && e.target.value !== '' ? Number(e.target.value) : e.target.value)} /></label>
          })}
        </>}
        <div className="fehler">{fehler}</div>
        <div className="knoepfe">
          {dialog.art === 'text' && <button type="button" onClick={() => onAendern(beschriftungEntfernen(projekt, dialog.nr, dialog.e), 'Beschriftung entfernt')}>Entfernen</button>}
          <span className="spacer" />
          <button type="button" onClick={onSchliessen}>Abbrechen</button>
          <button type="submit" className="primaer">Übernehmen</button>
        </div>
      </form>
    </div>
  )
}

