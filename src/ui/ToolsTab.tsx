import { useEffect, useMemo, useRef, useState } from 'react'
import { bitmapZuCanvas, svgZuBitmap } from '../druck/bild'
import { drucken, statusAbfragen, useDrucker } from '../druck/drucker'
import { MEDIEN, type Bitmap } from '../druck/ptouch'
import { LAENGEN, SAETZE, SCHRIFTEN, STANDARD_TOOLS, VORLAGEN, druckHoeheMm, etiketten, toolMedium, toolOptionenPruefen, toolSvg, type ToolOptionen } from '../druck/werkzeuge'
import { DruckerLeiste } from './DruckerLeiste'

const SPEICHER = 'molecad.tools'

function laden(): ToolOptionen {
  try { return toolOptionenPruefen(JSON.parse(localStorage.getItem(SPEICHER) ?? '{}')) } catch { return STANDARD_TOOLS }
}

const mm = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 })

/** Reiter „Tools“: freie Etiketten am Stück drucken, z. B. Schrumpfschläuche für den §14a-Kabelsatz */
export function ToolsTab() {
  const [o, setO] = useState(laden)
  /** Bitmap zusammen mit dem SVG, aus dem sie stammt – gedruckt wird nur die zur aktuellen Einstellung */
  const [roh, setBild] = useState<{ svg: string; b?: Bitmap; fehler?: string }>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const d = useDrucker()
  const setze = (n: ToolOptionen | ((alt: ToolOptionen) => ToolOptionen)) => {
    setO((alt) => {
      const neu = typeof n === 'function' ? n(alt) : n
      try { localStorage.setItem(SPEICHER, JSON.stringify(neu)) } catch { /* egal */ }
      return neu
    })
  }
  const m = toolMedium(o)
  const liste = useMemo(() => etiketten(o), [o])
  const svg = useMemo(() => toolSvg(o), [o])

  // Vorschau = genau das, was gedruckt wird (180 dpi, 1 Bit)
  useEffect(() => {
    let weg = false
    if (!liste.length) return
    svgZuBitmap(svg, m.punkte).then((b) => { if (!weg) setBild({ svg: svg.svg, b }) }).catch((e: Error) => { if (!weg) setBild({ svg: svg.svg, fehler: e.message }) })
    return () => { weg = true }
  }, [svg, m.punkte, liste.length])
  const aktuell = roh?.svg === svg.svg ? roh : undefined
  const bild = liste.length ? aktuell?.b : undefined
  useEffect(() => { if (bild && canvas.current) bitmapZuCanvas(bild, m.punkte, 3, canvas.current) }, [bild, m.punkte])

  const vomDrucker = async () => {
    const s = await statusAbfragen()
    const name = s?.medium?.name
    if (name) setze((alt) => ({ ...alt, medium: name }))
  }

  const los = async () => {
    if (!bild) return
    await drucken([{ name: `${liste.length} Etiketten`, seiten: [bild], optionen: { medium: m, rand: 1, halbschnitt: false, vollschnittAlle: 1 } }])
  }

  const gesamt = liste.reduce((a, e) => Math.max(a, e.x + e.w), 0)

  return (
    <div className="tools">
      <DruckerLeiste />
      <h3>Etiketten am Stück <small>z. B. Schrumpfschläuche, mit der Schere an den Schneidmarken trennen</small></h3>
      <div className="tools-form">
        <label className="tools-texte">Texte, je Zeile ein Etikett
          <textarea rows={8} value={o.texte.join('\n')} onChange={(e) => setze({ ...o, texte: e.target.value.split('\n') })} spellCheck={false} />
          <small><code>U_NSM</code> setzt NSM tiefgestellt</small>
        </label>
        <div className="tools-einst">
          <label>Vorlage <select value="" onChange={(e) => { const v = VORLAGEN[Number(e.target.value)]; if (v) setze({ ...o, texte: v.texte }) }}>
            <option value="">– übernehmen –</option>
            {VORLAGEN.map((v, i) => <option key={v.name} value={i}>{v.name}</option>)}
          </select></label>
          <label>Band <select value={MEDIEN.indexOf(m)} onChange={(e) => setze({ ...o, medium: MEDIEN[e.target.selectedIndex].name })}>
            {MEDIEN.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}
          </select></label>
          <button onClick={() => void vomDrucker()} disabled={!d.transport || d.beschaeftigt} title={d.transport ? 'Eingelegtes Band übernehmen' : 'Erst Drucker verbinden'}>vom Drucker</button>
          <label>Schrift <select value={SCHRIFTEN.indexOf(o.schrift)} onChange={(e) => setze({ ...o, schrift: SCHRIFTEN[e.target.selectedIndex] })}>
            {SCHRIFTEN.map((s, i) => <option key={s} value={i}>{mm(s)} mm</option>)}
          </select></label>
          <label>Länge <select value={LAENGEN.indexOf(o.laenge)} onChange={(e) => setze({ ...o, laenge: LAENGEN[e.target.selectedIndex] })}>
            {LAENGEN.map((l, i) => <option key={l} value={i}>{l ? `${l} mm` : 'nach Text'}</option>)}
          </select></label>
          <label>Sätze <select value={SAETZE.indexOf(o.saetze)} onChange={(e) => setze({ ...o, saetze: SAETZE[e.target.selectedIndex] })}>
            {SAETZE.map((s, i) => <option key={s} value={i}>{s}×</option>)}
          </select></label>
          <label><input type="checkbox" checked={o.schneidmarken} onChange={(e) => setze({ ...o, schneidmarken: e.target.checked })} /> Schneidmarken</label>
        </div>
      </div>
      <div className="tools-vorschau">
        <div className="bs-mass">
          {liste.length} Etiketten, Bandlänge {mm(gesamt)} mm · bedruckbar {mm(druckHoeheMm(m))} mm von {m.name}
          {o.schrift > druckHoeheMm(m) * 0.95 && ' · Schrift auf die Bandhöhe verkleinert'}
        </div>
        {aktuell?.fehler && <div className="druck-meldung fehler">Vorschau fehlgeschlagen: {aktuell.fehler}</div>}
        <div className="tools-band"><canvas ref={canvas} /></div>
        <button className="tools-druck" onClick={() => void los()} disabled={!d.transport || d.beschaeftigt || !bild}>Drucken</button>
      </div>
    </div>
  )
}
