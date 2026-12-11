import { useEffect, useMemo, useRef, useState } from 'react'
import type { BlattLogo } from '../schematic/blatt'
import { parseYaml, yamlLogoSetzen } from '../model/yaml'
import { usePlanLogo } from '../einstellungen/planlogo'
import { basisAdresse, kodiere, LINK_WARNUNG, LINK_ZU_LANG, type TeilModus } from '../teilen/link'
import { logoFuerLink } from '../teilen/logo'
import { GistBereich } from './GistBereich'
import { KopierKnopf } from './KopierKnopf'

type Art = 'link' | 'dienste'
const ART_SCHLUESSEL = 'molecad.teilenart'

interface Props {
  yaml: string
  /** Plantitel; derselbe Titel aktualisiert beim Teilen über Gist dasselbe Gist */
  titel: string
  /** Name der gespeicherten Datei (für die Zuordnung zum Gist) */
  datei?: string
  /** `logo` aus dem Plan (Bilddaten oder https-Adresse), falls gesetzt */
  planLogo?: string
  /** Logo aus den Einstellungen */
  eigenesLogo?: BlattLogo
  onSchliessen(): void
  /** Bei zu langem Link: stattdessen als Datei speichern */
  onDatei(): void
  /** Einstellungen (⚙) über dem Dialog öffnen */
  onEinstellungen(): void
  /** `gist:` aus dem Plan, falls gesetzt */
  planGist?: string
  /** Gist-Link ins YAML des Plans übernehmen */
  onGistLink?(link: string): void
}

const kb = (n: number) => (n < 1024 ? `${n} Zeichen` : `${(n / 1024).toFixed(1).replace('.', ',')} KB`)

/** Plan teilen: als Link mit dem ganzen Plan oder über einen Dienst (GitHub Gist), wahlweise nur zum Ansehen oder zum Bearbeiten. */
export function TeilenDialog({ yaml, titel, datei, planLogo, eigenesLogo, onSchliessen, onDatei, onEinstellungen, planGist, onGistLink }: Props) {
  const hintergrund = useRef<HTMLDivElement>(null)
  const [art, setArtState] = useState<Art>(() => { try { return localStorage.getItem(ART_SCHLUESSEL) === 'dienste' ? 'dienste' : 'link' } catch { return 'link' } })
  const setArt = (a: Art) => {
    setArtState(a)
    try { localStorage.setItem(ART_SCHLUESSEL, a) } catch { /* egal */ }
  }
  const [hilfe, setHilfe] = useState(false)
  const [modus, setModus] = useState<TeilModus>('lesen')
  /** Hat der Plan schon ein Logo, geht es mit dem YAML mit; sonst kann das eigene aus den Einstellungen hinein */
  const planLogoStand = usePlanLogo(planLogo)
  const logo = planLogo ? undefined : eigenesLogo
  /** undefined = Vorgabe (mit Logo, sobald eines da ist; das Logo lädt beim Start asynchron) */
  const [mitLogoWahl, setMitLogo] = useState<boolean>()
  const mitLogo = mitLogoWahl ?? (!!planLogo || !!logo)
  /** verkleinertes Logo aus den Einstellungen, gemerkt zusammen mit dem Logo, aus dem es entstand */
  const [verkleinert, setVerkleinert] = useState<{ quelle: BlattLogo; l: BlattLogo; fehler?: boolean }>()
  const linkLogo = logo && verkleinert?.quelle === logo ? verkleinert : undefined
  /** erzeugter Link zusammen mit den Eingaben, aus denen er entstand */
  const [erzeugt, setErzeugt] = useState<{ link: string; ohneLogo?: number; schluessel: string }>()
  const [fehler, setFehler] = useState<string>()

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      // liegt ein anderer Dialog darüber (Einstellungen), schließt Esc nur den
      const oben = [...document.querySelectorAll('.dialog-hintergrund')].at(-1)
      if (e.key === 'Escape' && oben === hintergrund.current) onSchliessen()
    }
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
  /** YAML, das geteilt wird: mit Logo im Plan, ohne, oder mit dem eingesetzten eigenen Logo */
  const teil = useMemo(() => {
    if (yamlFehler) return undefined
    const ohne = planLogo ? yamlLogoSetzen(yaml, undefined) : yaml
    if (!mitLogo) return { yaml: ohne }
    if (planLogo) return { yaml, ohne }
    return l ? { yaml: yamlLogoSetzen(yaml, l.daten), ohne } : { yaml }
  }, [yaml, yamlFehler, planLogo, mitLogo, l])
  const teilYaml = teil?.yaml
  const schluessel = JSON.stringify([modus, teilYaml ?? ''])
  useEffect(() => {
    if (!logoBereit || !teil) return
    let aktiv = true
    const basis = basisAdresse()
    Promise.all([kodiere({ modus, yaml: teil.yaml }), teil.ohne !== undefined ? kodiere({ modus, yaml: teil.ohne }) : undefined]).then(([mit, ohne]) => {
      if (!aktiv) return
      setErzeugt({ link: `${basis}#${mit}`, ohneLogo: ohne ? basis.length + 1 + ohne.length : undefined, schluessel })
      setFehler(undefined)
    }, (e) => { if (aktiv) setFehler((e as Error).message) })
    return () => { aktiv = false }
  }, [modus, teil, logoBereit, schluessel])

  // nur ein Link, der zu den aktuellen Eingaben passt, darf kopiert werden
  const link = !yamlFehler && erzeugt?.schluessel === schluessel ? erzeugt.link : undefined
  const ohneLogo = link ? erzeugt?.ohneLogo : undefined

  const laenge = link?.length ?? 0
  const zuLang = laenge > LINK_ZU_LANG
  const lang = laenge > LINK_WARNUNG

  const teilen = typeof navigator.share === 'function'
    ? () => { if (link) void navigator.share({ title: 'EMoleCAD-Plan', url: link }).catch(() => { /* abgebrochen */ }) }
    : undefined

  return (
    <div ref={hintergrund} className="dialog-hintergrund" onMouseDown={(e) => { if (e.target === e.currentTarget) onSchliessen() }}>
      <div className="dialog teilen" role="dialog" aria-modal="true" aria-labelledby="teilen-titel">
        <div className="dialog-kopf">
          <h2 id="teilen-titel">Plan teilen</h2>
          <button className="dialog-zu" onClick={onSchliessen} title="Schließen (Esc)" aria-label="Schließen">×</button>
        </div>
        <div className="teilen-reiter" role="tablist">
          <button role="tab" aria-selected={art === 'link'} onClick={() => setArt('link')}>Link</button>
          <button role="tab" aria-selected={art === 'dienste'} onClick={() => setArt('dienste')}>Dienste</button>
        </div>
        <section className="dialog-abschnitt">
          <div className="teilen-zeile">
            <b>{art === 'link' ? '🔗 Link' : '☁ Dienst'}</b>
            <button className="teilen-hilfe" onClick={() => setHilfe(!hilfe)} title="Was ist der Unterschied?" aria-expanded={hilfe}>?</button>
          </div>
          <div className="teilen-segment" role="group" aria-label={art === 'link' ? 'Art des Links' : 'Dienst'}>
            <button aria-pressed="true">{art === 'link' ? 'Standalone' : 'GitHub Gist'}</button>
          </div>
          {hilfe && <p className="dialog-hinweis">{art === 'link'
            ? 'Standalone: Der ganze Plan steckt komprimiert im Link. Kein Konto, kein Server, aber ein langer Link.'
            : 'GitHub Gist: Der Plan wird als geheimes Gist unter deinem GitHub-Konto gespeichert, der Link ist kurz. Der Empfänger braucht kein Konto.'}</p>}
          <label className="wahl">
            <input type="radio" name="teilen-modus" checked={modus === 'lesen'} onChange={() => setModus('lesen')} />
            <span><b>Nur lesen</b><br /><small>Öffnet nur die Planansicht mit SVG- und PDF-Export, ohne Editor. Sein eigener Entwurf bleibt unberührt.</small></span>
          </label>
          <label className="wahl">
            <input type="radio" name="teilen-modus" checked={modus === 'bearbeiten'} onChange={() => setModus('bearbeiten')} />
            <span><b>Bearbeiten</b><br /><small>Öffnet den Plan beim Empfänger im Editor als eigene Kopie. Änderungen kommen nicht automatisch zu dir zurück.</small></span>
          </label>
          <label className="check" title={planLogo || logo ? undefined : 'Weder im Plan noch in den Einstellungen (⚙) ist ein Logo hinterlegt'}>
            <input type="checkbox" checked={mitLogo && (!!planLogo || !!logo)} disabled={!planLogo && !logo} onChange={(e) => setMitLogo(e.target.checked)} />
            Logo mitschicken{logo && mitLogo && linkLogo?.fehler ? ' (konnte nicht verkleinert werden, geht in Originalgröße mit)' : ''}
            {(planLogoStand.logo ?? linkLogo?.l ?? logo) && <img className="teilen-logo" src={(planLogoStand.logo ?? linkLogo?.l ?? logo)!.daten} alt="" />}
          </label>
          {planLogo
            ? <p className="dialog-hinweis">{planLogo.startsWith('https:') ? 'Der Plan verweist auf das Logo unter seiner Adresse; der Empfänger lädt es von dort.' : 'Das Logo steckt im Plan (YAML) und geht mit.'} Es ersetzt beim Empfänger nur für diesen Plan sein eigenes Logo.</p>
            : logo && <p className="dialog-hinweis">Das Logo aus den Einstellungen wird auf {linkLogo && !linkLogo.fehler ? `${linkLogo.l.breite} × ${linkLogo.l.hoehe}` : 'max. 160'} px verkleinert in den geteilten Plan geschrieben. Es ersetzt beim Empfänger nur für diesen Plan sein eigenes Logo; dein Entwurf bleibt unverändert.</p>}
          {yamlFehler && <p className="dialog-hinweis fehler">Das YAML enthält einen Fehler und kann so nicht geteilt werden: {yamlFehler}</p>}
        </section>
        {art === 'link' ? (
          <section className="dialog-abschnitt">
            <h3>Link</h3>
            <div className="teilen-linkfeld">
              <textarea className="teilen-link" readOnly value={yamlFehler ? '' : link ?? 'Erzeuge…'} rows={3} onFocus={(e) => e.currentTarget.select()} />
              <KopierKnopf text={zuLang ? undefined : link} onFehler={setFehler} />
            </div>
            <p className={`dialog-hinweis ${zuLang ? 'fehler' : lang ? 'warnung' : ''}`}>
              Länge: {kb(laenge)}{ohneLogo ? `, davon Logo ${kb(laenge - ohneLogo)}` : ''}.{' '}
              {zuLang
                ? 'Das ist zu lang für einen Link. Teile den Plan über einen Dienst oder speichere ihn als Datei.'
                : lang
                  ? 'Manche Messenger und Mailprogramme kürzen so lange Links oder machen sie nicht klickbar.'
                  : 'Der Plan steckt komplett im Link und wird auf keinem Server gespeichert.'}
            </p>
            {fehler && <p className="dialog-hinweis fehler">{fehler}</p>}
            <p className="dialog-hinweis">Für Messenger zu lang? Im Reiter <button className="text-knopf" onClick={() => setArt('dienste')}>Dienste</button> gibt es kurze Links über GitHub Gist.</p>
            <p className="dialog-hinweis">„Nur lesen“ legt fest, was beim Öffnen angezeigt wird. Es ist kein Schutz: Wer den Link hat, kann den Plan auch kopieren.</p>
            {teilen && <div className="dialog-knoepfe"><button onClick={teilen} disabled={!link || zuLang}>Teilen…</button></div>}
          </section>
        ) : (
          <GistBereich titel={titel} datei={datei} yaml={teilYaml ?? yaml} bereit={logoBereit && !!teilYaml} modus={modus} planGist={planGist} onEinstellungen={onEinstellungen} onGistLink={onGistLink} />
        )}
        <div className="teilen-fuss">
          <button onClick={() => { onSchliessen(); onDatei() }}><span aria-hidden="true">🗎</span> Als Datei speichern…</button>
        </div>
      </div>
    </div>
  )
}
