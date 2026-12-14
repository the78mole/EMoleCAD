---
name: emolecad-plan
description: Create, edit and check EMoleCAD projects (YAML) - service connection, meter cabinet, PV, storage, wallbox, heat pump, circuits, cabinets, data lines and equipotential bonding - for single-line and multi-line schematics.
---

# EMoleCAD-Pläne als YAML erstellen und bearbeiten

EMoleCAD (Repo `the78mole/EMoleCAD`, Web-App unter https://the78mole.github.io/EMoleCAD/) erzeugt aus **einem** YAML-Modell einen einpoligen und einen allpoligen Schaltplan, Schrank-Frontansichten, Beschriftungsstreifen und Dokumentationsmappen. Der Node-Editor und der YAML-Reiter sind zwei Ansichten desselben Modells.

Nutze diesen Skill, wenn ein Plan neu angelegt, aus einer Beschreibung (Kundenangaben, Foto, Messkonzept) übertragen, erweitert oder geprüft werden soll. Antworte in der Sprache des Nutzers. YAML-Schlüssel, Typen und Parameter bleiben deutsch, wie sie im Modell stehen; Kommentare im YAML in der Sprache des Nutzers.

## Vorgehen

1. Passendes Grundbeispiel (Abschnitt „Grundbeispiele“) als Ausgangspunkt wählen.
2. Angaben sammeln: Netzform, Vorsicherung HAK, Zähler/Messkonzept, Erzeugung (PV, Speicher), steuerbare Verbraucher (§ 14a: Wallbox, WP), FI-Gruppen und Stromkreise, Unterverteilungen, Schrankaufbau. Fehlt etwas Wesentliches, sinnvoll annehmen und die Annahme als YAML-Kommentar (`# Annahme: …`) vermerken.
3. Komponenten als Baum über `quelle` aufbauen (Reihenfolge siehe unten), IDs nach Kennbuchstaben vergeben.
4. Datenverbindungen und Potentialausgleich ergänzen.
5. Optional `schraenke` mit Belegung.
6. Prüfen (Abschnitt „Prüfen“) und erst dann ausliefern.

Beim Ändern einer bestehenden Datei: nur die betroffenen Stellen ändern, Kommentare, IDs (`fest: true`), `editor:`-Positionen, `logo` und `schraenke`-Belegung erhalten. Wird eine ID umbenannt, alle Verweise mitziehen (`quelle`, `ersatzquelle`, `datenverbindungen`, `potentialausgleich`, `editor`, `schraenke[].belegung[].id` samt Einzelpolen wie `FC2.1`, `schraenke[].uv`).

## Dateiaufbau

```yaml
projekt:            # Schriftfeld, alles Text
  titel: Einfamilienhaus Muster
  kunde: Familie Muster
  adresse: Musterweg 1, 12345 Musterstadt
  ersteller: Elektro Maulwurf
  datum: 2026-11-15
  zeichnungsnummer: EFH-001
  revision: A
netz:
  form: TN-C-S      # TN-C-S | TN-S | TN-C | TT
  spannung: 230/400 V
komponenten: [...]  # Pflicht, Liste
datenverbindungen: [...]   # optional
potentialausgleich: [...]  # optional
schraenke: [...]           # optional
editor: { XD1: { x: 0, y: 0 } }  # optional, nur Node-Editor-Positionen; nicht von Hand erfinden
gist: https://…#gist=<id>&lesen   # optional, Link auf den geteilten Plan; QR-Code in der Mappe. Setzt die App, nicht erfinden
logo: https://…/logo.png   # optional, https oder data:image/(png|jpeg|svg+xml);base64,…
```

### Komponente

```yaml
- id: FC5            # Pflicht, eindeutig
  typ: ls            # Pflicht, siehe Typenliste
  name: Licht EG     # optional, Klartext im Plan
  quelle: FB1        # vorgeschaltete Komponente (Baum!)
  ersatzquelle: GA1  # nur lastumschalter: Eingang II
  pole: 3            # 1 | 2 | 3 | 4 (siehe Pole)
  phase: L2          # nur einphasig: L1 | L2 | L3; weglassen = automatisch verteilt
  voreilend: true    # nur 2-/4-polige Trenn-/Umschalter: N voreilend
  fest: true         # ID beim „Neu nummerieren“ nicht ändern (Zählung fährt danach fort; `fest: aussparen` überspringt sie nur)
  kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 15 }   # Zuleitung von der Quelle her
  produkt: { hersteller: Hager, artikel: MBN116 }
  params: { charakteristik: B, nennstrom: 10 }
```

Kurzform in einer Zeile ist üblich: `- { id: FC5, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 10 } }`.

**Wichtig beim YAML:** Werte mit Komma oder führender Null in Anführungszeichen (`querschnitt: "3x2,5"`, `klasse: "0,5S"`, `praefix: { nar: "0" }`). Bool-Parameter als `true`/`false`.

## Reihenfolge der Einspeisung (Nutzervorgabe)

```
HAK (hausanschluss) → Sammelschiene ungezählt (sammelschiene)
   ├─ SPD (spd)                         parallel auf der Sammelschiene
   ├─ LS 6 A → SMGW (smgw) + Steuerbox (steuerbox)   Vorzählerbereich
   └─ SLS (sls) → Zähler (zaehler) → Lasttrennschalter (trennschalter) → [Smart Meter WR] → HLAK (hlak) → Verteilung (FI, LS, …)
```

- HLAK kommt **nach** dem Zähler, nicht davor. Dazwischen sitzt heute ein Lasttrennschalter (`trennschalter`, im AAR), besonders wenn PV und/oder Speicher dahinter hängen.
- Bei Speichern sitzt meist direkt nach dem Lasttrennschalter ein Smart Meter des Speicher-/WR-Herstellers: `zaehler` mit `bauform: hutschiene` und Datenverbindung (z. B. `Modbus RTU`) zum Wechselrichter.
- Weitere Zähler (z. B. § 14a Modul 2, Unterzähler) hängen ebenfalls hinter einem SLS bzw. an der Sammelschiene; sie kommen im Plan auf ein eigenes Blatt.
- Abgänge immer nach unten: Schutzorgan oben, Endverbraucher unten.
- PV: `ls`/`sicherung` → `wechselrichter` → `pv_generator` (DC) und ggf. `speicher` (am Hybrid-WR, `hybrid: true`).
- Wallbox/WP: eigener FI (Wallbox: `rcdtyp: A EV` oder `B`) bzw. LS, `steuerbar: true` bei § 14a.
- Unterverteilung: `unterverteilung` hinter einem Schutzorgan; ihre Abgänge laufen standardmäßig auf einem eigenen Blatt (`eigenesBlatt: true`). Als eigenständiger Plan (Zuleitung aus einem nicht gezeichneten Schrank) bekommt die `unterverteilung` keine `quelle` und `eigenesBlatt: false`.
- Ersatzstrom: `lastumschalter` mit `quelle` = Netz (z. B. Zähler) und `ersatzquelle` = `ersatzstromerzeuger` (der hat keine `quelle`).

Ohne `quelle` dürfen nur sein: `hausanschluss` (Wurzel), `unterverteilung` (eigenständiger UV-Plan: genau eine, ohne HAK), `ersatzstromerzeuger`, `pas`, Klemmleisten (`klemmleiste`, `uebergabe14a`, `rj45_14a`, `rj45`). Alles andere ohne Quelle gilt als „nicht angeschlossen“.

## Typen, Kennbuchstaben und Parameter

Kennbuchstaben nach DIN EN IEC 81346-2:2019 (zweistellig). Die ID = Kennbuchstaben + laufende Nummer (`FC1`, `FC2`, …); `PAS` ist bewusst kein IEC-Code. Bei Verbrauchern hängen die Buchstaben an `verwendung`.

| typ | Bedeutung | BMK | wichtige params |
|---|---|---|---|
| hausanschluss | HAK | XD | sicherung (A), sicherungstyp (NH00 gG …), netzbetreiber, netzform |
| sammelschiene | Sammelschiene | WD | nennstrom, querschnitt (12x5), netzform (TN-C-S = PEN-Aufteilung hier) |
| sls | SLS-Schalter | FC | nennstrom |
| zaehler | Zähler | PG | art (Bezug/Zweirichtung/Erzeugung/Unterzähler), zaehlernummer, messkonzept, messart (direkt/halbindirekt), spannungspfad; Einbau: bauform (ehz/dreipunkt/hutschiene) |
| stromwandler | Wandlersatz | BE | uebersetzung (500/5 A), klasse ("0,5S"), buerde, zweck |
| hlak | Hauptleiteranschlussklemme | XD | querschnitt ("35"), nennstrom |
| spd | Überspannungsschutz | FA | spdtyp (1, 1+2, 1+2+3, 2, …) |
| rcd | FI | FB | nennstrom, fehlerstrom (mA), rcdtyp (A/F/B/A EV) |
| rcbo | FI/LS | FB | charakteristik, nennstrom, fehlerstrom, rcdtyp |
| ls | Leitungsschutzschalter | FC | charakteristik (B/C/D), nennstrom, einzeln (nur pole 3: drei 1-polige Einzel-LS) |
| sicherung | Schmelzsicherung | FC | nennstrom, bauform (D02, D01, NH00, NH1, NH2, D0-Trenner) |
| trennschalter | Lasttrennschalter | QB | nennstrom (N schaltbar: pole 2/4, voreilend) |
| lastumschalter | Netz/Ersatz-Umschalter | QB (Hand) / QA (Motor) | nennstrom, stellungen (I-0-II/I-II), antrieb, eingang1, eingang2 |
| schuetz | Schütz | QA | nennstrom, antrieb, steuerspannung |
| stromstoss / treppenlicht | Stromstoßschalter / Treppenlichtautomat | QA | nennstrom, steuerspannung (treppenlicht: zeit in min) |
| wechselrichter | PV-WR | TB | leistung (kW), modell, hybrid |
| pv_generator | PV-Generator (DC) | GC | leistung (kWp), module, strings |
| speicher | Batteriespeicher | CC | kapazitaet (kWh), leistung |
| ersatzstromerzeuger | Aggregat | GA | leistung (kVA), art, antrieb |
| wallbox | Wallbox | XD | leistung (kW), steuerbar |
| waermepumpe | Wärmepumpe | EG | leistung, steuerbar |
| verbraucher | Stromkreis allgemein | nach verwendung | verwendung (Steckdosen XD, Beleuchtung EA, Heizung/Herd EB, Motor/Antrieb MA, Lüftung GQ, Kühlgerät EC, Waschmaschine EB, Reserve XD …), leistung |
| leuchte / steckdose | Beleuchtung / Steckdosen | EA / XD | anzahl, leistung |
| schranksteckdose | Schaltschranksteckdose | XD | bauform, nennstrom |
| klingeltrafo | Klingeltrafo | TA | sekundaer, leistung (VA), kurzschlussfest, modell |
| smgw | Smart-Meter-Gateway | KE | modell |
| steuerbox | Steuerbox / RSE | KE | art (FNN-Steuerbox / Rundsteuerempfänger) |
| messumformer | Messumformer | TF | modell, eingang, ausgang, anschluesse, ort |
| fernwirk | Fernwirktechnik | KE | modell, betreiber, anschluesse, ort |
| klemmleiste | Reihen-/Prüf-/Trennklemmen | XD | art, klemmen, belegung, ort |
| uebergabe14a | §14a-Übergabeklemmleiste | XD | modell, belegung |
| rj45_14a | RJ45-Kupplung, nur § 14a-EEBus-Übergabe | XD | kategorie |
| rj45 | RJ45-Doppelbuchse, generisch (z. B. Modbus über Patchkabel) | XD | modell, verwendung, kategorie |
| unterverteilung | Unterverteilung | UC | ort, eigenesBlatt |
| pas | Potentialausgleichsschiene | PAS | erder (Fundamenterder/Ringerder/Tiefenerder/ohne), querschnitt |

Fehlende Parameter füllt die App mit Standardwerten; nur abweichende oder aussagekräftige Werte eintragen. Die maßgebliche Liste steht in `src/model/library.ts` (`BIBLIOTHEK`); bei Abweichung gilt der Code. Unbekannte Typen erzeugen eine Warnung.

## Pole und Phasen

- `pole` ohne Angabe: aus der Bibliothek bzw. der Quelle (ls/verbraucher einphasig, Schutzgeräte/Einspeisung dreiphasig).
- FI (`rcd`) und FI/LS (`rcbo`) schalten N **immer** mit: nur `pole: 2` (L+N) oder `pole: 4` (L1–L3+N). `1`/`3` werden beim Laden zu `2`/`4`.
- Trenn- und Lastumschalter: `pole: 2`/`4` = N mitgeschaltet, optional `voreilend: true`. Andere Typen können N nicht schalten.
- Einphasige Abgänge an dreiphasiger Quelle ohne `phase` werden automatisch reihum auf L1/L2/L3 verteilt (am wenigsten belegte Phase zuerst). `phase` nur setzen, wenn die Phase feststeht.
- DC-Seite (pv_generator) hat keine Phase.

## Datenverbindungen

```yaml
datenverbindungen:
  - { von: KE1, nach: PG1, art: LMN }   # SMGW–Zähler
  - { von: KE2, nach: KE1, art: CLS }   # Steuerbox–SMGW
  - { von: KE2, nach: XD5, art: Steuersignal }   # Steuerbox–Wallbox (§ 14a)
  - { von: BE1, nach: XT1, typ: wandler, art: k/l }
  - { von: TF1, nach: KE1, typ: analog, art: 4...20 mA, klemmeVon: out1, kabel: "Ölflex Classic 110 7G1,5" }
```

`typ`: `daten` (Standard, weglassen), `wandler` (Stromwandler-Sekundärkreis), `spannung` (Messspannung), `analog`. `klemmeVon`/`klemmeNach` verweisen auf Namen aus dem Parameter `anschluesse` (`"UH:17/18, I-L1:1/3, out1:20/21"`). Klemmleisten liegen im Verlauf einer Verbindung und brauchen genau zwei Verbindungen (hin und weiter). Ein Wandlerzähler (`messart: halbindirekt`) braucht eine Verbindung mit `typ: wandler`.

## Potentialausgleich

Eigene Verkabelung, nie über `quelle`:

```yaml
potentialausgleich:
  - { von: PAS1, nach: XD1, querschnitt: 16 }
  - { von: PAS1, nach: WD1, querschnitt: 16 }
  - { von: PAS1, nach: FA1, querschnitt: 16 }
  - { von: PAS1, nach: TB1, querschnitt: 6 }
```

PA-fähig sind: hausanschluss, sammelschiene, spd, wechselrichter, pv_generator, speicher, ersatzstromerzeuger, unterverteilung, pas.

## Schränke (optional)

```yaml
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank          # oder verteiler
    praefix: { nar: "0", zaehlerplatz: "0" }   # optional, Nummern wie -FC01
    felder:                      # Segmente à 250 mm, von links
      - { vorlage: ehz }         # ehz | dreipunkt | dreipunkt-2 | verteiler | leer
      - { vorlage: verteiler, apz: true, bloecke: [{ reihen: 4, npe: oben }] }
    belegung:
      - { ort: "1:5:1", id: FC1 }        # "<Segment>:<Zeile>:<Teilung>"
      - { ort: "2:1:1", id: FB1 }
      - { ort: "2:1:5", text: Reserve, breite: 2 }
      - { ort: "2:2:1", id: FC2.1 }    # Einzel-LS (params.einzeln): Pole FC2.1–FC2.3 einzeln, auch getrennt
  - nr: 2
    name: UV Obergeschoss
    art: verteiler
    te: 12                       # nur Verteiler
    uv: UC1                      # zugehörige Unterverteilung im Plan
    felder: [{ vorlage: verteiler, bloecke: [{ reihen: 3, npe: oben }] }]
```

- Zählerfeld: oben AAR (`aar: 2` Standard, `1` ältere, `0` ohne) oder statt AAR `bloecke`; optional `aufsatz: 2`; unten NAR (`nar: sammelschiene` Standard, `hutschiene`, `frei` für NH-Unterteile).
- Zeilen je Segment von oben über alle Bereiche (auch Zählerplatz) durchgezählt; Teilung = TE, in dem das Gerät beginnt (Zählerschrank 12 TE je Reihe). Dreipunktplatz: Teilung 1 = Zähler, 2 und 3 = Zählerbauch (z. B. SMGW, Steuerbox).
- `mm: 65.4` nur, wenn ein Gerät nicht im TE-Raster sitzt. Adapter für LS auf der Sammelschiene leitet die App selbst ab (nicht eintragen).
- Jedes Gerät höchstens einmal einbauen. Einbau-Eigenschaften (te, bauform, klemmenbreite …) stehen in den `params` der Komponente.
- Bei Unsicherheit über Zeilen/Teilungen die Belegung lieber weglassen; der Nutzer zieht die Geräte im Reiter „Schränke“ per Drag & Drop hinein.

## Messkonzepte

Kürzel nach VBEW 771.20 (z. B. `MK C1`) gehören in `params.messkonzept` des Zählers. Serien: A eine Erzeugungsanlage (A1 Voll-, A2 Überschusseinspeisung), B mehrere Anlagen, C mit steuerbarem Verbraucher, D Selbstversorgergemeinschaft, E eine Anlage mit Speicher, F mehrere mit Speicher. Konzept nicht raten: wenn unklar, nachfragen oder leer lassen.

## Prüfen

Im Repo-Checkout (`npm ci` einmalig):

```bash
npm run render-datei -- plan.yaml ausgabe/       # gibt Meldungen aus, schreibt einpolig.svg / allpolig.svg
npm run render-blaetter -- plan.yaml ausgabe/    # mit Folgeblättern
npm run render-schraenke -- plan.yaml ausgabe/   # Frontansichten
npm run render-mappen -- plan.yaml ausgabe/      # Dokumentationsmappen je Schrank
```

Die ausgegebene Meldungsliste muss frei von `fehler` sein; jede `warnung` begründen oder beheben (z. B. „hat keine Quelle“, „Quelle existiert nicht“, „kann den N nicht schalten“, „Klemmleiste hat 1 Verbindung“). SVG bei Bedarf in PNG umwandeln und ansehen. Ohne Repo: Datei in der Web-App in den YAML-Reiter einfügen; Fehler und Warnungen erscheinen dort.

Checkliste vor der Abgabe:
- Jede `quelle`/`ersatzquelle`/Verbindungs-ID existiert, keine doppelten IDs, kein Kreis.
- Einspeisereihenfolge HAK → Sammelschiene → SLS → Zähler → Lasttrennschalter → HLAK eingehalten; SPD und Vorzähler-LS (SMGW/Steuerbox) an der Sammelschiene.
- FI 2- oder 4-polig, Wallbox mit `A EV` oder `B`, einphasige Kreise sinnvoll verteilt.
- Kabelangaben (`typ`, `querschnitt`) bei Endstromkreisen vorhanden, Querschnitt passend zum LS.
- `params`-Schlüssel exakt wie in der Tabelle (z. B. `rcdtyp`, nicht `typ`).

## Grundbeispiele

Für den Einstieg zuerst das passende Grundbeispiel lesen und als Vorlage nehmen (alle mit Schrank, 0 Fehler, 0 Warnungen):

- [beispiele/hausanschluss.md](beispiele/hausanschluss.md) – Hausanschluss mit eHZ, SMGW, Steuerbox, Lasttrennschalter, ein FI
- [beispiele/modul2.md](beispiele/modul2.md) – § 14a Modul 2: Wärmepumpe mit eigenem Zähler
- [beispiele/pv-speicher.md](beispiele/pv-speicher.md) – PV mit Hybrid-WR, Speicher und Smart Meter
- [beispiele/unterverteilung.md](beispiele/unterverteilung.md) – Kleinverteiler als eigenständiger Plan

## Beispiele im Repo

- `src/model/beispiel.ts` – Einfamilienhaus mit PV, Speicher, Wallbox, WP
- `src/model/beispielWandler.ts` – PV-Anlage mit Wandlermessung, Messumformer, Fernwirktechnik
