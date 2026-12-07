import { useMemo } from 'react'
import type { Analyse } from '../model/analyse'
import type { Projekt } from '../model/types'
import { mappenListen, mappenUv } from '../schematic/mappe'
import { schrankTitel } from '../schematic/schrankBlatt'

interface Props {
  projekt: Projekt
  analyse: Analyse
  /** Gewählter Schrank (Nummer); seine Mappe steht rechts in der Vorschau */
  gewaehlt?: number
  onWahl: (nr: number) => void
}

/** Reiter „Mappen“: Dokumentationsmappe je Schrank auswählen; Vorschau und PDF rechts in der Planansicht */
export function MappenTab({ projekt, analyse, gewaehlt, onWahl }: Props) {
  const schraenke = useMemo(() => [...(projekt.schraenke ?? [])].sort((a, b) => a.nr - b.nr), [projekt.schraenke])
  const info = useMemo(() => schraenke.map((s) => {
    const l = mappenListen(projekt, analyse, s)
    const uv = mappenUv(analyse, s)
    let plan: string
    if (s.art === 'zaehlerschrank') plan = 'ganzer Plan'
    else if (uv && !uv.kinder.length) plan = `Unterverteilung ${uv.bmk} hat noch keine Abgänge, daher ohne Plan`
    else if (uv) plan = `Plan ab ${uv.bmk}${uv.k.name ? ' ' + uv.k.name : ''} mit untergeordneten Verteilungen`
    else plan = s.uv ? `Unterverteilung „${s.uv}“ fehlt im Plan` : 'keine Unterverteilung zugeordnet (im Reiter Schränke wählen)'
    return { s, l, plan, ok: s.art === 'zaehlerschrank' || !!uv?.kinder.length }
  }), [schraenke, projekt, analyse])

  if (!schraenke.length) {
    return (
      <div className="mappen leer">
        <p>Noch keine Schränke angelegt.</p>
        <p>Lege im Reiter <b>Schränke</b> einen Zählerschrank oder Verteiler an und baue die Geräte ein. Hier entsteht dann je Schrank eine Dokumentationsmappe.</p>
      </div>
    )
  }
  return (
    <div className="mappen">
      <p className="mappen-hinweis">
        Je Schrank eine Dokumentationsmappe: zuerst die bedienbaren Geräte im Verteilerfeld, beim Zählerschrank dann alle Geräte im Zählerfeld, danach die Pläne.
        Vorschau und PDF-Export rechts.
      </p>
      <ul className="mappen-liste">
        {info.map(({ s, l, plan, ok }) => (
          <li key={s.nr}>
            <button className={s.nr === gewaehlt ? 'aktiv' : ''} onClick={() => onWahl(s.nr)}>
              <span className="mappen-titel">{schrankTitel(s)}</span>
              <span className="mappen-art">{s.art === 'zaehlerschrank' ? 'Zählerschrank' : 'Verteiler'}</span>
              <span className="mappen-inhalt">
                {l.verteiler.length} bedienbare Geräte im Verteilerfeld
                {s.art === 'zaehlerschrank' ? ` · ${l.zaehler.length} Geräte im Zählerfeld` : ''}
              </span>
              <span className={`mappen-plan${ok ? '' : ' warnung'}`}>{plan}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
