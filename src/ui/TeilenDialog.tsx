import { useEffect, useState } from 'react'
import type { BlattLogo } from '../schematic/blatt'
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
  const [mitLogo, setMitLogo] = useState(!!logo)
  const [linkLogo, setLinkLogo] = useState<BlattLogo | null>()
  const [link, setLink] = useState<string>()
  const [ohneLogo, setOhneLogo] = useState<number>()
  const [fehler, setFehler] = useState<string>()
  const [kopiertFuer, setKopiertFuer] = useState<string>()

  useEffect(() => {
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') onSchliessen() }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [onSchliessen])

  // Logo einmal für den Link verkleinern
  useEffect(() => {
    if (!logo) return
    let aktiv = true
    logoFuerLink(logo).then((l) => { if (aktiv) setLinkLogo(l) }, () => { if (aktiv) setLinkLogo(null) })
    return () => { aktiv = false }
  }, [logo])

  const logoBereit = !logo || !mitLogo || linkLogo !== undefined
  useEffect(() => {
    if (!logoBereit) return
    let aktiv = true
    const basis = basisAdresse()
    const l = mitLogo && linkLogo ? linkLogo : undefined
    Promise.all([kodiere({ modus, yaml, logo: l }), l ? kodiere({ modus, yaml }) : undefined]).then(([mit, ohne]) => {
      if (!aktiv) return
      setLink(`${basis}#${mit}`)
      setOhneLogo(ohne ? basis.length + 1 + ohne.length : undefined)
      setFehler(undefined)
    }, (e) => { if (aktiv) setFehler((e as Error).message) })
    return () => { aktiv = false }
  }, [modus, yaml, mitLogo, linkLogo, logoBereit])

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
            Logo mitschicken{logo && mitLogo && linkLogo === null ? ' (konnte nicht verkleinert werden)' : ''}
            {logo && <img className="teilen-logo" src={(linkLogo ?? logo).daten} alt="" />}
          </label>
          {logo && <p className="dialog-hinweis">Das Logo wird für den Link auf {linkLogo ? `${linkLogo.breite} × ${linkLogo.hoehe}` : 'max. 160'} px verkleinert und ersetzt beim Empfänger nur für diesen Plan sein eigenes Logo.</p>}
        </section>
        <section className="dialog-abschnitt">
          <h3>Link</h3>
          <textarea className="teilen-link" readOnly value={link ?? 'Erzeuge…'} rows={3} onFocus={(e) => e.currentTarget.select()} />
          <p className={`dialog-hinweis ${zuLang ? 'fehler' : lang ? 'warnung' : ''}`}>
            Länge: {kb(laenge)}{ohneLogo ? `, davon Logo ${kb(laenge - ohneLogo)}` : ''}.{' '}
            {zuLang
              ? 'Das ist zu lang für einen Link. Speichere den Plan besser als Datei und schicke die Datei.'
              : lang
                ? 'Manche Messenger und Mailprogramme kürzen so lange Links oder machen sie nicht klickbar. Im Zweifel ohne Logo teilen oder als Datei schicken.'
                : 'Der Plan steckt komplett im Link und wird auf keinem Server gespeichert.'}
          </p>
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
