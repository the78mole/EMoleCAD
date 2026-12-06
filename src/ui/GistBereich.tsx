import { useEffect, useRef, useState } from 'react'
import type { BlattLogo } from '../schematic/blatt'
import { gistFuerPlan, gistMerken, planSchluessel, useGistZugang } from '../einstellungen/gist'
import { gistAktualisieren, gistAnlegen, gistFragment, type GistStand } from '../teilen/gist'
import { basisAdresse, type TeilModus } from '../teilen/link'
import { KopierKnopf } from './KopierKnopf'

interface Props {
  titel: string
  /** Name der gespeicherten Datei, unterscheidet Pläne mit gleichem Titel */
  datei?: string
  yaml: string
  /** schon verkleinertes Logo oder undefined (ohne Logo) */
  logo?: BlattLogo
  /** Logo fertig verkleinert und YAML fehlerfrei */
  bereit: boolean
  modus: TeilModus
  /** Einstellungen (⚙) öffnen, um ein Token zu hinterlegen */
  onEinstellungen(): void
}

/** Reiter „Dienste“ → GitHub Gist: geheimes Gist anlegen/aktualisieren, kurzen Link anzeigen. */
export function GistBereich({ titel, datei, yaml, logo, bereit, modus, onEinstellungen }: Props) {
  const zugang = useGistZugang()
  const schluessel = zugang ? planSchluessel(zugang.login, titel, datei) : undefined
  /** gemerktes Gist zusammen mit dem Schlüssel, zu dem es gehört */
  const [gemerkt, setGemerkt] = useState<{ schluessel: string; stand?: GistStand }>()
  const stand = gemerkt && gemerkt.schluessel === schluessel ? gemerkt.stand : undefined
  const geladen = !!gemerkt && gemerkt.schluessel === schluessel
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean }>()
  const nr = useRef(0)

  useEffect(() => {
    if (!schluessel) return
    let aktiv = true
    void gistFuerPlan(schluessel).then((s) => { if (aktiv) setGemerkt({ schluessel, stand: s }) })
    return () => { aktiv = false }
  }, [schluessel])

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
    const plan = { titel, yaml, logo }
    try {
      let s = !neu && stand ? await gistAktualisieren(zugang.token, stand.id, plan) : undefined
      const weg = !neu && stand && !s
      if (!s) s = await gistAnlegen(zugang.token, plan)
      await gistMerken(schluessel, s)
      if (n !== nr.current) return
      setGemerkt({ schluessel, stand: s })
      setMeldung({
        text: weg
          ? '✓ Das bisherige Gist gab es nicht mehr, deshalb wurde ein neues angelegt. Der alte Link funktioniert nicht mehr.'
          : neu || !stand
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
          : <>Der Plan „{titel}“ wurde noch nicht als Gist geteilt. „Gist anlegen“ speichert YAML{logo ? ' und Logo' : ''} als geheimes Gist unter <b>{zugang.login}</b>.</>}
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
