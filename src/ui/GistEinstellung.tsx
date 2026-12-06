import { useRef, useState } from 'react'
import { gistZugangSetzen, useGistZugang } from '../einstellungen/gist'
import { tokenPruefen } from '../teilen/gist'

const KLASSISCH = 'https://github.com/settings/tokens/new?scopes=gist&description=EMoleCAD'
const FEIN = 'https://github.com/settings/personal-access-tokens/new'

/** Abschnitt „GitHub Gist“ in den Einstellungen: Token hinterlegen, prüfen, entfernen. */
export function GistEinstellung() {
  const zugang = useGistZugang()
  const [eingabe, setEingabe] = useState('')
  const [meldung, setMeldung] = useState<{ text: string; art?: 'ok' | 'fehler' | 'warnung' }>()
  const [prueft, setPrueft] = useState(false)
  const nr = useRef(0)

  const pruefen = async () => {
    const t = eingabe.trim()
    if (!t) return
    if (!/^(ghp_|github_pat_|gho_)[A-Za-z0-9_]{10,}$/.test(t)) {
      setMeldung({ text: 'Das sieht nicht nach einem GitHub-Token aus (beginnt mit ghp_ oder github_pat_).', art: 'fehler' })
      return
    }
    const n = ++nr.current
    setPrueft(true)
    setMeldung({ text: 'Prüfe…' })
    try {
      const info = await tokenPruefen(t)
      if (n !== nr.current) return
      if (info.gistRecht === false) {
        setMeldung({ text: `Das Token gehört zu ${info.login}, hat aber kein Recht „gist“. Bitte ein Token mit diesem Recht anlegen.`, art: 'fehler' })
        return
      }
      await gistZugangSetzen({ token: t, login: info.login })
      setEingabe('')
      setMeldung(info.gistRecht
        ? { text: `✓ Token gültig für Konto ${info.login}, Recht „gist“ vorhanden. Gespeichert.`, art: 'ok' }
        : { text: `✓ Token gültig für Konto ${info.login}. Gespeichert. Ob es Gists anlegen darf, zeigt sich beim ersten Teilen.`, art: 'ok' })
    } catch (e) {
      if (n === nr.current) setMeldung({ text: (e as Error).message, art: 'fehler' })
    } finally {
      if (n === nr.current) setPrueft(false)
    }
  }

  const entfernen = async () => {
    ++nr.current
    setPrueft(false)
    try {
      await gistZugangSetzen(undefined)
      setMeldung({ text: 'Token entfernt. Bereits geteilte Gists bleiben auf GitHub bestehen.' })
    } catch (e) { setMeldung({ text: (e as Error).message, art: 'fehler' }) }
  }

  return (
    <section className="dialog-abschnitt">
      <h3>GitHub Gist</h3>
      <p className="dialog-hinweis">
        Zum Teilen über kurze Links. Lege auf GitHub ein Token an, das nur Gists anlegen darf:{' '}
        <a href={KLASSISCH} target="_blank" rel="noopener noreferrer">klassisches Token mit Recht „gist“</a> oder ein{' '}
        <a href={FEIN} target="_blank" rel="noopener noreferrer">feingranulares Token</a> mit Kontorecht „Gists: Lesen und Schreiben“.
      </p>
      {zugang && <div className="dialog-hinweis">Hinterlegt: Token für Konto <b>{zugang.login}</b></div>}
      <form className="token-zeile" onSubmit={(e) => { e.preventDefault(); void pruefen() }}>
        <input type="password" value={eingabe} onChange={(e) => setEingabe(e.target.value)} placeholder={zugang ? 'Anderes Token: ghp_… oder github_pat_…' : 'ghp_… oder github_pat_…'} autoComplete="off" spellCheck={false} aria-label="GitHub-Token" />
        <button type="submit" disabled={!eingabe.trim() || prueft}>{prueft ? 'Prüfe…' : 'Prüfen'}</button>
      </form>
      <p className={`dialog-hinweis ${meldung?.art ?? ''}`}>{meldung?.text ?? 'Das Token bleibt nur in diesem Browser gespeichert, wie das Logo, und geht nur an GitHub.'}</p>
      {zugang && <div className="dialog-knoepfe"><button onClick={() => void entfernen()}>Token entfernen</button></div>}
    </section>
  )
}
