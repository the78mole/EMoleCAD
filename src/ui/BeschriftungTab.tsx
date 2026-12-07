import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { komponentenMap } from '../model/schrank'
import type { Projekt, Schrank } from '../model/types'
import {
  BANDBREITEN, BANDFARBEN, RAENDER, STANDARD_BESCHRIFTUNG, abdeckungSvg, abschnitte, beschriftungsReihen, druckbaender, druckbandSvg, reiheSvg,
  type Bandbreite, type Bandfarbe, type BeschriftungsOptionen, type LeereTe, type SvgBild,
} from '../schematic/beschriftung'
import { schrankTitel } from '../schematic/schrankBlatt'
import { svgElement } from '../schematic/svg'
import { dateiname, herunterladen } from './export'
import { zip } from './zip'

const SPEICHER = 'molecad.beschriftung'

function ladeOptionen(): BeschriftungsOptionen {
  try {
    return { ...STANDARD_BESCHRIFTUNG, ...JSON.parse(localStorage.getItem(SPEICHER) ?? '{}') }
  } catch {
    return STANDARD_BESCHRIFTUNG
  }
}

const mm = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 })

/** SVG ohne innerHTML einsetzen; Breite als CSS-Länge (z. B. „218mm“ für 1:1) */
function Bild({ bild, breite, titel }: { bild: SvgBild; breite: string; titel?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = svgElement(bild.svg)
    el.setAttribute('width', '100%')
    el.removeAttribute('height')
    ref.current?.replaceChildren(el)
  }, [bild.svg])
  return <div className="bs-bild" ref={ref} style={{ width: breite }} title={titel} />
}

/** SVG als PNG mit der gegebenen Auflösung */
async function png(bild: SvgBild, dpi: number): Promise<Uint8Array> {
  const px = (v: number) => Math.max(1, Math.round((v / 25.4) * dpi))
  const svg = bild.svg.replace(/width="[^"]*mm" height="[^"]*mm"/, `width="${px(bild.breite)}" height="${px(bild.hoehe)}"`)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = px(bild.breite)
    c.height = px(bild.hoehe)
    const g = c.getContext('2d')
    if (!g) throw new Error('Canvas nicht verfügbar')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'))
    if (!blob) throw new Error('PNG konnte nicht erzeugt werden')
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
  }
}

interface Props { projekt: Projekt }

/** Reiter „Beschriftungen“: Streifen für die Abdeckungen je Schrank, gedacht für den Brother P-Touch */
export function BeschriftungTab({ projekt }: Props) {
  const [o, setO] = useState(ladeOptionen)
  const [status, setStatus] = useState<string>()
  const setze = <K extends keyof BeschriftungsOptionen>(k: K, v: BeschriftungsOptionen[K]) => {
    const n = { ...o, [k]: v }
    setO(n)
    try { localStorage.setItem(SPEICHER, JSON.stringify(n)) } catch { /* egal */ }
  }
  const ks = useMemo(() => komponentenMap(projekt), [projekt])
  const schraenke = useMemo(() => [...(projekt.schraenke ?? [])].sort((a, b) => a.nr - b.nr), [projekt.schraenke])
  const daten = useMemo(() => schraenke.map((s) => ({ s, reihen: beschriftungsReihen(s, ks, o.zaehlerfeld), baender: druckbaender(s, ks, o) })), [schraenke, ks, o])
  const anzahl = daten.reduce((a, d) => a + d.baender.length, 0)

  const pngZip = async () => {
    setStatus('Erzeuge Bilder …')
    try {
      const dateien = []
      for (const { s, baender } of daten) {
        let i = 0
        for (const b of baender) {
          if (o.halbschnitt) {
            // je Abschnitt ein Bild, in Reihenfolge; Halbschnitte setzt der Drucker beim Kettendruck
            for (const t of b.teile) dateien.push({ name: `+${s.nr}/${String(++i).padStart(2, '0')}_${t.wo.replace(/:/g, '-')}.png`, daten: await png(druckbandSvg({ ...b, teile: [t] }, o, true), 360) })
          } else {
            dateien.push({ name: `+${s.nr}/${String(++i).padStart(2, '0')}_${b.name.replace(/[: ()]+/g, '-').replace(/-+$/, '')}.png`, daten: await png(druckbandSvg(b, o, true), 360) })
          }
        }
      }
      herunterladen(zip(dateien) as Uint8Array<ArrayBuffer>, dateiname(`${projekt.projekt.titel || 'beschriftung'}_Beschriftung`, 'zip'), 'application/zip')
      setStatus(`${dateien.length} Bilder (360 dpi) als ZIP gespeichert`)
    } catch (e) {
      setStatus(`Fehler: ${(e as Error).message}`)
    }
  }

  if (!schraenke.length) {
    return (
      <div className="beschriftung leer">
        <p>Noch keine Schränke angelegt.</p>
        <p>Lege im Reiter <b>Schränke</b> einen Zählerschrank oder Verteiler an und baue die Geräte ein. Hier erscheinen dann die Beschriftungsstreifen je Schrank.</p>
      </div>
    )
  }

  return (
    <div className="beschriftung">
      <div className="bs-leiste">
        <label>Ansicht <select value={o.ansicht} onChange={(e) => setze('ansicht', e.target.value as BeschriftungsOptionen['ansicht'])}>
          <option value="streifen">Streifen</option>
          <option value="schrank">Schrank mit Abdeckungen</option>
        </select></label>
        <label>Band <select value={o.band} onChange={(e) => setze('band', Number(e.target.value) as Bandbreite)}>
          {BANDBREITEN.map((b) => <option key={b} value={b}>TZe {b} mm</option>)}
        </select></label>
        <label>Farbe <select value={o.farbe} onChange={(e) => setze('farbe', e.target.value as Bandfarbe)}>
          {Object.entries(BANDFARBEN).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
        </select></label>
        <label>Rand <select value={o.rand} onChange={(e) => setze('rand', Number(e.target.value))}>
          {RAENDER.map((r) => <option key={r} value={r}>{r === 0 ? '0 mm (kein Rand)' : `${r} mm`}</option>)}
        </select></label>
        <label>Leere TE <select value={o.leer} onChange={(e) => setze('leer', e.target.value as LeereTe)}>
          <option value="mitdrucken">mitdrucken</option>
          <option value="enden">leere Enden weglassen</option>
          <option value="stuecke">nicht drucken (Stücke)</option>
        </select></label>
        <label><input type="checkbox" checked={o.halbschnitt} onChange={(e) => setze('halbschnitt', e.target.checked)} /> je Schrank ein Band mit Halbschnitten</label>
        <label><input type="checkbox" checked={o.trennstriche} onChange={(e) => setze('trennstriche', e.target.checked)} /> Trennstriche</label>
        <label><input type="checkbox" checked={o.zaehlerfeld} onChange={(e) => setze('zaehlerfeld', e.target.checked)} /> auch Zählerfeld (AAR, NAR …)</label>
        <span className="spacer" />
        <button onClick={() => void pngZip()} disabled={!anzahl} title="Je Band bzw. Abschnitt ein Bild des bedruckbaren Bereichs (360 dpi) zum Einfügen in den P-touch Editor">Alle als PNG (ZIP)</button>
        <DruckKnopf was="alle Bänder" />
        {status && <span className="bs-status">{status}</span>}
      </div>
      <p className="bs-hinweis">
        Je belegter Reihe ein Streifen mit den Geräte-IDs, maßstäblich 1:1; die Länge entspricht der Reihe (TE × 17,5 mm) plus Rand des Druckers.
        {o.leer === 'enden' && ' Der Streifen beginnt am ersten und endet am letzten Gerät.'}
        {o.leer === 'stuecke' && ' Jede Gruppe direkt nebeneinander sitzender Geräte wird ein eigenes Stück; die gestrichelte Linie zeigt die Reihe.'}
      </p>
      {daten.map(({ s, reihen, baender }) => (
        <section key={s.nr} className="bs-schrank">
          <h3>{schrankTitel(s)} <small>{s.art === 'zaehlerschrank' ? 'Zählerschrank' : 'Verteiler'} · {reihen.length} Streifen</small><span className="spacer" /><DruckKnopf was={`alle Bänder von ${schrankTitel(s)}`} /></h3>
          {o.halbschnitt && baender[0] && <Kette s={s} b={baender[0]} o={o} />}
          {o.ansicht === 'schrank'
            ? <Front s={s} ks={ks} o={o} />
            : reihen.length ? reihen.map((r) => {
              const ab = abschnitte(r, o.leer)
              const laenge = o.leer === 'mitdrucken'
                ? `Länge ${mm(r.breite + 2 * o.rand)} mm${o.rand ? ` (${mm(r.breite)} mm + 2 × ${o.rand} mm Rand)` : ''}`
                : `${ab.length === 1 ? 'Länge' : `${ab.length} Stücke:`} ${ab.map((a) => mm(a.w + 2 * o.rand)).join(' / ')} mm${o.rand ? ` (inkl. je 2 × ${o.rand} mm Rand)` : ''}`
              return (
                <div key={r.wo} className="bs-reihe">
                  <div className="bs-info"><b>Reihe {r.wo}</b><span>{r.name} · {Math.round(r.breite / 17.5)} TE</span></div>
                  <div className="bs-bahn">
                    {o.leer === 'mitdrucken'
                      ? <Bild bild={druckbandSvg({ name: r.wo, teile: [{ wo: r.wo, abschnitt: ab[0] }], laenge: 0 }, o)} breite={`${r.breite + 2 * o.rand}mm`} />
                      : <Bild bild={reiheSvg(r, o)} breite={`${r.breite}mm`} />}
                    <div className="bs-mass">{laenge}</div>
                  </div>
                  <DruckKnopf was={`Reihe ${r.wo}`} />
                </div>
              )
            }) : <p className="bs-hinweis">Keine belegten Reihen{o.zaehlerfeld ? '' : ' im Verteilerfeld'}.</p>}
        </section>
      ))}
    </div>
  )
}

/** Platzhalter für den späteren Direktdruck (P-Touch über Bluetooth); noch ohne Funktion */
function DruckKnopf({ was }: { was: string }) {
  return <button className="bs-druck" disabled title={`${was} drucken – Direktdruck auf den P-Touch kommt später`}>Print</button>
}

/** Alle Abschnitte eines Schranks als ein Band mit Halbschnitten */
function Kette({ s, b, o }: { s: Schrank; b: ReturnType<typeof druckbaender>[number]; o: BeschriftungsOptionen }) {
  const bild = druckbandSvg(b, o)
  return (
    <div className="bs-kette">
      <b>Druckband +{s.nr}</b>
      <span className="bs-mass"> · {b.teile.length} {b.teile.length === 1 ? 'Abschnitt' : 'Abschnitte'}, Gesamtlänge {mm(b.laenge)} mm{o.rand ? ` inkl. 2 × ${o.rand} mm Rand` : ''}; rot gestrichelt = Halbschnitt</span>
      <div className="bs-bahn">
        <Bild bild={bild} breite={`${bild.breite}mm`} />
        <div className="bs-teile" style={{ paddingLeft: `${o.rand}mm` }}>
          {b.teile.map((t, i) => <span key={i} style={{ width: `${t.abschnitt.w}mm` }}>{t.wo}</span>)}
        </div>
      </div>
    </div>
  )
}

/** Schrank mit Abdeckungen, verkleinert (1:2) */
function Front({ s, ks, o }: { s: Schrank; ks: ReturnType<typeof komponentenMap>; o: BeschriftungsOptionen }) {
  const bild = useMemo(() => abdeckungSvg(s, ks, o), [s, ks, o])
  return <div className="bs-front"><Bild bild={bild} breite={`${(bild.breite * 0.5).toFixed(1)}mm`} /></div>
}
