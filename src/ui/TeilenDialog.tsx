import { useEffect, useMemo, useState } from 'react'
import type { BlattLogo } from '../schematic/blatt'
import { parseYaml } from '../model/yaml'
import { basisAdresse, kodiere, LINK_WARNUNG, LINK_ZU_LANG, type TeilModus } from '../teilen/link'
import { logoFuerLink } from '../teilen/logo'

interface Props {
  yaml: string
  /** Logo, das gerade im Schriftfeld steht (geteiltes Logo oder eigenes aus den Einstellungen) */
  logo?: BlattLogo
  onSchliessen(): void
  /** Bei zu langem Link: stattdessen als Datei speichern */
  onDatei(): void
}

const kb = (n: number) => (n < 1024 ? `${n} Zeichen` : `${(n / 1024).toFixed(1).replace('.', ',')} KB`)

/** Plan als Link teilen, wahlweise nur zum Ansehen oder zum Bearbeiten. */
export function TeilenDialog({ yaml, logo, onSchliessen, onDatei }: Props) {
  const [modus, setModus] = useState<TeilModus>('lesen')
  /** undefined = Vorgabe (mit Logo, sobald eines da ist; das Logo lädt beim Start asynchron) */
  const [mitLogoWahl, setMitLogo] = useState<boolean>()
  const mitLogo = mitLogoWahl ?? !!logo
  /** verkleinertes Logo, gemerkt zusammen mit dem Logo, aus dem es entstand */
  const [verkleinert, setVerkleinert] = useState<{ quelle: BlattLogo; l: BlattLogo; fehler?: boolean }>()
  const linkLogo = logo && verkleinert?.quelle === logo ? verkleinert : undefined
  /** erzeugter Link zusammen mit den Eingaben, aus denen er entstand */
  const [erzeugt, setErzeugt] = useState<{ link: string; ohneLogo?: number; schluessel: string }>()
  const [fehler, setFehler] = useState<string>()
  const [kopiertFuer, setKopiertFuer] = useState<string>()

  useEffect(() => {
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') onSchliessen() }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [onSchliessen])

  // Logo einmal für den Link verkleinern; klappt das nicht, geht das Original mit
  useEffect(() => {
    if (!logo) return
    let aktiv = true
    logoFuerLink(logo).then((l) => { if (aktiv) setVerkleinert({ quelle: logo, l }) }, () => { if (aktiv) setVerkleinert({ quelle: logo, l: logo, fehler: true }) })
    return () => { aktiv = false }
  }, [logo])

  // Kaputtes YAML nicht teilen: Der Empfänger könnte damit nichts anfangen
  const yamlFehler = useMemo(() => { try { parseYaml(yaml); return undefined } catch (e) { return (e as Error).message } }, [yaml])
  const l = mitLogo && logo ? linkLogo?.l : undefined
  const logoBereit = !mitLogo || !logo || !!linkLogo
  const schluessel = JSON.stringify([modus, yaml, l?.daten ?? ''])
  useEffect(() => {
    if (!logoBereit || yamlFehler) return
    let aktiv = true
    const basis = basisAdresse()
    Promise.all([kodiere({ modus, yaml, logo: l }), l ? kodiere({ modus, yaml }) : undefined]).then(([mit, ohne]) => {
      if (!aktiv) return
      setErzeugt({ link: `${basis}#${mit}`, ohneLogo: ohne ? basis.length + 1 + ohne.length : undefined, schluessel })
      setFehler(undefined)
    }, (e) => { if (aktiv) setFehler((e as Error).message) })
    return () => { aktiv = false }
  }, [modus, yaml, l, logoBereit, yamlFehler, schluessel])

  // nur ein Link, der zu den aktuellen Eingaben passt, darf kopiert werden
  const link = !yamlFehler && erzeugt?.schluessel === schluessel ? erzeugt.link : undefined
  const ohneLogo = link ? erzeugt?.ohneLogo : undefined

  const laenge = link?.length ?? 0
  const zuLang = laenge > LINK_ZU_LANG
  const lang = laenge > LINK_WARNUNG

  const kopieren = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setKopiertFuer(link)
    } catch {
      setFehler('Kopieren nicht erlaubt. Bitte den Link oben markieren und mit Strg+C kopieren.')
    }
  }
  const teilen = typeof navigator.share === 'function'
    ? () => { if (link) void navigator.share({ title: 'EMoleCAD-Plan', url: link }).catch(() => { /* abgebrochen */ }) }
    : undefined

  return (
    <div className="dialog-hintergrund" onMouseDown={(e) => { if (e.target === e.currentTarget) onSchliessen() }}>
      <div className="dialog teilen" role="dialog" aria-modal="true" aria-labelledby="teilen-titel">
        <div className="dialog-kopf">
          <h2 id="teilen-titel">Plan per Link teilen</h2>
          <button className="dialog-zu" onClick={onSchliessen} title="Schließen (Esc)" aria-label="Schließen">×</button>
        </div>
        <section className="dialog-abschnitt">
          <h3>Empfänger darf</h3>
          <label className="wahl">
            <input type="radio" name="teilen-modus" checked={modus === 'lesen'} onChange={() => setModus('lesen')} />
            <span><b>Nur lesen</b><br /><small>Öffnet nur die Planansicht mit SVG- und PDF-Export, ohne Editor. Sein eigener Entwurf bleibt unberührt.</small></span>
          </label>
          <label className="wahl">
            <input type="radio" name="teilen-modus" checked={modus === 'bearbeiten'} onChange={() => setModus('bearbeiten')} />
            <span><b>Bearbeiten</b><br /><small>Öffnet den Plan im Editor als neuen Entwurf. Änderungen bleiben beim Empfänger und kommen nicht automatisch zu dir zurück.</small></span>
          </label>
          <label className="check" title={logo ? undefined : 'In den Einstellungen (⚙) ist kein Logo hinterlegt'}>
            <input type="checkbox" checked={mitLogo && !!logo} disabled={!logo} onChange={(e) => setMitLogo(e.target.checked)} />
            Logo mitschicken{logo && mitLogo && linkLogo?.fehler ? ' (konnte nicht verkleinert werden, geht in Originalgröße mit)' : ''}
            {logo && <img className="teilen-logo" src={(linkLogo?.l ?? logo).daten} alt="" />}
          </label>
          {logo && <p className="dialog-hinweis">Das Logo wird für den Link auf {linkLogo && !linkLogo.fehler ? `${linkLogo.l.breite} × ${linkLogo.l.hoehe}` : 'max. 160'} px verkleinert und ersetzt beim Empfänger nur für diesen Plan sein eigenes Logo.</p>}
        </section>
        <section className="dialog-abschnitt">
          <h3>Link</h3>
          <textarea className="teilen-link" readOnly value={yamlFehler ? '' : link ?? 'Erzeuge…'} rows={3} onFocus={(e) => e.currentTarget.select()} />
          <p className={`dialog-hinweis ${zuLang ? 'fehler' : lang ? 'warnung' : ''}`}>
            Länge: {kb(laenge)}{ohneLogo ? `, davon Logo ${kb(laenge - ohneLogo)}` : ''}.{' '}
            {zuLang
              ? 'Das ist zu lang für einen Link. Speichere den Plan besser als Datei und schicke die Datei.'
              : lang
                ? 'Manche Messenger und Mailprogramme kürzen so lange Links oder machen sie nicht klickbar. Im Zweifel ohne Logo teilen oder als Datei schicken.'
                : 'Der Plan steckt komplett im Link und wird auf keinem Server gespeichert.'}
          </p>
          {yamlFehler && <p className="dialog-hinweis fehler">Das YAML enthält einen Fehler und kann so nicht geteilt werden: {yamlFehler}</p>}
          {fehler && <p className="dialog-hinweis fehler">{fehler}</p>}
          <p className="dialog-hinweis">„Nur lesen“ legt fest, was beim Öffnen angezeigt wird. Es ist kein Schutz: Wer den Link hat, kann den Plan auch kopieren.</p>
          <div className="dialog-knoepfe">
            <button className="primaer" onClick={() => void kopieren()} disabled={!link || zuLang}>{link && kopiertFuer === link ? 'Kopiert ✓' : 'Link kopieren'}</button>
            {teilen && <button onClick={teilen} disabled={!link || zuLang}>Teilen…</button>}
            {(lang || zuLang) && <button onClick={() => { onSchliessen(); onDatei() }}>Als Datei speichern…</button>}
          </div>
        </section>
      </div>
    </div>
  )
}
