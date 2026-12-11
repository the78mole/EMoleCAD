/** Leiterbezeichnungen */
export type Leiter = 'L1' | 'L2' | 'L3' | 'N' | 'PE'
export type Phase = 'L1' | 'L2' | 'L3'
export type Netzform = 'TN-C-S' | 'TN-S' | 'TN-C' | 'TT'
export const NETZFORMEN: Netzform[] = ['TN-C-S', 'TN-S', 'TN-C', 'TT']

export type ParamWert = string | number | boolean

export interface Produkt {
  hersteller?: string
  artikel?: string
}

export interface Kabel {
  typ?: string
  querschnitt?: string
  laenge?: number
}

/** Ein Betriebsmittel im Projekt. Die Topologie ist ein Baum: jede Komponente hat höchstens eine `quelle`
 * (vorgeschaltete Komponente); ohne Quelle sind Hausanschluss, Ersatzstromerzeuger, PAS und Klemmleisten.
 * Lastumschalter haben zusätzlich eine `ersatzquelle` (Eingang II), eine Kante außerhalb des Baums. */
export interface Komponente {
  id: string
  /** ID festgeschrieben: „Neu nummerieren“ lässt sie unverändert. `true`: in Einbaureihenfolge setzt die Zählung
   *  danach mit der nächsten Nummer fort (FC101 → FC102). `'aussparen'`: die Nummer wird nur übersprungen,
   *  die übrigen zählen unbeeinflusst weiter (FC100 fest, die anderen FC1, FC2 …). */
  fest?: boolean | 'aussparen'
  typ: string
  name?: string
  quelle?: string
  /** Zweite Einspeisung eines Lastumschalters (Eingang II, Ersatzversorgung). `quelle` ist dann Eingang I (Netz).
   *  Der Baum bleibt über `quelle` bestehen; die Ersatzversorgung ist eine zusätzliche Kante. */
  ersatzquelle?: string
  /** 1 = einphasig, 3 = dreiphasig. Wird ohne Angabe aus Bibliothek bzw. Quelle abgeleitet.
   * Schaltgeräte mit schaltbarem N (Lasttrennschalter): 2 = L+N, 4 = L1–L3+N. */
  pole?: 1 | 2 | 3 | 4
  /** Bei 2-/4-polig: N-Kontakt voreilend (schließt vor den Außenleitern, öffnet nach ihnen) */
  voreilend?: boolean
  /** Phase bei einphasigen Komponenten */
  phase?: Phase
  kabel?: Kabel
  /** Verwendetes Produkt */
  produkt?: Produkt
  params?: Record<string, ParamWert>
}

export interface ProjektInfo {
  titel?: string
  kunde?: string
  adresse?: string
  ersteller?: string
  datum?: string
  zeichnungsnummer?: string
  revision?: string
}

/** Informations-/Kommunikationsverbindung (z.B. SMGW–Zähler über LMN) */
export interface Datenverbindung {
  von: string
  nach: string
  art?: string
  /** Leitungsart: Daten-/Steuerleitung (Standard), Wandler-Messleitung (Sekundärkreis eines
   *  Stromwandlers) oder Analogsignal (z. B. 4...20 mA zur Fernwirktechnik) */
  typ?: Leitungstyp
  /** Kabel dieser Verbindung, z. B. "Ölflex Classic 110 7G1,5" (wird an der Leitung angeschrieben) */
  kabel?: string
  /** Anschlussklemmen am Gerät `von` bzw. `nach`, z. B. "1/3" oder "out1" (siehe Parameter `anschluesse`) */
  klemmeVon?: string
  klemmeNach?: string
}

/** daten: Daten-/Steuerleitung, wandler: Stromwandler-Sekundärkreis (k/l), spannung: Messspannung
 *  (Spannungspfad eines Zählers/Messumformers), analog: Analogsignal (z. B. 4...20 mA) */
export type Leitungstyp = 'daten' | 'wandler' | 'spannung' | 'analog'
export const LEITUNGSTYPEN: Leitungstyp[] = ['daten', 'wandler', 'spannung', 'analog']
export const LEITUNGSTYP_NAME: Record<Leitungstyp, string> = { daten: 'Daten/Steuerung', wandler: 'Wandler-Messleitung', spannung: 'Messspannung', analog: 'Analogsignal' }

/** Potentialausgleichsverbindung (z.B. PAS–HAK), getrennt von den Stromleitungen */
export interface PaVerbindung {
  von: string
  nach: string
  /** Leiterquerschnitt, z.B. "16" (mm²) */
  querschnitt?: string
}

export interface Projekt {
  projekt: ProjektInfo
  netz: { form: Netzform; spannung?: string }
  komponenten: Komponente[]
  datenverbindungen?: Datenverbindung[]
  potentialausgleich?: PaVerbindung[]
  /** Positionen im Node-Editor, rein visuell */
  editor?: Record<string, { x: number; y: number }>
  /** Logo im Schriftfeld: Bild als data:-URL (PNG, JPG, SVG, Base64) oder https-Adresse einer Bilddatei.
   *  Hat Vorrang vor dem Logo aus den Einstellungen. */
  logo?: string
  /** Link auf den als GitHub Gist geteilten Plan (nur lesen), z. B. https://the78mole.github.io/EMoleCAD/#gist=<id>&lesen.
   *  Steht in der Dokumentationsmappe als QR-Code mit klickbarem Link. */
  gist?: string
  /** Zähler- und Verteilerschränke mit Belegung (Frontansicht, Beschriftung) */
  schraenke?: Schrank[]
}

/** Schrank: Zählerschrank (Zählerfelder mit AAR/NAR, Verteilerfelder) oder reiner Verteiler */
export type SchrankArt = 'zaehlerschrank' | 'verteiler'
export const SCHRANK_ARTEN: SchrankArt[] = ['zaehlerschrank', 'verteiler']
/** Vorlage eines Felds (Segment, 250 mm breit) */
export type FeldVorlage = 'ehz' | 'dreipunkt' | 'dreipunkt-2' | 'verteiler' | 'leer'
export const FELD_VORLAGEN: FeldVorlage[] = ['ehz', 'dreipunkt', 'dreipunkt-2', 'verteiler', 'leer']
export type NpeLage = 'oben' | 'unten' | 'keine'
/** Ausführung des netzseitigen Anschlussraums (NAR) */
export type NarArt = 'sammelschiene' | 'hutschiene' | 'frei'
export const NAR_ARTEN: NarArt[] = ['sammelschiene', 'hutschiene', 'frei']

/** Block im Verteilerfeld bzw. über dem Zählerplatz eines Zählerfelds (statt AAR): Reihen (Hutschienen) mit optionaler N/PE-Klemmleiste (zählt nicht als Zeile) */
export interface Block {
  reihen: number
  npe: NpeLage
  /** Leerer Block (Blindabdeckung): Reihenzahl bestimmt nur die Höhe, keine Hutschienen, nichts einbaubar */
  leer?: boolean
}

export interface Feld {
  vorlage: FeldVorlage
  /** Reihen im anlagenseitigen Anschlussraum (Zählerfelder), Standard 2; ältere Schränke 1 oder 0 (kein AAR) */
  aar?: 0 | 1 | 2
  /** Aufsatzfeld mit 2 Reihen über dem Feld (VDE-AR-N 4100:2026-04) */
  aufsatz?: boolean
  /** NAR der Zählerfelder: Sammelschienen (Standard), eine Hutschiene mittig oder frei (z. B. NH-Sicherungsunterteile) */
  nar?: NarArt
  /** Verteilerfeld im Zählerschrank: Raum für APZ unten auf Höhe der Sammelschienen (2 Reihen) */
  apz?: boolean
  /** Verteilerfeld: Blöcke von oben nach unten. Zählerfeld: Verteilerblöcke statt AAR über dem Zählerplatz (ältere Schränke) */
  bloecke?: Block[]
}

/** Platz im Schrank: Gerät (id) oder freie Beschriftung (text + breite) */
export interface Belegung {
  /** "<Segment>:<Zeile>:<Teilung>" (die Schranknummer steht am Schrank) */
  ort: string
  id?: string
  text?: string
  /** Breite in TE (nur freie Beschriftung) */
  breite?: number
  /** Lage in mm ab Reihenanfang, wenn das Gerät nicht im TE-Raster sitzt (z. B. hinter Reihenklemmen) */
  mm?: number
}

export interface Schrank {
  nr: number
  name?: string
  art: SchrankArt
  /** Teilungseinheiten je Reihe (nur Verteiler, Standard 12) */
  te?: number
  felder: Feld[]
  belegung?: Belegung[]
  /** Präfix in der Nummer beim Neu nummerieren (z. B. "0" → -FC01): Sammelschiene/APZ und
   *  Zählerplätze (Bauch, freie Plätze; Zähler selbst behalten PG1, PG2 …). Standard "0", "" = ohne. */
  praefix?: SchrankPraefix
  /** Verteiler: zugehörige Unterverteilung im Plan (Komponenten-ID); ihr Teil des Plans kommt in die Mappe */
  uv?: string
}

export interface SchrankPraefix { nar?: string; zaehlerplatz?: string }
