import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { analysiere } from './model/analyse'
import { BEISPIEL_YAML, BEISPIEL_YAML_OHNE_SCHRANK } from './model/beispiel'
import { BEISPIEL_WANDLER_YAML } from './model/beispielWandler'
import type { Projekt } from './model/types'
import { leeresProjekt, parseYaml, toYaml, YamlFehler, yamlGistSetzen, yamlLogoSetzen } from './model/yaml'
import { NodeEditor } from './editor/NodeEditor'
import { SchrankEditor } from './editor/SchrankEditor'
import { MappenTab } from './ui/MappenTab'
import { BeschriftungTab } from './ui/BeschriftungTab'
import { ToolsTab } from './ui/ToolsTab'
import { PlanAnsicht } from './ui/PlanAnsicht'
import { YamlEditor } from './ui/YamlEditor'
import { dateiname } from './ui/export'
import { aktuelleDatei, merkeZuletzt, setzeAktuelleDatei, speicherort, zuletzt, type DateiRef } from './speicher'
import { DateiMenue } from './ui/DateiMenue'
import { Einstellungen } from './ui/Einstellungen'
import { TeilenDialog } from './ui/TeilenDialog'
import { GistListe } from './ui/GistListe'
import { type GeteilterPlan } from './teilen/link'
import { geteiltLaden, gistIdAusLink, gistLaden, gistLeseLink, gistLinkLesen, istGeteilt, istGistLink, type GistEintrag } from './teilen/gist'
import { gistMerken, gistZugangHolen, planSchluessel } from './einstellungen/gist'
import { useLogo } from './einstellungen/logo'

const SPEICHER = 'molecad.yaml'
const GESPEICHERT = 'molecad.gespeichert'
/** Früher: Logo eines geteilten Plans getrennt vom Entwurf. Heute steht es als `logo:` im YAML. */
const ALTES_PLAN_LOGO = 'molecad.planlogo'

/** Geteilter Plan mit separat mitgeschicktem Logo (alte Links und Gists): Logo ins YAML übernehmen */
function logoEinbetten(g: GeteilterPlan): GeteilterPlan {
  if (!g.logo) return g
  const p = parseYaml(g.yaml)
  return { modus: g.modus, yaml: p.logo ? g.yaml : yamlLogoSetzen(g.yaml, g.logo.daten) }
}

/** Fragment entfernen, ohne neuen Verlaufseintrag und ohne hashchange */
function linkEntfernen() {
  try { history.replaceState(null, '', location.pathname + location.search) } catch { /* egal */ }
}

function startText(): string {
  let text: string
  try {
    text = localStorage.getItem(SPEICHER) ?? BEISPIEL_YAML
  } catch {
    return BEISPIEL_YAML
  }
  // Unverändertes altes Beispiel (ohne Schrank) durch das aktuelle ersetzen, sonst gälte es als geändert
  if (text === BEISPIEL_YAML_OHNE_SCHRANK) {
    try { localStorage.setItem(SPEICHER, BEISPIEL_YAML) } catch { /* egal */ }
    text = BEISPIEL_YAML
  }
  // Umzug: ein früher getrennt gemerktes Logo des Entwurfs wandert ins YAML
  try {
    const alt = JSON.parse(localStorage.getItem(ALTES_PLAN_LOGO) ?? 'null') as { daten?: unknown } | null
    if (alt && typeof alt.daten === 'string' && !parseYaml(text).logo) {
      text = yamlLogoSetzen(text, alt.daten)
      localStorage.setItem(SPEICHER, text)
    }
    localStorage.removeItem(ALTES_PLAN_LOGO)
  } catch { /* kaputtes YAML oder Speicher gesperrt: beim nächsten Start erneut */ }
  return text
}

function sicherParsen(t: string): Projekt {
  try {
    return parseYaml(t)
  } catch {
    return parseYaml(BEISPIEL_YAML)
  }
}

type Tab = 'grafisch' | 'yaml' | 'schraenke' | 'mappen' | 'beschriftung' | 'tools'

export default function App() {
  const [yamlText, setYamlText] = useState(startText)
  const [projekt, setProjekt] = useState<Projekt>(() => sicherParsen(yamlText))
  const [fehler, setFehler] = useState<{ text: string; zeile?: number }>()
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('molecad.tab') as Tab) || 'grafisch')
  /** Im Reiter „Mappen“ gewählter Schrank */
  const [mappeWahl, setMappeWahl] = useState<number | undefined>(() => Number(localStorage.getItem('molecad.mappe')) || undefined)
  const mappeWaehlen = (nr: number) => {
    setMappeWahl(nr)
    try { localStorage.setItem('molecad.mappe', String(nr)) } catch { /* egal */ }
  }
  const [links, setLinks] = useState(() => Number(localStorage.getItem('molecad.split')) || 55)
  const [eingeklappt, setEingeklappt] = useState<'keins' | 'editor' | 'plan'>(() => (localStorage.getItem('molecad.eingeklappt') as 'keins' | 'editor' | 'plan') || 'keins')
  const klappe = (w: 'keins' | 'editor' | 'plan') => {
    setEingeklappt(w)
    try { localStorage.setItem('molecad.eingeklappt', w) } catch { /* egal */ }
  }
  const [meldungenOffen, setMeldungenOffen] = useState(true)
  const [einstellungenOffen, setEinstellungenOffen] = useState(false)
  const einstellungenZu = useCallback(() => setEinstellungenOffen(false), [])
  const [datei, setDatei] = useState<DateiRef | undefined>(aktuelleDatei)
  const [gespeichert, setGespeichert] = useState<string | null>(() => { try { return localStorage.getItem(GESPEICHERT) } catch { return null } })
  const [status, setStatus] = useState<{ text: string; fehler?: boolean }>()
  const geaendert = gespeichert === null ? yamlText !== BEISPIEL_YAML : yamlText !== gespeichert
  const eigenesLogo = useLogo()
  const [teilenOffen, setTeilenOffen] = useState(false)
  const [gistListeOffen, setGistListeOffen] = useState(false)
  /** Geteilter Plan, der nur angesehen wird; der eigene Entwurf bleibt unberührt */
  const [ansicht, setAnsicht] = useState<{ projekt: Projekt }>()
  /** Geteilter Plan zum Bearbeiten, der auf die Entscheidung wartet, was mit dem Entwurf passiert */
  const [angebot, setAngebot] = useState<GeteilterPlan>()
  const [linkLaedt, setLinkLaedt] = useState(() => istGeteilt(location.hash))
  const ansichtAnalyse = useMemo(() => (ansicht ? analysiere(ansicht.projekt) : undefined), [ansicht])

  const analyse = useMemo(() => analysiere(projekt), [projekt])
  // gewählter Schrank, sonst der erste (z. B. nach dem Löschen des gewählten)
  const mappeNr = projekt.schraenke?.some((s) => s.nr === mappeWahl) ? mappeWahl : [...(projekt.schraenke ?? [])].sort((a, b) => a.nr - b.nr)[0]?.nr

  const speichern = (t: string) => {
    try { localStorage.setItem(SPEICHER, t) } catch { /* voll/privat */ }
  }

  const vonYaml = useCallback((t: string) => {
    setYamlText(t)
    speichern(t)
    try {
      setProjekt(parseYaml(t))
      setFehler(undefined)
    } catch (e) {
      setFehler({ text: (e as Error).message, zeile: e instanceof YamlFehler ? e.zeile : undefined })
    }
  }, [])

  /** aktueller YAML-Text für Rückrufe, die nach einem Hochladen kommen */
  const yamlAktuell = useRef(yamlText)
  useEffect(() => { yamlAktuell.current = yamlText }, [yamlText])
  /** Gist-Link aus dem Teilen-Dialog ins YAML übernehmen (nur bei fehlerfreiem YAML) */
  const gistLinkSetzen = useCallback((link: string) => {
    try {
      const neu = yamlGistSetzen(yamlAktuell.current, link)
      if (neu !== yamlAktuell.current) vonYaml(neu)
    } catch { /* kaputtes YAML: nichts anfassen */ }
  }, [vonYaml])

  const vonEditor = useCallback((p: Projekt) => {
    setProjekt(p)
    const t = toYaml(p)
    setYamlText(t)
    speichern(t)
    setFehler(undefined)
  }, [])

  const tabWechsel = (t: Tab) => {
    setTab(t)
    try { localStorage.setItem('molecad.tab', t) } catch { /* egal */ }
  }

  const melde = (text: string, fehler = false) => {
    setStatus({ text, fehler })
    window.setTimeout(() => setStatus((s) => (s?.text === text ? undefined : s)), fehler ? 6000 : 2500)
  }

  /** Stand als „gespeichert“ markieren und Datei als aktuelle merken. */
  const sauber = (ref: DateiRef | undefined, text: string | null) => {
    setDatei(ref)
    setzeAktuelleDatei(ref)
    setGespeichert(text)
    try { if (text === null) localStorage.removeItem(GESPEICHERT); else localStorage.setItem(GESPEICHERT, text) } catch { /* egal */ }
    if (ref) merkeZuletzt(ref)
  }

  const verwerfenOk = (was: string) => !geaendert || confirm(`${was}? Ungespeicherte Änderungen gehen verloren.`)

  const neu = () => {
    if (!verwerfenOk('Neues leeres Projekt anlegen')) return
    const t = toYaml(leeresProjekt())
    vonYaml(t)
    sauber(undefined, t)
  }
  const beispiel = (welches?: 'wandler') => {
    if (!verwerfenOk('Beispielprojekt laden')) return
    const t = welches === 'wandler' ? BEISPIEL_WANDLER_YAML : BEISPIEL_YAML
    vonYaml(t)
    sauber(undefined, t)
  }

  const oeffnen = async (ref?: DateiRef) => {
    if (!verwerfenOk(ref ? `${ref.name} öffnen` : 'Andere Datei öffnen')) return
    try {
      const ort = speicherort(ref?.ort ?? 'lokal')
      const d = ref ? await ort.laden(ref) : await ort.oeffnen()
      if (!d) return
      vonYaml(d.text)
      sauber(d.ref, d.text)
        melde(`${d.ref.name} geöffnet`)
    } catch (e) {
      melde((e as Error).message, true)
    }
  }

  /** eigenen Gist-Plan als neuen Entwurf öffnen; erneutes Teilen aktualisiert dann dieses Gist */
  const ausGistOeffnen = async (e: GistEintrag) => {
    const z = gistZugangHolen()
    if (!verwerfenOk(`„${e.titel}“ aus GitHub Gist öffnen`)) return
    try {
      let g = logoEinbetten(await gistLaden({ id: e.id, modus: 'bearbeiten' }, z?.token))
      let p = parseYaml(g.yaml)
      // ältere Gists ohne `gist:` oder mit dem Link eines anderen Gists: Link auf dieses Gist setzen (QR-Code in der Mappe)
      if (gistIdAusLink(p.gist) !== e.id) { g = { ...g, yaml: yamlGistSetzen(g.yaml, gistLeseLink(e.id)) }; p = parseYaml(g.yaml) }
      uebernehmen(g)
      setGistListeOffen(false)
      if (z) await gistMerken(planSchluessel(z.login, p.projekt.titel || 'Unbenannter Plan'), { id: e.id, url: e.url, version: 0 })
      melde(`„${e.titel}“ aus GitHub Gist geöffnet`)
    } catch (err) {
      melde(`Gist öffnen: ${(err as Error).message}`, true)
    }
  }

  const speichernUnter = async () => {
    try {
      const ort = speicherort(datei?.ort ?? 'lokal')
      const ref = await ort.speichernUnter(datei?.name ?? dateiname(projekt.projekt.titel, 'yaml'), yamlText)
      if (!ref) return false
      sauber(ref, yamlText)
      melde(ort.zurueckschreiben ? `Gespeichert: ${ref.name}` : `${ref.name} heruntergeladen`)
      return true
    } catch (e) {
      melde((e as Error).message, true)
      return false
    }
  }

  const speichernDatei = async () => {
    if (!datei) return speichernUnter()
    try {
      const ort = speicherort(datei.ort)
      const ref = await ort.speichern(datei, yamlText)
      sauber(ref, yamlText)
      melde(ort.zurueckschreiben ? `Gespeichert: ${ref.name}` : `${ref.name} heruntergeladen`)
    } catch (e) {
      melde((e as Error).message, true)
    }
  }

  /** geteilten Plan als neuen Entwurf in den Editor übernehmen */
  const uebernehmen = (g: GeteilterPlan) => {
    setAngebot(undefined)
    setAnsicht(undefined)
    vonYaml(g.yaml)
    sauber(undefined, g.yaml)
    melde('Geteilter Plan geöffnet')
  }

  /** Teilen-Link in der Adresse auswerten (beim Start und wenn ein Link in diesen Tab eingefügt wird) */
  const linkPruefen = async () => {
    // nur die jüngste Prüfung darf den Zustand ändern (Links können schnell nacheinander kommen)
    const nr = ++linkNr.current
    const aktuell = () => nr === linkNr.current
    const hash = location.hash
    setAngebot(undefined)
    if (!istGeteilt(hash)) {
      setAnsicht(undefined)
      setLinkLaedt(false)
      return
    }
    setLinkLaedt(true)
    try {
      let g = logoEinbetten(await geteiltLaden(hash, gistZugangHolen()?.token))
      // ältere Gists ohne `gist:`: Link aus der Adresse nachtragen (QR-Code in der Mappe)
      if (istGistLink(hash) && !parseYaml(g.yaml).gist) g = { ...g, yaml: yamlGistSetzen(g.yaml, gistLeseLink(gistLinkLesen(hash).id)) }
      // vorab prüfen: ein kaputtes YAML darf weder angezeigt noch über den Entwurf geschrieben werden
      const projekt = parseYaml(g.yaml)
      if (!aktuell()) return
      if (g.modus === 'lesen') {
        // Link bleibt in der Adresse: Neu laden und Weitergeben funktionieren weiter
        setAnsicht({ projekt })
      } else {
        linkEntfernen()
        setAnsicht(undefined)
        // Entwurf nur ungefragt ersetzen, wenn dabei nichts verloren geht
        if (!aktionen.current.geaendert || aktionen.current.yamlText === g.yaml) aktionen.current.uebernehmen(g)
        else setAngebot(g)
      }
    } catch (e) {
      if (!aktuell()) return
      // Ein Gist-Link kann später wieder gehen (GitHub kurz weg, Abruflimit): in der Adresse lassen
      const gist = istGistLink(hash)
      if (!gist) linkEntfernen()
      setAnsicht(undefined)
      melde(`Geteilter Plan: ${(e as Error).message}${gist ? ' Neu laden versucht es erneut.' : ''}`, true)
    } finally {
      if (aktuell()) setLinkLaedt(false)
    }
  }
  const linkNr = useRef(0)
  /** Angebot, das gerade offen ist; nach einem langsamen Speichern nur übernehmen, wenn es noch dasselbe ist */
  const offenesAngebot = useRef<GeteilterPlan | undefined>(undefined)
  useEffect(() => { offenesAngebot.current = angebot }, [angebot])

  // Tastenkürzel und Warnung beim Verlassen
  const aktionen = useRef({ speichernDatei, speichernUnter, oeffnen, uebernehmen, geaendert, yamlText, nurLesen: !!ansicht })
  useEffect(() => { aktionen.current = { speichernDatei, speichernUnter, oeffnen, uebernehmen, geaendert, yamlText, nurLesen: !!ansicht } })
  useEffect(() => {
    const pruefen = () => void linkPruefen()
    pruefen()
    window.addEventListener('hashchange', pruefen)
    return () => window.removeEventListener('hashchange', pruefen)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Start; aktuelle Werte kommen über aktionen
  }, [])
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || aktionen.current.nurLesen) return
      const k = e.key.toLowerCase()
      if (k === 's') { e.preventDefault(); void (e.shiftKey ? aktionen.current.speichernUnter() : aktionen.current.speichernDatei()) }
      else if (k === 'o') { e.preventDefault(); void aktionen.current.oeffnen() }
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [])
  useEffect(() => {
    if (!geaendert) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [geaendert])
  useEffect(() => {
    document.title = `${geaendert ? '• ' : ''}${datei?.name ?? projekt.projekt.titel ?? 'Unbenannt'} – EMoleCAD`
  }, [geaendert, datei, projekt.projekt.titel])

  const ziehen = (e: React.PointerEvent) => {
    const start = e.clientX
    const startLinks = links
    const breite = window.innerWidth
    const move = (ev: PointerEvent) => setLinks(Math.min(80, Math.max(20, startLinks + ((ev.clientX - start) / breite) * 100)))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setLinks((l) => { localStorage.setItem('molecad.split', String(l)); return l })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const angebotDialog = angebot && (
    <div className="dialog-hintergrund">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="angebot-titel">
        <div className="dialog-kopf"><h2 id="angebot-titel">Geteilten Plan öffnen</h2></div>
        <section className="dialog-abschnitt">
          <p className="dialog-hinweis">Du hast einen Plan zum Bearbeiten bekommen. Dein aktueller Entwurf{datei ? ` (${datei.name})` : ''} hat ungespeicherte Änderungen. Was soll damit passieren?</p>
          <div className="dialog-knoepfe spalte">
            <button className="primaer" onClick={() => void speichernUnter().then((ok) => { if (ok && offenesAngebot.current === angebot) uebernehmen(angebot) })}>Entwurf erst speichern, dann öffnen…</button>
            <button onClick={() => uebernehmen(angebot)}>Entwurf verwerfen und öffnen</button>
            <button onClick={() => { setAngebot(undefined); setAnsicht({ projekt: parseYaml(angebot.yaml) }) }}>Nur ansehen</button>
            <button onClick={() => setAngebot(undefined)}>Abbrechen</button>
          </div>
        </section>
      </div>
    </div>
  )

  if (linkLaedt && !ansicht) {
    return <div className="app"><div className="link-laedt">Geteilter Plan wird geöffnet…</div></div>
  }

  if (ansicht && ansichtAnalyse) {
    const zurueck = () => { linkEntfernen(); setAnsicht(undefined) }
    return (
      <div className="app">
        <header className="kopf">
          <div className="logo">EMole<span>CAD</span></div>
          <span className="titel nur-lesen">{ansicht.projekt.projekt.titel || 'Unbenannter Plan'}</span>
          <span className="lesen-hinweis" title="Dieser Plan wurde per Link geteilt. Dein eigener Entwurf ist unverändert.">Geteilter Plan · nur lesen</span>
          <span className="spacer" />
          {status && <span className={`datei-status ${status.fehler ? 'fehler' : ''}`}>{status.text}</span>}
          <button onClick={zurueck} title="Geteilten Plan schließen und zum eigenen Entwurf wechseln">Zu meinem Entwurf</button>
        </header>
        <main className="haupt">
          <PlanAnsicht projekt={ansicht.projekt} analyse={ansichtAnalyse} />
        </main>
        {angebotDialog}
      </div>
    )
  }

  const zaehl = { fehler: 0, warnung: 0, info: 0 }
  analyse.meldungen.forEach((m) => zaehl[m.stufe]++)

  return (
    <div className="app">
      <header className="kopf">
        <div className="logo">EMole<span>CAD</span></div>
        <input
          className="titel"
          value={projekt.projekt.titel ?? ''}
          onChange={(e) => vonEditor({ ...projekt, projekt: { ...projekt.projekt, titel: e.target.value } })}
          placeholder="Projekttitel"
        />
        <span className="spacer" />
        <DateiMenue
          datei={datei}
          geaendert={geaendert}
          zuletzt={zuletzt()}
          status={status}
          onNeu={neu}
          onBeispiel={beispiel}
          onOeffnen={oeffnen}
          onAusGist={() => setGistListeOffen(true)}
          onSpeichern={speichernDatei}
          onSpeichernUnter={() => void speichernUnter()}
        />
        <button className="teilen-knopf" onClick={() => setTeilenOffen(true)} title="Plan teilen: per Link oder über GitHub Gist (nur lesen oder bearbeiten)">Teilen</button>
        <button className="einstellungen-knopf" onClick={() => setEinstellungenOffen(true)} title="Einstellungen (Logo, GitHub-Token, Kabelwerte)" aria-label="Einstellungen">⚙</button>
      </header>
      {teilenOffen && <TeilenDialog yaml={yamlText} titel={projekt.projekt.titel || datei?.name || 'Unbenannter Plan'} datei={datei?.name} planLogo={projekt.logo} eigenesLogo={eigenesLogo} onSchliessen={() => setTeilenOffen(false)} onDatei={() => void speichernUnter()} onEinstellungen={() => setEinstellungenOffen(true)} planGist={projekt.gist} onGistLink={gistLinkSetzen} />}
      {gistListeOffen && <GistListe onSchliessen={() => setGistListeOffen(false)} onOeffnen={(e) => void ausGistOeffnen(e)} onEinstellungen={() => setEinstellungenOffen(true)} />}
      {einstellungenOffen && <Einstellungen onSchliessen={einstellungenZu} />}
      {angebotDialog}
      <main className="haupt">
        {eingeklappt === 'editor' ? (
          <button className="leiste-zu" onClick={() => klappe('keins')} title="Editor einblenden"><span>Editor ▸</span></button>
        ) : (
        <section className="links" style={eingeklappt === 'plan' ? { flex: 1 } : { width: `${links}%` }}>
            <div className="tabs">
              {eingeklappt === 'plan' ? (
                <button className="einklappen" onClick={() => klappe('keins')} title="Editor wieder auf geteilte Ansicht verkleinern">◂ Zuklappen</button>
              ) : (
                <button className="einklappen" onClick={() => klappe('plan')} title="Editor aufklappen (Editor bekommt die volle Breite)">Aufklappen ▸</button>
              )}
              <button className={tab === 'grafisch' ? 'aktiv' : ''} onClick={() => tabWechsel('grafisch')}>Grafischer Editor</button>
              <button className={tab === 'schraenke' ? 'aktiv' : ''} onClick={() => tabWechsel('schraenke')} title="Zähler- und Verteilerschränke belegen">Schränke</button>
              <button className={tab === 'mappen' ? 'aktiv' : ''} onClick={() => tabWechsel('mappen')} title="Dokumentationsmappe je Schrank: Gerätelisten und Pläne">Mappen</button>
              <button className={tab === 'beschriftung' ? 'aktiv' : ''} onClick={() => tabWechsel('beschriftung')} title="Beschriftungsstreifen für die Abdeckungen (z. B. Brother P-Touch)">Beschriftungen</button>
              <button className={tab === 'tools' ? 'aktiv' : ''} onClick={() => tabWechsel('tools')} title="Freie Etiketten drucken, z. B. Schrumpfschläuche für den §14a-Kabelsatz">Tools</button>
              <button className={tab === 'yaml' ? 'aktiv' : ''} onClick={() => tabWechsel('yaml')}>YAML{fehler ? ' ⚠' : ''}</button>
              <span className="spacer" />
              <button className={`meldungen-knopf ${zaehl.fehler ? 'fehler' : zaehl.warnung ? 'warnung' : 'ok'}`} onClick={() => setMeldungenOffen((o) => !o)}>
                {zaehl.fehler || zaehl.warnung ? `${zaehl.fehler} Fehler · ${zaehl.warnung} Warnungen` : 'Keine Probleme'}
              </button>
            </div>
            <div className="tab-inhalt">
              {tab === 'grafisch' ? <NodeEditor projekt={projekt} analyse={analyse} onChange={vonEditor} />
                : tab === 'schraenke' ? <SchrankEditor projekt={projekt} onChange={vonEditor} />
                : tab === 'mappen' ? <MappenTab projekt={projekt} analyse={analyse} gewaehlt={mappeNr} onWahl={mappeWaehlen} />
                : tab === 'beschriftung' ? <BeschriftungTab projekt={projekt} analyse={analyse} />
                : tab === 'tools' ? <ToolsTab />
                  : <YamlEditor text={yamlText} onChange={vonYaml} fehler={fehler} />}
            </div>
            {meldungenOffen && analyse.meldungen.length > 0 && (
              <div className="meldungen">
                {analyse.meldungen.map((m, i) => <div key={i} className={`meldung ${m.stufe}`}>{m.text}</div>)}
              </div>
            )}
          </section>
        )}
        {eingeklappt === 'keins' && <div className="trenner" onPointerDown={ziehen} />}
        {eingeklappt === 'plan' ? (
          <button className="leiste-zu" onClick={() => klappe('keins')} title="Plan einblenden"><span>◂ Plan</span></button>
        ) : (
          <PlanAnsicht projekt={projekt} analyse={analyse} mappeNr={tab === 'mappen' ? mappeNr : undefined} aufgeklappt={eingeklappt === 'editor'} onAufklappen={() => klappe(eingeklappt === 'editor' ? 'keins' : 'editor')} />
        )}
      </main>
    </div>
  )
}
