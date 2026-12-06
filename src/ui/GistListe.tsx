import { useEffect, useRef, useState } from 'react'
import { gistVergessen, useGistZugang } from '../einstellungen/gist'
import { gistFragment, gistLoeschen, gistsAuflisten, type GistEintrag } from '../teilen/gist'
import { basisAdresse } from '../teilen/link'
import { KopierKnopf } from './KopierKnopf'

interface Props {
  onSchliessen(): void
  /** Gist zum Bearbeiten öffnen */
  onOeffnen(e: GistEintrag): void
  onEinstellungen(): void
}

const datum = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Datei → „Aus GitHub Gist…“: eigene EMoleCAD-Gists, neueste zuerst. */
export function GistListe({ onSchliessen, onOeffnen, onEinstellungen }: Props) {
  const zugang = useGistZugang()
  const hintergrund = useRef<HTMLDivElement>(null)
  const [liste, setListe] = useState<GistEintrag[]>()
  const [fehler, setFehler] = useState<string>()
  const [filter, setFilter] = useState('')
  /** Gist, dessen Löschen gerade bestätigt werden soll bzw. läuft */
  const [loeschen, setLoeschen] = useState<{ id: string; laeuft?: boolean }>()
  const nr = useRef(0)

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      const oben = [...document.querySelectorAll('.dialog-hintergrund')].at(-1)
      if (e.key === 'Escape' && oben === hintergrund.current) onSchliessen()
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [onSchliessen])

  /** hochzählen lädt die Liste neu */
  const [runde, setRunde] = useState(0)
  useEffect(() => {
    if (!zugang) return
    const n = ++nr.current
    gistsAuflisten(zugang.token).then(
      (l) => { if (n === nr.current) setListe(l) },
      (e: Error) => { if (n === nr.current) setFehler(e.message) },
    )
  }, [zugang, runde])
  const neuLaden = () => { setListe(undefined); setFehler(undefined); setRunde((r) => r + 1) }

  const wirklichLoeschen = async (id: string) => {
    if (!zugang) return
    setLoeschen({ id, laeuft: true })
    try {
      await gistLoeschen(zugang.token, id)
      await gistVergessen(id)
      setListe((l) => l?.filter((g) => g.id !== id))
      setLoeschen(undefined)
    } catch (e) {
      setLoeschen(undefined)
      setFehler((e as Error).message)
    }
  }

  const f = filter.trim().toLowerCase()
  const gezeigt = liste?.filter((g) => !f || g.titel.toLowerCase().includes(f))

  return (
    <div ref={hintergrund} className="dialog-hintergrund" onMouseDown={(e) => { if (e.target === e.currentTarget) onSchliessen() }}>
      <div className="dialog gist-liste" role="dialog" aria-modal="true" aria-labelledby="gist-liste-titel">
        <div className="dialog-kopf">
          <h2 id="gist-liste-titel">Aus GitHub Gist öffnen</h2>
          <button className="dialog-zu" onClick={onSchliessen} title="Schließen (Esc)" aria-label="Schließen">×</button>
        </div>
        {!zugang ? (
          <section className="dialog-abschnitt teilen-leer">
            <p className="dialog-hinweis">Um deine geteilten Pläne aufzulisten, braucht EMoleCAD dein GitHub-Token mit Gist-Recht.</p>
            <div><button className="primaer" onClick={onEinstellungen}>Token in Einstellungen hinterlegen…</button></div>
          </section>
        ) : (
          <section className="dialog-abschnitt">
            <div className="gist-liste-kopf">
              <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Nach Titel filtern" aria-label="Nach Titel filtern" />
              <button onClick={neuLaden} disabled={!liste && !fehler} title="Liste neu laden">↻</button>
            </div>
            <p className="dialog-hinweis">EMoleCAD-Pläne unter <b>{zugang.login}</b>, zuletzt geänderte oben. Öffnen lädt den Plan als neuen Entwurf in den Editor; erneutes Teilen aktualisiert dann dieses Gist.</p>
            {fehler && <p className="dialog-hinweis fehler">{fehler}</p>}
            {!liste && !fehler && <p className="dialog-hinweis">Lade Liste von GitHub…</p>}
            {gezeigt && gezeigt.length === 0 && <p className="dialog-hinweis">{liste?.length ? 'Kein Plan passt zum Filter.' : 'Noch keine Pläne als Gist geteilt.'}</p>}
            {gezeigt && gezeigt.length > 0 && (
              <ul className="gist-eintraege">
                {gezeigt.map((g) => (
                  <li key={g.id}>
                    <div className="gist-info">
                      <b title={g.titel}>{g.titel}</b>
                      <small>{datum(g.geaendert)}{g.mitLogo ? ' · mit Logo' : ''} · <a href={g.url} target="_blank" rel="noopener noreferrer">auf GitHub</a></small>
                    </div>
                    {loeschen?.id === g.id ? (
                      <div className="gist-aktionen">
                        <span className="gist-frage">Endgültig löschen? Geteilte Links gehen dann nicht mehr.</span>
                        <button className="gefahr-klein" disabled={loeschen.laeuft} onClick={() => void wirklichLoeschen(g.id)}>{loeschen.laeuft ? 'Lösche…' : 'Löschen'}</button>
                        <button disabled={loeschen.laeuft} onClick={() => setLoeschen(undefined)}>Abbrechen</button>
                      </div>
                    ) : (
                      <div className="gist-aktionen">
                        <button className="primaer" onClick={() => onOeffnen(g)}>Öffnen</button>
                        <KopierKnopf text={`${basisAdresse()}#${gistFragment(g.id, 'lesen')}`} onFehler={setFehler} titel="Link zum Ansehen (nur lesen) kopieren" />
                        <button className="gist-loeschen" onClick={() => setLoeschen({ id: g.id })} title="Gist auf GitHub löschen" aria-label={`${g.titel} löschen`}>🗑</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
