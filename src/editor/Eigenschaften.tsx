import { useEffect, useState } from 'react'
import type { Analyse } from '../model/analyse'
import { anschluesse, paramOptionen, standardParams, standardPole, typDef } from '../model/library'
import type { Komponente, ParamWert, Projekt } from '../model/types'
import { KABEL_STANDARD, kabelOptionen } from '../model/kabel'
import { kabelWertMerken, useKabelWerte } from '../einstellungen/kabelwerte'
import { AuswahlFrei } from './AuswahlFrei'
import { datenArtSetzen, datenSetzen, datenTrennen, datenVerbinden, paQuerschnittSetzen, paTrennen, paVerbinden } from '../model/ops'
import { LEITUNGSTYP_NAME, LEITUNGSTYPEN, type Leitungstyp } from '../model/types'


interface Props {
  projekt: Projekt
  analyse: Analyse
  id: string
  onAendern: (alteId: string, neu: Komponente) => void
  onProjekt: (p: Projekt) => void
  onLoeschen: (id: string) => void
  onSchliessen: () => void
}

export function Eigenschaften({ projekt, analyse, id, onAendern, onProjekt, onLoeschen, onSchliessen }: Props) {
  const k = projekt.komponenten.find((x) => x.id === id)
  const [idEntwurf, setIdEntwurf] = useState(id)
  // Entwurf des ID-Felds zurücksetzen, wenn eine andere Komponente gewählt oder die ID von außen geändert wird
  // oxlint-disable-next-line react/set-state-in-effect -- bewusste Synchronisation eines lokalen Eingabeentwurfs
  useEffect(() => setIdEntwurf(id), [id])
  const kabelWerte = useKabelWerte()
  if (!k) return null
  const def = typDef(k.typ)
  const anschlussListe = anschluesse({ ...standardParams(k.typ), ...(k.params ?? {}) })
  const anschlussHinweis = anschlussListe.length ? `Anschlüsse: ${anschlussListe.map((a) => `${a.name} (${a.klemmen})`).join(', ')}; mehrere mit Komma` : 'Klemmen am Gerät, mehrere mit Komma'
  const knoten = analyse.knoten.get(id)
  const meldungen = analyse.meldungen.filter((m) => m.id === id)
  const setze = (patch: Partial<Komponente>) => onAendern(id, { ...k, ...patch })
  const setzeParam = (key: string, wert: ParamWert | undefined) => {
    const params = { ...(k.params ?? {}) }
    if (wert === undefined || wert === '') delete params[key]
    else params[key] = wert
    setze({ params: Object.keys(params).length ? params : undefined })
  }
  const setzeKabel = (key: 'typ' | 'querschnitt' | 'laenge', wert: string) => {
    const kabel = { ...(k.kabel ?? {}) } as Record<string, string | number>
    if (wert === '') delete kabel[key]
    else kabel[key] = key === 'laenge' ? Number(wert) : wert
    setze({ kabel: Object.keys(kabel).length ? kabel : undefined })
  }
  const setzeProdukt = (key: 'hersteller' | 'artikel', wert: string) => {
    const produkt = { ...(k.produkt ?? {}) }
    if (wert === '') delete produkt[key]
    else produkt[key] = wert
    setze({ produkt: Object.keys(produkt).length ? produkt : undefined })
  }
  const idUebernehmen = () => {
    const neu = idEntwurf.trim()
    if (!neu || neu === id) return setIdEntwurf(id)
    if (projekt.komponenten.some((x) => x.id === neu)) {
      alert(`ID "${neu}" ist bereits vergeben`)
      return setIdEntwurf(id)
    }
    onAendern(id, { ...k, id: neu })
  }
  const quellen = projekt.komponenten.filter((x) => x.id !== id && typDef(x.typ).kinder)

  return (
    <aside className="eigenschaften">
      <div className="eig-kopf" style={{ borderColor: def.farbe }}>
        <div>
          <div className="eig-typ">{def.label}</div>
          <div className="eig-bmk">{knoten?.bmk ?? id}</div>
        </div>
        <button className="icon-btn" onClick={onSchliessen} title="Schließen">×</button>
      </div>
      {meldungen.map((m, i) => <div key={i} className={`meldung ${m.stufe}`}>{m.text}</div>)}
      <label>ID (BMK)
        <input value={idEntwurf} onChange={(e) => setIdEntwurf(e.target.value)} onBlur={idUebernehmen} onKeyDown={(e) => e.key === 'Enter' && idUebernehmen()} />
      </label>
      <label className="haken" title="„Neu nummerieren“ lässt diese ID unverändert und vergibt sie nicht an andere Komponenten">
        <input type="checkbox" checked={!!k.fest} onChange={(e) => setze({ fest: e.target.checked || undefined })} />
        ID festschreiben
      </label>
      {k.fest && (
        <label title="Gilt für „Neu nummerieren (Einbaureihenfolge)“: Fortfahren zählt nach dieser ID weiter (FC101 → FC102), nur aussparen überspringt sie nur">Bei Neu nummerieren
          <select value={k.fest === 'aussparen' ? 'aussparen' : 'fort'} onChange={(e) => setze({ fest: e.target.value === 'aussparen' ? 'aussparen' : true })}>
            <option value="fort">Nummerierung fährt danach fort</option>
            <option value="aussparen">nur aussparen</option>
          </select>
        </label>
      )}
      <label>Bezeichnung
        <input value={k.name ?? ''} placeholder={def.label} onChange={(e) => setze({ name: e.target.value || undefined })} />
      </label>
      {!def.wurzel && !def.eigenversorgt && !def.potential && !def.hilfs && (
        <label>{def.zweiEingaenge ? 'Eingang I (Netz)' : 'Quelle (vorgeschaltet)'}
          <select value={k.quelle ?? ''} onChange={(e) => setze({ quelle: e.target.value || undefined })}>
            <option value="">– nicht angeschlossen –</option>
            {quellen.map((q) => <option key={q.id} value={q.id}>{q.id}{q.name ? ` – ${q.name}` : ''}</option>)}
          </select>
        </label>
      )}
      {def.zweiEingaenge && (
        <label>Eingang II (Ersatzversorgung)
          <select value={k.ersatzquelle ?? ''} onChange={(e) => setze({ ersatzquelle: e.target.value || undefined })}>
            <option value="">– nicht angeschlossen –</option>
            {quellen.map((q) => <option key={q.id} value={q.id}>{q.id}{q.name ? ` – ${q.name}` : ''}</option>)}
          </select>
        </label>
      )}
      {!def.dc && !def.potential && !def.hilfs && (
        <div className="reihe">
          <label>Polzahl
            {def.nImmer ? (
              <select value={k.pole ?? ''} onChange={(e) => setze({ pole: e.target.value ? (Number(e.target.value) as 2 | 4) : undefined, voreilend: undefined })}>
                <option value="">Standard ({standardPole(def)}-polig)</option>
                <option value="2">2-polig (L, N)</option>
                <option value="4">4-polig (L1, L2, L3, N)</option>
              </select>
            ) : def.nSchaltbar ? (
              <select
                value={k.pole ? `${k.pole}${k.voreilend && (k.pole === 2 || k.pole === 4) ? 'v' : ''}` : ''}
                onChange={(e) => {
                  const v = e.target.value
                  setze({ pole: v ? (Number(v[0]) as 1 | 2 | 3 | 4) : undefined, voreilend: v.endsWith('v') || undefined })
                }}
              >
                <option value="">Standard ({def.pole}-polig)</option>
                <option value="1">1-polig (L)</option>
                <option value="2">2-polig (L/N)</option>
                <option value="3">3-polig (L1, L2, L3)</option>
                <option value="4">4-polig (L1, L2, L3, N)</option>
                <option value="4v">4-polig voreilend (L1, L2, L3, Nv)</option>
                {k.pole === 2 && k.voreilend && <option value="2v">2-polig voreilend (L, Nv)</option>}
              </select>
            ) : (
              <select value={k.pole ?? ''} disabled={!def.poleWaehlbar} onChange={(e) => setze({ pole: e.target.value ? (Number(e.target.value) as 1 | 3) : undefined })}>
                <option value="">Standard ({def.pole}-polig)</option>
                <option value="1">1-polig (L/N/PE)</option>
                <option value="3">3-polig (3/N/PE)</option>
                {(k.pole === 2 || k.pole === 4) && <option value={k.pole}>{k.pole}-polig</option>}
              </select>
            )}
          </label>
          {knoten?.pole === 1 && !knoten.dc && (
            <label>Phase
              <select value={k.phase ?? ''} onChange={(e) => setze({ phase: (e.target.value || undefined) as Komponente['phase'] })}>
                <option value="">auto ({knoten.phase})</option>
                <option>L1</option><option>L2</option><option>L3</option>
              </select>
            </label>
          )}
        </div>
      )}
      {def.params.length > 0 && <div className="eig-abschnitt">Parameter</div>}
      {def.params.map((pd) => {
        const wert = k.params?.[pd.key]
        const titel = pd.label + (pd.einheit ? ` [${pd.einheit}]` : '')
        if (pd.art === 'bool')
          return (
            <label key={pd.key} className="check">
              <input type="checkbox" checked={(wert ?? pd.standard) === true} onChange={(e) => setzeParam(pd.key, e.target.checked)} /> {pd.label}
            </label>
          )
        if (pd.art === 'auswahl' && pd.frei)
          return (
            <AuswahlFrei
              key={`${id}-${pd.key}`}
              titel={titel}
              wert={wert === undefined ? '' : String(wert)}
              optionen={paramOptionen(pd, k.typ, projekt.komponenten)}
              standard={pd.optionen ?? []}
              onAendern={(w) => setzeParam(pd.key, w)}
              platzhalter="eigene Bezeichnung, z. B. Sauna"
            />
          )
        if (pd.art === 'auswahl')
          return (
            <label key={pd.key}>{titel}
              <select value={wert === undefined ? '' : String(wert)} onChange={(e) => setzeParam(pd.key, e.target.value)}>
                <option value="">–</option>
                {pd.optionen!.map((o) => <option key={o}>{o}</option>)}
                {wert !== undefined && !pd.optionen!.includes(String(wert)) && <option>{String(wert)}</option>}
              </select>
            </label>
          )
        return (
          <label key={pd.key}>{titel}
            <input
              type={pd.art === 'zahl' ? 'number' : 'text'}
              step="any"
              value={wert === undefined ? '' : String(wert)}
              placeholder={pd.standard !== undefined && pd.standard !== '' ? String(pd.standard) : undefined}
              onChange={(e) => setzeParam(pd.key, pd.art === 'zahl' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
            />
          </label>
        )
      })}
      <div className="eig-abschnitt">Produkt</div>
      <div className="reihe">
        <label>Hersteller<input value={k.produkt?.hersteller ?? ''} placeholder="z. B. Hager" onChange={(e) => setzeProdukt('hersteller', e.target.value)} /></label>
        <label>Artikelnummer<input value={k.produkt?.artikel ?? ''} placeholder="z. B. MBN116" onChange={(e) => setzeProdukt('artikel', e.target.value)} /></label>
      </div>
      {!def.wurzel && !def.potential && !def.hilfs && (
        <>
          <div className="eig-abschnitt">{def.eigenversorgt ? 'Abgangsleitung' : 'Zuleitung'}</div>
          <div className="reihe">
            {(['typ', 'querschnitt'] as const).map((feld) => (
              <AuswahlFrei
                key={`${id}-kabel-${feld}`}
                titel={feld === 'typ' ? 'Kabeltyp' : 'Querschnitt'}
                wert={k.kabel?.[feld] ?? ''}
                optionen={kabelOptionen(feld, projekt.komponenten, kabelWerte[feld])}
                standard={KABEL_STANDARD[feld]}
                onAendern={(w) => setzeKabel(feld, w ?? '')}
                onFertig={(w) => void kabelWertMerken(feld, w).catch(() => { /* Wert bleibt im Projekt, nur nicht app-weit gemerkt */ })}
                freitextLabel={feld === 'typ' ? 'Eigener Typ …' : 'Eigener Querschnitt …'}
                platzhalter={feld === 'typ' ? 'z. B. NYY-J' : 'z. B. 5G10'}
              />
            ))}
          </div>
          <label>Länge [m]<input type="number" value={k.kabel?.laenge ?? ''} onChange={(e) => setzeKabel('laenge', e.target.value)} /></label>
        </>
      )}
      {def.daten && (
        <>
          <div className="eig-abschnitt">Datenverbindungen</div>
          {(projekt.datenverbindungen ?? []).filter((d) => d.von === id || d.nach === id).map((d) => {
            const anderer = d.von === id ? d.nach : d.von
            return (
              <div key={`${d.von}-${d.nach}`} className="daten-block">
                <div className="reihe daten-zeile">
                  <span className="daten-ziel">{d.von === id ? '→' : '←'} {anderer}</span>
                  <select value={d.typ ?? 'daten'} title="Leitungsart" onChange={(e) => onProjekt(datenSetzen(projekt, d.von, d.nach, { typ: e.target.value as Leitungstyp }))}>
                    {LEITUNGSTYPEN.map((t) => <option key={t} value={t}>{LEITUNGSTYP_NAME[t]}</option>)}
                  </select>
                  <button className="icon-btn" title="Datenverbindung entfernen" onClick={() => onProjekt(datenTrennen(projekt, d.von, d.nach))}>×</button>
                </div>
                <div className="reihe daten-zeile">
                  <input value={d.art ?? ''} placeholder="Art (LMN, k/l, 4...20 mA…)" onChange={(e) => onProjekt(datenArtSetzen(projekt, d.von, d.nach, e.target.value))} />
                  {!def.hilfs && (
                    <input
                      value={(d.von === id ? d.klemmeVon : d.klemmeNach) ?? ''}
                      placeholder="Anschluss hier (z. B. out1)"
                      title={anschlussHinweis}
                      list={`anschluesse-${id}`}
                      onChange={(e) => onProjekt(datenSetzen(projekt, d.von, d.nach, d.von === id ? { klemmeVon: e.target.value } : { klemmeNach: e.target.value }))}
                    />
                  )}
                </div>
                <input value={d.kabel ?? ''} placeholder="Kabel (z. B. Ölflex Classic 110 7G1,5)" onChange={(e) => onProjekt(datenSetzen(projekt, d.von, d.nach, { kabel: e.target.value }))} />
              </div>
            )
          })}
          <datalist id={`anschluesse-${id}`}>{anschlussListe.map((a) => <option key={a.name} value={a.name}>{a.klemmen}</option>)}</datalist>
          <label>Verbinden mit
            <select value="" onChange={(e) => e.target.value && onProjekt(datenVerbinden(projekt, id, e.target.value))}>
              <option value="">– Gerät wählen –</option>
              {projekt.komponenten.filter((x) => x.id !== id && typDef(x.typ).daten).map((x) => <option key={x.id} value={x.id}>{x.id}{x.name ? ` – ${x.name}` : ''}</option>)}
            </select>
          </label>
        </>
      )}
      {def.pa && (
        <>
          <div className="eig-abschnitt">Potentialausgleich</div>
          {(projekt.potentialausgleich ?? []).filter((d) => d.von === id || d.nach === id).map((d) => {
            const anderer = d.von === id ? d.nach : d.von
            return (
              <div key={`pa-${d.von}-${d.nach}`} className="reihe daten-zeile">
                <span className="daten-ziel">⏚ {anderer}</span>
                <input value={d.querschnitt ?? ''} placeholder="Querschnitt mm²" onChange={(e) => onProjekt(paQuerschnittSetzen(projekt, d.von, d.nach, e.target.value))} />
                <button className="icon-btn" title="Potentialausgleich entfernen" onClick={() => onProjekt(paTrennen(projekt, d.von, d.nach))}>×</button>
              </div>
            )
          })}
          <datalist id={`anschluesse-${id}`}>{anschlussListe.map((a) => <option key={a.name} value={a.name}>{a.klemmen}</option>)}</datalist>
          <label>Verbinden mit
            <select value="" onChange={(e) => e.target.value && onProjekt(paVerbinden(projekt, id, e.target.value))}>
              <option value="">– Gerät wählen –</option>
              {projekt.komponenten.filter((x) => x.id !== id && typDef(x.typ).pa && !(projekt.potentialausgleich ?? []).some((d) => (d.von === id && d.nach === x.id) || (d.nach === id && d.von === x.id))).map((x) => <option key={x.id} value={x.id}>{x.id}{x.name ? ` – ${x.name}` : ''}</option>)}
            </select>
          </label>
        </>
      )}
      <button className="gefahr" onClick={() => onLoeschen(id)}>Komponente löschen</button>
    </aside>
  )
}
