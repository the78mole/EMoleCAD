import { useEffect, useRef, useState } from 'react'
import { gistFuerPlan, gistMerken, planSchluessel, useGistZugang } from '../einstellungen/gist'
import { yamlGistSetzen } from '../model/yaml'
import { gistAktualisieren, gistAnlegen, gistFragment, gistIdAusLink, gistLeseLink, type GistStand } from '../teilen/gist'
import { basisAdresse, type TeilModus } from '../teilen/link'
import { KopierKnopf } from './KopierKnopf'

interface Props {
  titel: string
  /** Name der gespeicherten Datei, unterscheidet Pläne mit gleichem Titel */
  datei?: string
  yaml: string
  /** Logo fertig verkleinert und YAML fehlerfrei */
  bereit: boolean
  modus: TeilModus
  /** `gist:` aus dem Plan, falls gesetzt */
  planGist?: string
  /** Einstellungen (⚙) öffnen, um ein Token zu hinterlegen */
  onEinstellungen(): void
  /** Gist-Link (nur lesen) ins YAML des Plans übernehmen */
  onGistLink?(link: string): void
}

/** Reiter „Dienste“ → GitHub Gist: geheimes Gist anlegen/aktualisieren, kurzen Link anzeigen. */
export function GistBereich({ titel, datei, yaml, bereit, modus, planGist, onEinstellungen, onGistLink }: Props) {
  const zugang = useGistZugang()
  const schluessel = zugang ? planSchluessel(zugang.login, titel, datei) : undefined
  /** gemerktes Gist zusammen mit dem Schlüssel, zu dem es gehört */
  const [gemerkt, setGemerkt] = useState<{ schluessel: string; stand?: GistStand }>()
  const stand = gemerkt && gemerkt.schluessel === schluessel ? gemerkt.stand : undefined
  const geladen = !!gemerkt && gemerkt.schluessel === schluessel
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean }>()
  const nr = useRef(0)
  /** Dialog noch offen? Ein spät fertiges Hochladen schreibt sonst in einen inzwischen anderen Plan */
  const montiert = useRef(true)
  useEffect(() => { montiert.current = true; return () => { montiert.current = false } }, [])

  useEffect(() => {
    if (!schluessel) return
    let aktiv = true
    void gistFuerPlan(schluessel).then((s) => { if (aktiv) setGemerkt({ schluessel, stand: s }) })
    return () => { aktiv = false }
  }, [schluessel])

  // Gibt es schon ein Gist zum Plan, gehört sein Link ins YAML (für den QR-Code in der Mappe)
  const gistId = stand?.id
  useEffect(() => {
    if (gistId && gistIdAusLink(planGist) !== gistId) onGistLink?.(gistLeseLink(gistId))
  }, [gistId, planGist, onGistLink])

  if (!zugang || !schluessel) {
    return (
      <section className="dialog-abschnitt teilen-leer">
        <p className="dialog-hinweis">Für GitHub Gist brauchst du einmalig ein Token mit Gist-Recht. Es bleibt nur in diesem Browser.</p>
        <div><button className="primaer" onClick={onEinstellungen}>Token in Einstellungen hinterlegen…</button></div>
      </section>
    )
  }

  const hochladen = async (neu: boolean) => {
    const n = ++nr.current
    setLaeuft(true)
    setMeldung(undefined)
    // der Link steht auch im geteilten YAML, damit der Empfänger ihn in seiner Mappe hat
    const mitLink = (id: string) => ({ titel, yaml: yamlGistSetzen(yaml, gistLeseLink(id)) })
    // ohne gemerkte Zuordnung (z. B. nach Titeländerung) das Gist aus `gist:` im Plan weiterverwenden
    const ziel = stand?.id ?? gistIdAusLink(planGist)
    try {
      let s = !neu && ziel ? await gistAktualisieren(zugang.token, ziel, mitLink(ziel)) : undefined
      const weg = !neu && !!stand && !s
      if (!s) {
        // die ID gibt es erst nach dem Anlegen: Link gleich nachtragen. Scheitert das, bleibt das Gist
        // trotzdem gemerkt (sonst legte der nächste Versuch ein weiteres an); der Link kommt beim nächsten Aktualisieren hinein.
        const angelegt = await gistAnlegen(zugang.token, { titel, yaml })
        s = (await gistAktualisieren(zugang.token, angelegt.id, mitLink(angelegt.id)).catch(() => undefined)) ?? angelegt
      }
      await gistMerken(schluessel, s)
      if (n !== nr.current || !montiert.current) return
      onGistLink?.(gistLeseLink(s.id))
      setGemerkt({ schluessel, stand: s })
      setMeldung({
        text: weg
          ? '✓ Das bisherige Gist gab es nicht mehr, deshalb wurde ein neues angelegt. Der alte Link funktioniert nicht mehr.'
          : neu || !stand && s.id !== ziel
            ? '✓ Gist angelegt. Link kopieren und verschicken.'
            : '✓ Gist aktualisiert. Der bisherige Link zeigt jetzt den neuen Stand.',
      })
    } catch (e) {
      if (n === nr.current) setMeldung({ text: (e as Error).message, fehler: true })
    } finally {
      if (n === nr.current) setLaeuft(false)
    }
  }

  const link = stand ? `${basisAdresse()}#${gistFragment(stand.id, modus)}` : undefined

  return (
    <section className="dialog-abschnitt">
      <h3>Gist</h3>
      <div className="teilen-status">
        {!geladen ? 'Lese…' : stand
          ? <>Der Plan „{titel}“ liegt bereits als geheimes Gist <code>{stand.id.slice(0, 8)}…</code> vor{stand.version > 0 ? ` (Version ${stand.version})` : ''}. „Aktualisieren“ ersetzt den Inhalt, GitHub behält die alten Versionen.</>
          : <>Der Plan „{titel}“ wurde noch nicht als Gist geteilt. „Gist anlegen“ speichert ihn als geheimes Gist unter <b>{zugang.login}</b>.</>}
      </div>
      <div className="dialog-knoepfe">
        <button className="primaer" disabled={!bereit || !geladen || laeuft} onClick={() => void hochladen(false)}>
          {laeuft ? 'Lade hoch…' : stand ? 'Gist aktualisieren' : 'Gist anlegen'}
        </button>
        {stand && <a className="teilen-gh" href={stand.url} target="_blank" rel="noopener noreferrer">Auf GitHub ansehen</a>}
        {stand && <><span className="spacer" /><button disabled={!bereit || laeuft} onClick={() => void hochladen(true)} title="Weiteres Gist für denselben Plan anlegen, z. B. für einen anderen Empfänger">Als neues Gist</button></>}
      </div>
      {link && (
        <>
          <div className="teilen-linkfeld">
            <input className="teilen-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Gist-Link" />
            <KopierKnopf text={link} onFehler={(m) => setMeldung({ text: m, fehler: true })} />
          </div>
          <p className="dialog-hinweis">Länge: {link.length} Zeichen. „Nur lesen“ und „Bearbeiten“ ändern nur die Endung des Links, nicht das Gist.</p>
        </>
      )}
      {meldung && <p className={`dialog-hinweis ${meldung.fehler ? 'fehler' : 'ok'}`}>{meldung.text}</p>}
      <p className="dialog-hinweis">Geheim heißt nur „nicht gelistet“: Wer den Link hat, kann den Plan lesen, auch direkt auf GitHub. Zurückschreiben kannst nur du. Löschen geht jederzeit auf GitHub, danach ist der Link tot.</p>
    </section>
  )
}
