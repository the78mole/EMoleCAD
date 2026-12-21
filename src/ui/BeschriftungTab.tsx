import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { TE, komponentenMap } from '../model/schrank'
import type { Analyse } from '../model/analyse'
import type { Projekt, Schrank } from '../model/types'
import {
  ANSICHTEN, BANDBREITEN, BANDFARBEN, FARBEN, LEERE_TE, RAENDER, STANDARD_BESCHRIFTUNG, optionenPruefen, abdeckungSvg, abschnitte, beschriftungsReihen, druckbaender, druckbandSvg, reiheSvg,
  type BeschriftungsOptionen, type Namen, type SvgBild,
} from '../schematic/beschriftung'
import { stromkreisName } from '../schematic/mappe'
import { schrankTitel } from '../schematic/schrankBlatt'
import { svgElement } from '../schematic/svg'
import { dateiname, herunterladen } from './export'
import { mitAufloesung } from './png'
import { zip } from './zip'
import { svgZuBitmap } from '../druck/bild'
import { drucken, statusAbfragen, useDrucker, vorschub, type Druckjob } from '../druck/drucker'
import { mediumSuchen } from '../druck/ptouch'
import { DruckerLeiste } from './DruckerLeiste'
import type { Druckband } from '../schematic/beschriftung'

const SPEICHER = 'molecad.beschriftung'

function ladeOptionen(): BeschriftungsOptionen {
  try {
    return optionenPruefen(JSON.parse(localStorage.getItem(SPEICHER) ?? '{}'))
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
    return mitAufloesung(new Uint8Array(await blob.arrayBuffer()), dpi)
  } finally {
    URL.revokeObjectURL(url)
  }
}

interface Props { projekt: Projekt; analyse: Analyse }

/** Druckbänder in Druckaufträge wandeln: je Abschnitt eine Seite, mit Halbschnitt dazwischen */
async function druckjobs(baender: Druckband[], o: BeschriftungsOptionen): Promise<Druckjob[]> {
  const medium = mediumSuchen('tze', o.band)!
  const jobs: Druckjob[] = []
  for (const b of baender) {
    const seiten = []
    for (const t of b.teile) seiten.push(await svgZuBitmap(druckbandSvg({ ...b, teile: [t] }, o, true), medium.punkte))
    const halb = seiten.length > 1
    jobs.push({ name: b.name, seiten, optionen: { medium, rand: o.rand, halbschnitt: halb, vollschnittAlle: halb ? Math.min(255, seiten.length) : 1 } })
  }
  return jobs
}

type Drucke = (baender: Druckband[]) => void

/** Reiter „Beschriftungen“: Streifen für die Abdeckungen je Schrank, gedacht für den Brother P-Touch */
export function BeschriftungTab({ projekt, analyse }: Props) {
  const [o, setO] = useState(ladeOptionen)
  const [status, setStatus] = useState<string>()
  const [laeuft, setLaeuft] = useState(false)
  const setze = <K extends keyof BeschriftungsOptionen>(k: K, v: BeschriftungsOptionen[K]) => {
    setO((alt) => {
      const n = { ...alt, [k]: v }
      try { localStorage.setItem(SPEICHER, JSON.stringify(n)) } catch { /* egal */ }
      return n
    })
  }
  const ks = useMemo(() => komponentenMap(projekt), [projekt])
  const schraenke = useMemo(() => [...(projekt.schraenke ?? [])].sort((a, b) => a.nr - b.nr), [projekt.schraenke])
  // Stromkreis als zweite Zeile: dieselbe Bezeichnung wie in der Geräteliste der Mappe
  const namen = useMemo<Namen | undefined>(() => (o.stromkreis ? (id) => stromkreisName(analyse, ks, id) : undefined), [o.stromkreis, analyse, ks])
  const daten = useMemo(() => schraenke.map((s) => ({ s, reihen: beschriftungsReihen(s, ks, o.zaehlerfeld, namen), baender: druckbaender(s, ks, o, namen) })), [schraenke, ks, o, namen])
  const anzahl = daten.reduce((a, d) => a + d.baender.length, 0)
  const drucker = useDrucker()
  const kannDrucken = !!drucker.transport && !drucker.beschaeftigt
  /** Bandbreite vom eingelegten Band übernehmen */
  const vomDrucker = async () => {
    const s = await statusAbfragen()
    const m = s?.medium
    if (!m) return
    const b = BANDBREITEN.find((x) => x === m.breite)
    if (m.art === 'tze' && b) { setze('band', b); setStatus(undefined) }
    else setStatus(`${m.name} passt nicht zu den Beschriftungsstreifen (TZe ${BANDBREITEN.join(' / ')} mm)`)
  }
  const drucke: Drucke = (baender) => { void drucken(() => druckjobs(baender, o)) }
  const reiheBand = (r: (typeof daten)[number]['reihen'][number]): Druckband[] => {
    const teile = abschnitte(r, o.leer).map((abschnitt) => ({ wo: r.wo, abschnitt }))
    if (o.halbschnitt) return [{ name: r.wo, teile, laenge: 0 }]
    return teile.map((t, i) => ({ name: teile.length > 1 ? `${r.wo} (${i + 1})` : r.wo, teile: [t], laenge: 0 }))
  }

  const pngZip = async () => {
    if (laeuft) return
    setLaeuft(true)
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
    } finally {
      setLaeuft(false)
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
      <DruckerLeiste />
      <div className="bs-leiste">
        {/* Werte über den Index aus festen Listen, nie den Text aus dem DOM übernehmen */}
        <label>Ansicht <select value={ANSICHTEN.findIndex((x) => x.wert === o.ansicht)} onChange={(e) => setze('ansicht', ANSICHTEN[e.target.selectedIndex].wert)}>
          {ANSICHTEN.map((x, i) => <option key={x.wert} value={i}>{x.name}</option>)}
        </select></label>
        <label>Band <select value={BANDBREITEN.indexOf(o.band)} onChange={(e) => setze('band', BANDBREITEN[e.target.selectedIndex])}>
          {BANDBREITEN.map((b, i) => <option key={b} value={i}>TZe {b} mm</option>)}
        </select></label>
        <button onClick={() => void vomDrucker()} disabled={!kannDrucken} title={drucker.transport ? 'Bandbreite vom eingelegten Band übernehmen' : 'Erst oben den P-touch verbinden'}>vom Drucker</button>
        <label>Farbe <select value={FARBEN.indexOf(o.farbe)} onChange={(e) => setze('farbe', FARBEN[e.target.selectedIndex])}>
          {FARBEN.map((k, i) => <option key={k} value={i}>{BANDFARBEN[k].name}</option>)}
        </select></label>
        <label>Rand <select value={RAENDER.indexOf(o.rand)} onChange={(e) => setze('rand', RAENDER[e.target.selectedIndex])}>
          {RAENDER.map((r, i) => <option key={r} value={i}>{r === 0 ? '0 mm (kein Rand)' : `${r} mm`}</option>)}
        </select></label>
        <label>Leere TE <select value={LEERE_TE.findIndex((x) => x.wert === o.leer)} onChange={(e) => setze('leer', LEERE_TE[e.target.selectedIndex].wert)}>
          {LEERE_TE.map((x, i) => <option key={x.wert} value={i}>{x.name}</option>)}
        </select></label>
        <label><input type="checkbox" checked={o.halbschnitt} onChange={(e) => setze('halbschnitt', e.target.checked)} /> je Schrank ein Band mit Halbschnitten</label>
        <label><input type="checkbox" checked={o.trennstriche} onChange={(e) => setze('trennstriche', e.target.checked)} /> Trennstriche</label>
        <label title="Stromkreis bzw. Bezeichnung wie in der Geräteliste der Mappe als zweite, kleinere Zeile unter der Geräte-ID"><input type="checkbox" checked={o.stromkreis} onChange={(e) => setze('stromkreis', e.target.checked)} /> Stromkreis unter der ID</label>
        <label><input type="checkbox" checked={o.zaehlerfeld} onChange={(e) => setze('zaehlerfeld', e.target.checked)} /> auch Zählerfeld (AAR, NAR …)</label>
        <span className="spacer" />
        <button onClick={() => void pngZip()} disabled={!anzahl || laeuft} title="Je Band bzw. Abschnitt ein Bild des bedruckbaren Bereichs (360 dpi) zum Einfügen in den P-touch Editor">Alle als PNG (ZIP)</button>
        <DruckKnopf was="alle Bänder" an={kannDrucken} onDruck={() => drucke(daten.flatMap((d) => d.baender))} />
        {drucker.kettendruck && <button disabled={!kannDrucken} onClick={() => void drucken(() => druckjobs(daten.flatMap((d) => d.baender), o), { abschneiden: true })} title="Alle Bänder, diesmal ohne Kettendruck am Ende: der Drucker schneidet direkt hinter dem letzten Band ab">Print &amp; abschneiden</button>}
        <button disabled={!kannDrucken} onClick={() => void vorschub()} title="Letztes Band aus dem Kettendruck ausgeben und abschneiden (kleines Reststück)">Vorschub &amp; Schnitt</button>
        {status && <span className="bs-status">{status}</span>}
      </div>
      <p className="bs-hinweis">
        Je belegter Reihe ein Streifen mit den Geräte-IDs{o.stromkreis ? ' und darunter dem Stromkreis' : ''}, maßstäblich 1:1; die Länge entspricht der Reihe (TE × 18 mm) plus Rand des Druckers.
        {o.leer === 'enden' && ' Der Streifen beginnt am ersten und endet am letzten Gerät.'}
        {o.leer === 'stuecke' && ' Jede Gruppe direkt nebeneinander sitzender Geräte wird ein eigenes Stück; die gestrichelte Linie zeigt die Reihe.'}
      </p>
      {daten.map(({ s, reihen, baender }) => (
        <section key={s.nr} className="bs-schrank">
          <h3>{schrankTitel(s)} <small>{s.art === 'zaehlerschrank' ? 'Zählerschrank' : 'Verteiler'} · {reihen.length} Streifen</small><span className="spacer" /><DruckKnopf was={`alle Bänder von ${schrankTitel(s)}`} an={kannDrucken} onDruck={() => drucke(baender)} /></h3>
          {o.halbschnitt && baender[0] && <Kette s={s} b={baender[0]} o={o} />}
          {o.ansicht === 'schrank'
            ? <Front s={s} ks={ks} o={o} namen={namen} />
            : reihen.length ? reihen.map((r) => {
              const ab = abschnitte(r, o.leer)
              const laenge = o.leer === 'mitdrucken'
                ? `Länge ${mm(r.breite + 2 * o.rand)} mm${o.rand ? ` (${mm(r.breite)} mm + 2 × ${o.rand} mm Rand)` : ''}`
                : `${ab.length === 1 ? 'Länge' : `${ab.length} Stücke:`} ${ab.map((a) => mm(a.w + 2 * o.rand)).join(' / ')} mm${o.rand ? ` (inkl. je 2 × ${o.rand} mm Rand)` : ''}`
              return (
                <div key={r.wo} className="bs-reihe">
                  <div className="bs-info"><b>Reihe {r.wo}</b><span>{r.name} · {Math.round(r.breite / TE)} TE</span></div>
                  <div className="bs-bahn">
                    {o.leer === 'mitdrucken'
                      ? <Bild bild={druckbandSvg({ name: r.wo, teile: [{ wo: r.wo, abschnitt: ab[0] }], laenge: 0 }, o)} breite={`${r.breite + 2 * o.rand}mm`} />
                      : <Bild bild={reiheSvg(r, o)} breite={`${r.breite}mm`} />}
                    <div className="bs-mass">{laenge}</div>
                  </div>
                  <DruckKnopf was={`Reihe ${r.wo}`} an={kannDrucken} onDruck={() => drucke(reiheBand(r))} />
                </div>
              )
            }) : <p className="bs-hinweis">Keine belegten Reihen{o.zaehlerfeld ? '' : ' im Verteilerfeld'}.</p>}
        </section>
      ))}
    </div>
  )
}

/** Direktdruck auf den P-touch (Bluetooth oder USB, siehe Druckerleiste oben) */
function DruckKnopf({ was, an, onDruck }: { was: string; an: boolean; onDruck: () => void }) {
  return <button className="bs-druck" disabled={!an} onClick={onDruck} title={an ? `${was} drucken` : `${was} drucken – erst oben den P-touch verbinden`}>Print</button>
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
function Front({ s, ks, o, namen }: { s: Schrank; ks: ReturnType<typeof komponentenMap>; o: BeschriftungsOptionen; namen?: Namen }) {
  const bild = useMemo(() => abdeckungSvg(s, ks, o, namen), [s, ks, o, namen])
  return <div className="bs-front"><Bild bild={bild} breite={`${(bild.breite * 0.5).toFixed(1)}mm`} /></div>
}
