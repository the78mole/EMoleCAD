import { useEffect, useMemo, useRef, useState } from 'react'
import { bitmapZuCanvas, svgZuBitmap } from '../druck/bild'
import { drucken, statusAbfragen, useDrucker, vorschub } from '../druck/drucker'
import { MEDIEN, mmZuPunkte, type Bitmap, type Medium } from '../druck/ptouch'
import { LAENGEN, SAETZE, SCHRIFTEN, STANDARD_TOOLS, VORLAGEN, druckHoeheMm, etiketten, toolMedium, toolOptionenPruefen, toolSvg, toolSvgEinzeln, type ToolOptionen } from '../druck/werkzeuge'
import { firmenfeldLeer, useFirmenfeld } from '../einstellungen/firmenfeld'
import { DruckerLeiste } from './DruckerLeiste'

const SPEICHER = 'molecad.tools'
const MASSSTAB_SPEICHER = 'molecad.tools.massstab'
const MASSSTAEBE = [1, 2, 4, 8]

function laden(): ToolOptionen {
  try { return toolOptionenPruefen(JSON.parse(localStorage.getItem(SPEICHER) ?? '{}')) } catch { return STANDARD_TOOLS }
}

/** Vorschub vor und nach jedem Etikett (mm), so wie er an den Drucker geht */
const VORSCHUB = 1
/** Vollschnitt-Zähler des Druckers (ESC i A) geht nur bis 255: mehr Seiten mit Halbschnitt würden zwischendurch voll geschnitten */
const MAX_HALB = 255

/**
 * Vorschau wie das fertige Band: volle Bandbreite mit dem unbedruckbaren Rand oben und unten,
 * Vorschub an beiden Enden jeder Seite, Halbschnitte rot gestrichelt, Vollschnitt an den Enden grau.
 */
function bandZeichnen(seiten: Bitmap[], m: Medium, zoom: number, c: HTMLCanvasElement, halb: boolean, massstab: number) {
  const band = Math.max(m.punkte, mmZuPunkte(m.breite))
  const oben = Math.floor((band - m.punkte) / 2)
  const vor = mmZuPunkte(VORSCHUB)
  const laenge = seiten.reduce((a, b) => a + b.laenge + 2 * vor, 0)
  // Browser begrenzen die Canvas-Größe; die Anzeigegröße kommt ohnehin über CSS
  zoom = Math.max(1, Math.min(zoom, Math.floor(16000 / Math.max(1, laenge))))
  c.width = Math.max(1, laenge) * zoom
  c.height = band * zoom
  // Anzeigegröße in echten Millimetern (CSS-mm), mal Maßstab
  c.style.width = `${((Math.max(1, laenge) / 180) * 25.4 * massstab).toFixed(2)}mm`
  c.style.height = `${((band / 180) * 25.4 * massstab).toFixed(2)}mm`
  const g = c.getContext('2d')
  if (!g) return
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  const strich = (x: number, farbe: string, gestrichelt: boolean) => {
    g.strokeStyle = farbe
    g.setLineDash(gestrichelt ? [zoom * 3, zoom * 2] : [])
    g.lineWidth = Math.max(1, zoom / 2)
    g.beginPath()
    g.moveTo(x * zoom, 0)
    g.lineTo(x * zoom, c.height)
    g.stroke()
  }
  let x = 0
  seiten.forEach((b, i) => {
    x += vor
    const t = document.createElement('canvas')
    bitmapZuCanvas(b, m.punkte, zoom, t)
    g.drawImage(t, x * zoom, oben * zoom)
    x += b.laenge + vor
    if (halb && i < seiten.length - 1) strich(x, '#d33', true)
  })
  strich(0.5, '#999', false)
  strich(x - 0.5, '#999', false)
}

const mm = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 })

/** Reiter „Tools“: freie Etiketten am Stück drucken, z. B. Schrumpfschläuche für den §14a-Kabelsatz */
export function ToolsTab() {
  const [o, setO] = useState(laden)
  /** Bitmap zusammen mit dem SVG, aus dem sie stammt – gedruckt wird nur die zur aktuellen Einstellung */
  const [roh, setBild] = useState<{ svg: string; b?: Bitmap[]; fehler?: string }>()
  const firma = useFirmenfeld()
  const [massstab, setMassstab] = useState(() => {
    try { const v = Number(localStorage.getItem(MASSSTAB_SPEICHER)); return MASSSTAEBE.includes(v) ? v : 2 } catch { return 2 }
  })
  const feldLeer = firmenfeldLeer(firma)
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
  const liste = useMemo(() => etiketten(o, firma), [o, firma])
  /** bei Halbschnitt eine Seite je Etikett, sonst ein Band am Stück */
  /** Halbschnitt geht nur bei laminiertem TZe-Band, nicht bei Schrumpfschlauch */
  const halbMoeglich = m.art === 'tze'
  const halb = o.halbschnitt && halbMoeglich
  const zuViele = halb && liste.length > MAX_HALB
  // zu große Halbschnitt-Stapel gar nicht erst erzeugen
  const svgs = useMemo(() => (zuViele ? [] : halb ? toolSvgEinzeln(o, firma) : [toolSvg(o, firma)]), [o, firma, halb, zuViele])
  const schluessel = svgs.map((x) => x.svg).join('|')

  // Vorschau = genau das, was gedruckt wird (180 dpi, 1 Bit)
  useEffect(() => {
    let weg = false
    if (!svgs.length) return
    Promise.all(svgs.map((x) => svgZuBitmap(x, m.punkte)))
      .then((b) => { if (!weg) setBild({ svg: schluessel, b }) })
      .catch((e: Error) => { if (!weg) setBild({ svg: schluessel, fehler: e.message }) })
    return () => { weg = true }
  }, [svgs, schluessel, m.punkte])
  const aktuell = roh?.svg === schluessel ? roh : undefined
  const bild = svgs.length && liste.length ? aktuell?.b : undefined
  useEffect(() => { if (bild && canvas.current) bandZeichnen(bild, m, Math.max(1, Math.ceil(massstab * (96 / 180) * (window.devicePixelRatio || 1))), canvas.current, halb, massstab) }, [bild, m, halb, massstab])

  const vomDrucker = async () => {
    const s = await statusAbfragen()
    const name = s?.medium?.name
    if (name) setze((alt) => ({ ...alt, medium: name }))
  }

  const los = async (abschneiden = false) => {
    if (!bild) return
    if (zuViele) return
    const mitHalb = halb && bild.length > 1
    await drucken([{ name: `${liste.length} Etiketten`, seiten: bild, optionen: { medium: m, rand: VORSCHUB, halbschnitt: mitHalb, vollschnittAlle: mitHalb ? bild.length : 1 } }], { abschneiden })
  }

  const gesamt = liste.reduce((a, e) => Math.max(a, e.x + e.w), 0) + VORSCHUB * 2 * (halb ? liste.length : 1)

  return (
    <div className="tools">
      <DruckerLeiste />
      <h3>Etiketten am Stück <small>z. B. Schrumpfschläuche oder Werkzeugetiketten; an den Schneidmarken mit der Schere trennen oder vom Drucker halb schneiden lassen</small></h3>
      <div className="tools-form">
        <label className="tools-texte">Texte, je Zeile ein Etikett
          <textarea rows={8} value={o.texte.join('\n')} onChange={(e) => setze({ ...o, texte: e.target.value.split('\n') })} spellCheck={false} />
          <small><code>U_NSM</code> setzt NSM tiefgestellt</small>
        </label>
        <div className="tools-einst">
          <label>Vorlage <select value="" onChange={(e) => { const v = VORLAGEN[Number(e.target.value)]; if (v) setze({ ...o, ...v.optionen, texte: v.texte }) }}>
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
          <label title={halb ? 'Bei Halbschnitt schneidet der Drucker zwischen den Etiketten' : undefined}><input type="checkbox" checked={o.schneidmarken && !halb} disabled={halb} onChange={(e) => setze({ ...o, schneidmarken: e.target.checked })} /> Schneidmarken</label>
          <label title={halbMoeglich ? 'Jedes Etikett wird eine eigene Seite, dazwischen schneidet der Drucker nur die Folie an' : 'Halbschnitt geht nur bei TZe-Band, nicht bei Schrumpfschlauch'}><input type="checkbox" checked={halb} disabled={!halbMoeglich} onChange={(e) => setze({ ...o, halbschnitt: e.target.checked })} /> Halbschnitt zwischen Etiketten</label>
          <label title={feldLeer ? 'Logo, Firma und Gesellschaftsform unter ⚙ Einstellungen eintragen' : 'Logo, Firma und Gesellschaftsform aus ⚙ Einstellungen'}><input type="checkbox" checked={o.firmenfeld} onChange={(e) => setze({ ...o, firmenfeld: e.target.checked })} /> Firmenfeld</label>
        </div>
      </div>
      <div className="tools-vorschau">
        <div className="bs-mass">
          <label className="tools-massstab">Vorschau <select value={massstab} onChange={(e) => { const v = Number(e.target.value); setMassstab(v); try { localStorage.setItem(MASSSTAB_SPEICHER, String(v)) } catch { /* egal */ } }}>
            {MASSSTAEBE.map((v) => <option key={v} value={v}>{v === 1 ? 'Originalgröße' : `${v}×`}</option>)}
          </select></label>{' '}
          {liste.length} Etiketten, Bandlänge {mm(gesamt)} mm · bedruckbar {mm(druckHoeheMm(m))} mm von {m.name}
          {o.schrift > druckHoeheMm(m) * 0.95 && ' · Schrift auf die Bandhöhe verkleinert'}
          {zuViele && ` · Mit Halbschnitt höchstens ${MAX_HALB} Etiketten je Druck, bitte weniger Sätze oder Texte`}
          {o.firmenfeld && feldLeer && ' · Firmenfeld ist leer: Logo, Firma und Gesellschaftsform unter ⚙ Einstellungen eintragen'}
        </div>
        {aktuell?.fehler && <div className="druck-meldung fehler">Vorschau fehlgeschlagen: {aktuell.fehler}</div>}
        <div className="tools-band"><canvas ref={canvas} /></div>
        <div className="tools-knoepfe">
          <button className="tools-druck" onClick={() => void los()} disabled={!d.transport || d.beschaeftigt || !bild || zuViele} title={d.kettendruck ? 'Kettendruck: das letzte Etikett bleibt im Drucker, bis zum nächsten Druck oder „Vorschub & Schnitt“' : undefined}>Drucken</button>
          {d.kettendruck && <button className="tools-druck" onClick={() => void los(true)} disabled={!d.transport || d.beschaeftigt || !bild || zuViele} title="Diesmal ohne Kettendruck: der Drucker schneidet direkt hinter dem letzten Etikett ab">Drucken &amp; abschneiden</button>}
          <button onClick={() => void vorschub()} disabled={!d.transport || d.beschaeftigt} title="Letztes Etikett aus dem Kettendruck ausgeben und abschneiden (kleines Reststück)">Vorschub &amp; Schnitt</button>
        </div>
      </div>
    </div>
  )
}
