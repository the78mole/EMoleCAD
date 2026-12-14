# EMoleCAD

[![CI](https://github.com/the78mole/EMoleCAD/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/the78mole/EMoleCAD/actions/workflows/ci.yml)
[![Pages](https://github.com/the78mole/EMoleCAD/actions/workflows/pages.yml/badge.svg)](https://the78mole.github.io/EMoleCAD/)
[![CodeQL](https://github.com/the78mole/EMoleCAD/actions/workflows/codeql.yml/badge.svg)](https://github.com/the78mole/EMoleCAD/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/the78mole/EMoleCAD/badge)](https://scorecard.dev/viewer/?uri=github.com/the78mole/EMoleCAD)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/16739/badge)](https://www.bestpractices.dev/projects/16739)
[![Security Policy](https://img.shields.io/badge/Security-Policy-brightgreen?logo=github)](SECURITY.md)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-blue)](LICENSE)

**Direkt im Browser starten: <https://the78mole.github.io/EMoleCAD/>** · Offline-Version als
Einzeldatei: [emolecad.html](https://the78mole.github.io/EMoleCAD/emolecad.html) (herunterladen und
in Chrome/Edge öffnen, dann wird direkt in die geöffnete Datei gespeichert).

Tool zur Erstellung von Elektro-Übersichtsplänen in einpoliger und allpoliger Darstellung.

Eine WebUI, die auf der einen Seite eine strukturierte Eingabe ermöglicht (YAML **oder** grafischer Node-Editor im Stil von Node-RED) und auf der anderen Seite daraus den Schaltplan erzeugt. Der Plan ist als PDF/SVG exportierbar und unterstützt auswählbare Blattvorlagen.

## Schnellstart

```bash
npm install
npm run dev          # Entwicklungsserver auf http://localhost:5173
npm test             # Unit-Tests (vitest)
npm run build        # statischer Build nach dist/
npm run build:single # eine einzige HTML-Datei nach dist-single/ (offline nutzbar)
```

Ohne Installation: `emolecad.html` direkt im Browser öffnen.

## Bedienung

- **Grafischer Editor**: Bausteine aus der Bibliothek links auf die Fläche ziehen (oder doppelklicken – dann hängt der neue Baustein direkt an der ausgewählten Komponente). Verbindung vom unteren Anschluss (Abgang) zum oberen Anschluss (Einspeisung) ziehen. Klick auf einen Baustein öffnet die Eigenschaften. `Entf` löscht Bausteine oder Verbindungen.
- **Schränke**: Zähler- und Verteilerschränke anlegen und belegen (siehe [Schränke](#schränke)).
- **YAML**: Dieselben Daten als Text. Änderungen werden sofort übernommen; bei Syntaxfehlern bleibt der letzte gültige Stand stehen.
- **Plan**: Umschalten einpolig/allpolig, Anordnung wählen („Einspeisung links, Spalten“ im HagerCAD-Stil mit Stromkreistabelle oder „Baum von oben“), Blattvorlage wählen (A3/A4 mit Schriftfeld, kompakt, ohne Rahmen), Export als SVG, PDF oder PDF mit beiden Plänen.
- **Neu nummerieren** (im grafischen Editor) vergibt die Kennzeichen je Kennbuchstaben (FC1, FC2, …) in Lesereihenfolge der Bausteine im Editor: Zeile für Zeile von oben nach unten, innerhalb einer Zeile von links nach rechts. Quellen und Datenverbindungen werden mit umbenannt. Komponenten mit Häkchen „ID festschreiben“ (im YAML `fest: true`, im Editor mit 🔒 markiert) behalten ihre ID; diese IDs werden auch nicht an andere vergeben. Beispiel: `FC001` festgeschrieben, die übrigen Überstromschutzgeräte zählen trotzdem ab `FC1`.
- Die Reihenfolge der Spalten im Plan folgt der Anordnung im grafischen Editor (links nach rechts); ohne Editorpositionen gilt die Reihenfolge im YAML.
- **Einstellungen** (⚙ oben rechts): Logo (PNG, JPG oder SVG) für das Schriftfeld hinterlegen oder entfernen. Es erscheint auf jedem Blatt neben dem Schriftfeld (beim kompakten Schriftfeld vor dem Titel) und in SVG- und PDF-Export; SVG-Logos bleiben im PDF vektoriell. Das Logo gilt für alle Projekte und liegt nur im Browser (IndexedDB, getrennt vom Projektentwurf), es wird nirgends hochgeladen und steht nicht im Projekt-YAML.
- Editor und Plan lassen sich über „Aufklappen“ auf die volle Breite vergrößern; der andere Bereich klappt dann zur Seite. „Zuklappen“ oder die schmale Leiste am Rand stellt die geteilte Ansicht wieder her.
- Beim Ziehen rasten Bausteine weich ein: zuerst an benachbarten Bausteinen (gleiche linke Kante oder Oberkante, mit roter Hilfslinie), sonst am Raster der automatischen Anordnung (Spalten 210 px, Zeilen 130 px). Mit gedrückter `Alt`-Taste lässt sich frei schieben.
- Im grafischen Editor laufen alle Abgänge einer Komponente über einen gemeinsamen Bus; die Leiterangabe (z. B. `L1/N/PE`) steht direkt über der angeschlossenen Komponente.

## Speichern

Menü **Datei** (oben rechts) und Knopf **Speichern**:

- **Öffnen…** (`Strg+O`), **Speichern** (`Strg+S`), **Speichern unter…** (`Strg+Umschalt+S`), **Zuletzt verwendet**.
- In Chrome, Edge und Opera wird wie bei draw.io direkt in die geöffnete Datei zurückgeschrieben (File System Access API). Die Datei bleibt auch nach einem Neuladen verbunden; der Browser fragt beim ersten Speichern ggf. noch einmal nach der Berechtigung.
- In Firefox und Safari gibt es kein direktes Zurückschreiben: Speichern lädt die YAML-Datei herunter.
- Ungespeicherte Änderungen werden mit ● neben dem Dateinamen markiert, beim Schließen des Tabs gibt es eine Warnung. Zusätzlich liegt immer ein Entwurf im Browser (localStorage), sodass nach einem Absturz nichts verloren geht.
- Speicherorte sind austauschbar (`src/speicher/`): jeder Ort implementiert `oeffnen`, `laden`, `speichern`, `speichernUnter`. Lokal ist umgesetzt; GitHub, Nextcloud (WebDAV) und Google Drive werden dort als weitere Speicherorte angehängt.

### Logo im Plan

Ein Plan kann sein eigenes Logo fürs Schriftfeld mitbringen, als letzte Zeile im YAML:

```yaml
logo: https://example.org/logos/firma.svg      # öffentliche Bilddatei
logo: data:image/png;base64,iVBORw0KGgo…       # oder eingebettete Bilddaten (PNG, JPG, SVG)
```

Es hat Vorrang vor dem Logo aus den Einstellungen und geht mit Datei, Link und Gist automatisch mit. Eingebettete Bilddaten zeigt der YAML-Editor eingeklappt als „… KB Bilddaten …“. Eine Adresse muss `https://` sein, und der Server muss das Bild für andere Seiten freigeben (CORS), sonst erscheint ein Hinweis über dem Plan und das eigene Logo bleibt stehen.

### Teilen

Knopf **Teilen** (oben rechts) öffnet einen Dialog mit zwei Reitern, nach dem Vorbild des „Code“-Menüs auf GitHub:

- **Link → Standalone**: Der Plan wird komprimiert in den Link geschrieben (hinter das `#`, das der Browser nie an einen Server schickt). Kein Konto nötig, aber der Link ist lang.
- **Dienste → GitHub Gist**: Der Plan wird als geheimes Gist unter deinem GitHub-Konto gespeichert, der Link enthält nur die Gist-ID (`#gist=<id>&lesen` bzw. `&bearbeiten`, gut 80 Zeichen). Erneutes Teilen desselben Plans (gleicher Titel) aktualisiert dasselbe Gist, GitHub hebt alte Fassungen auf; **Als neues Gist** legt ein weiteres an. Dafür einmalig in den Einstellungen (⚙) ein Token hinterlegen, das nur Gists anlegen darf (klassisch mit Recht `gist` oder feingranular mit „Gists: Lesen und Schreiben“). Das Token bleibt nur in diesem Browser. Der Empfänger braucht kein Konto, EMoleCAD lädt das Gist direkt über die GitHub-API (ohne Anmeldung ca. 60 Abrufe pro Stunde). „Geheim“ heißt nur „nicht gelistet“; zurückschreiben kann nur der Besitzer. Wiederfinden: **Datei → Aus GitHub Gist…** listet die eigenen EMoleCAD-Pläne (erkannt an der Datei `emolecad.yaml`, Titel aus der Beschreibung `EMoleCAD: <Titel>`), zuletzt geänderte oben, mit Öffnen, Link kopieren und Löschen (mit Rückfrage). Ein so geöffneter Plan aktualisiert beim erneuten Teilen dasselbe Gist.

In beiden Fällen wählbar:

- **Nur lesen**: Der Empfänger sieht nur die Planansicht mit SVG- und PDF-Export. Sein eigener Entwurf bleibt unberührt; **Zu meinem Entwurf** führt zurück. Das ist eine Ansichtsart, kein Schutz: Wer den Link hat, hat auch das YAML.
- **Bearbeiten**: Der Plan öffnet sich im Editor als neuer Entwurf. Hat der Empfänger ungespeicherte Änderungen, fragt EMoleCAD vorher (erst speichern, verwerfen, nur ansehen oder abbrechen).
- **Logo mitschicken** (optional): Steht im Plan schon ein `logo:`, geht es mit. Sonst wird das Logo aus den Einstellungen auf max. 160 px verkleinert (typisch 3 bis 10 KB) als `logo:` in den geteilten Plan geschrieben (dein Entwurf bleibt unverändert). Beim Empfänger hat es für diesen Plan Vorrang vor seinem eigenen Logo, ohne dessen Einstellung zu ändern.

Sobald es ein Gist zum Plan gibt, schreibt EMoleCAD den Link „Nur lesen“ ins YAML (vor das Logo) und lädt ihn auch im Gist mit hoch:

```yaml
gist: https://the78mole.github.io/EMoleCAD/#gist=<id>&lesen
```

Daraus wird in jeder Dokumentationsmappe ein QR-Code (siehe unten). Ein mit **Als neues Gist** angelegtes Gist ersetzt den Link; löschen lässt er sich von Hand im YAML.

Der Dialog zeigt die Linklänge; ab etwa 12 KB warnt er, weil manche Messenger und Mailprogramme lange Links kürzen, ab 64 KB empfiehlt er die Datei. Aus der Offline-Datei `molecad.html` erzeugte Links zeigen auf die öffentliche Seite.

## YAML-Format

```yaml
projekt:            # Angaben fürs Schriftfeld
  titel: Einfamilienhaus Muster
  kunde: Familie Muster
  adresse: Musterweg 1
  ersteller: Elektro Maulwurf
  datum: 2026-11-15
  zeichnungsnummer: EFH-001
  revision: A
netz:
  form: TN-C-S      # TN-C-S | TN-S | TN-C | TT
  spannung: 230/400 V
komponenten:
  - id: XD1         # wird zum BMK "-XD1"
    typ: hausanschluss
    params: { sicherung: 63, sicherungstyp: NH00 gG }   # optional netzform: TN-C (geht dem Projekt vor)
  - id: FC5
    typ: ls
    quelle: FB1     # vorgeschaltete Komponente (Baumstruktur)
    phase: L1       # bei 1-polig
    params: { charakteristik: B, nennstrom: 16 }
    produkt: { hersteller: Musterfirma, artikel: LS-B16-1P }   # verwendetes Produkt (Tabelle)
  - id: EA1
    typ: verbraucher
    name: Licht EG
    quelle: FC5
    params: { verwendung: Beleuchtung }   # bestimmt die Kennbuchstaben (EA)
    kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 12 }   # Zuleitung zu dieser Komponente
editor:             # optional: Positionen im grafischen Editor
  XD1: [0, 0]
```

Felder je Komponente: `id`, `fest` (ID festschreiben: `true` = Nummerierung fährt danach fort, `aussparen` = nur überspringen), `typ`, `name`, `quelle`, `ersatzquelle` (nur Lastumschalter: Eingang II, Ersatzversorgung; `quelle` ist Eingang I), `pole` (1|3, beim Lasttrennschalter und Lastumschalter auch 2|4 mit geschaltetem N; FI und FI/LS nur 2|4, ältere Angaben 1|3 werden beim Laden zu 2|4), `voreilend` (N-Kontakt voreilend, nur bei 2|4), `phase` (L1|L2|L3; ohne Angabe verteilt „auto“ einphasige Abgänge an dreiphasiger Zuleitung reihum auf die am wenigsten belegte Phase), `kabel`, `produkt` (`hersteller`, `artikel`), `params`.
Ohne `pole` gilt der Standard des Typs; unter einer einphasigen Zuleitung wird automatisch einphasig angeschlossen.

### Typen (Bibliothek)

| typ | Bedeutung | Kennbuchstaben | wichtige params |
|---|---|---|---|
| `hausanschluss` | HAK mit Vorsicherung | XD | sicherung, sicherungstyp, netzbetreiber |
| `hlak` | Hauptleiteranschlussklemme (Einspeisekette) | XD | querschnitt, nennstrom |
| `zaehler` | Zähler | PG | art (Bezug/Zweirichtung/Erzeugung/Unterzähler), zaehlernummer, messkonzept |
| `sls` | SLS-Schalter | FC | nennstrom |
| `trennschalter` | Lasttrennschalter | QB | nennstrom; Datenanschluss (z. B. Steuerung durch Hybrid-Wechselrichter); Polzahl 1/2/3/4, auch 4-polig voreilend (z. B. Netztrennung für Ersatzstrom) |
| `lastumschalter` | Lastumschalter Netz/Ersatzversorgung (I-0-II): Eingang I = `quelle`, Eingang II = `ersatzquelle` | QB (Hand), QA (motorisch) | nennstrom, stellungen (I-0-II / I-II), antrieb (Hand/Motor), eingang1, eingang2; Polzahl 3 oder 4 (N mitschalten), auch voreilend |
| `sicherung` | Schmelzsicherung | FC | nennstrom, bauform |
| `rcd` | FI-Schutzschalter | FB | nennstrom, fehlerstrom, rcdtyp; 4-polig (L1–L3, N, Standard) oder 2-polig (L, N), im Schrank 4 bzw. 2 TE |
| `ls` | Leitungsschutzschalter | FC | charakteristik, nennstrom, einzeln (3-polig als drei 1-polige Einzel-LS, siehe Schränke) |
| `rcbo` | FI/LS | FB | charakteristik, nennstrom, fehlerstrom, rcdtyp; 2-polig (L, N, Standard) oder 4-polig, im Schrank 2 bzw. 4 TE (kompakte Geräte über „Breite (TE)“ auf 1 TE) |
| `spd` | Überspannungsschutz | FA | spdtyp (1, 1+2, 1+2+3, 2, 2+3, 3 oder eigener Text) |
| `stromstoss` | Stromstoßschalter (z. B. Eltako ES12): Strompfad wie beim LS, Antrieb mit Impulszeichen; Tastereingänge noch nicht dargestellt | QA | nennstrom, steuerspannung |
| `treppenlicht` | Treppenlichtautomat (z. B. Eltako TLZ12): Strompfad wie beim LS, Antrieb mit Zeitglied t | QA | nennstrom, zeit (min), steuerspannung |
| `wechselrichter` | PV-Wechselrichter | TB | leistung, modell, hybrid |
| `pv_generator` | PV-Generator (DC) | GC | leistung, module, strings |
| `ersatzstromerzeuger` | Notstromaggregat / Ersatzstromerzeuger (ohne Eingang, speist z. B. Eingang II eines Lastumschalters) | GA | leistung (kVA), art (fest/mobil), antrieb |
| `speicher` | Batteriespeicher (DC, wenn unter Wechselrichter) | CC | kapazitaet, leistung |
| `wallbox` | Wallbox | XD | leistung, steuerbar |
| `waermepumpe` | Wärmepumpe | EG | leistung, steuerbar |
| `verbraucher` | Verbraucher / Stromkreis | je Verwendung: XD Steckdosen, EA Beleuchtung, EB Heizung/Herd, Backofen, Waschmaschine, Wäschetrockner, Spülmaschine, Elektrogerät, EC Kühl-/Gefriergerät, MA Motor, GQ Lüftung, XD Reserve; eigener Freitext möglich (im Projekt verwendete Texte erscheinen in der Auswahl, Kennbuchstaben dann XD) | verwendung, leistung |
| `leuchte` | Beleuchtung (Schaltzeichen Leuchte) | EA | anzahl, leistung |
| `steckdose` | Steckdosen (Schaltzeichen Steckdose) | XD | anzahl, leistung |
| `schranksteckdose` | Schaltschranksteckdose für die Hutschiene (Schaltzeichen Steckdose), im Schrank 2,5 TE | XD | bauform, nennstrom |
| `steuerbox` | Steuerbox / Rundsteuerempfänger | KE | art |
| `smgw` | Smart-Meter-Gateway | KE | modell |
| `klingeltrafo` | Klingeltransformator für die Hutschiene (z. B. 230 V auf 8/12 V), Schaltzeichen Transformator mit zwei Wicklungen (IEC 60617, zwei Kreise), im Schrank 2 TE | TA | sekundaer, leistung (VA), kurzschlussfest, modell |
| `uebergabe14a` | Übergabeklemmleiste für das Steuersignal nach § 14a EnWG im AAR (z. B. Phoenix Contact TS -14A ENWG, 6-polig); liegt wie eine Klemmleiste im Verlauf der Steuerleitung (Steuerbox → Klemmleiste → Gerät), im Schrank 2 TE | XD | modell, belegung |
| `rj45_14a` | RJ45-Doppelkupplung auf der Hutschiene als Übergabepunkt der digitalen Steuerung, im Plan „14a-EEBus“; liegt im Verlauf der EEBus-Leitung, im Schrank 2 TE | XD | kategorie |
| `rj45` | Generische RJ45-Doppelbuchse (Kupplung, z. B. Delock) im Verlauf einer beliebigen Datenleitung, etwa ein Patchkabel für Modbus RTU; kein § 14a-Übergabepunkt, im Schrank 2 TE | XD | modell, verwendung, kategorie |
| `sammelschiene` | Sammelschiene (Abgänge hängen daran) | WD | nennstrom, querschnitt |
| `unterverteilung` | Unterverteilung | UC | ort, eigenesBlatt |
| `pas` | Potentialausgleichsschiene (ohne Quelle, siehe Potentialausgleich) | PAS | erder, querschnitt |

Die Kennbuchstaben (Klasse + Unterklasse) folgen DIN EN IEC 81346-2:2019. Verbraucher werden im einpoligen Plan mit dem Schaltzeichen ihrer Verwendung nach DIN EN 60617 gezeichnet (Steckdose, Leuchte, Herd, Backofen, Kühl-/Gefriergerät, Wasch-/Spülmaschine, Wäschetrockner, Motor, Lüfter, Reserve als offenes Leitungsende, sonst Elektrogerät „E“). Neue Typen werden in `src/model/library.ts` ergänzt (Plansymbole in `src/schematic/render.ts`).

### Ungezählter Bereich (Vorzählerbereich)

Komponenten, deren `quelle` der Hausanschluss (oder ein anderes Gerät der Einspeisekette vor der Hauptverteilung) ist, werden im Plan
rechts neben der Einspeisung als paralleler Abgriff nach oben gezeichnet, z. B. Überspannungsschutz und ein LS 6 A für Steuerbox und SMGW:

```yaml
  - { id: WD1, typ: sammelschiene, quelle: XD1 }
  - { id: FA1, typ: spd,   quelle: WD1 }
  - { id: FC1, typ: sls,   quelle: WD1 }   # weiter zum Zähler PG1, danach HLAK XD2
  - { id: FC2, typ: ls,    quelle: WD1, phase: L1, params: { charakteristik: B, nennstrom: 6 } }
  - { id: KE1, typ: smgw,      quelle: FC2 }
  - { id: KE2, typ: steuerbox, quelle: FC2 }
```

Die Einspeisekette läuft über Sammelschiene, SLS, Zähler, HLAK, SLS, Trennschalter oder Sicherung weiter; an der ersten anderen Verzweigung beginnt die Sammelschiene.

Abzweige hinter dem (ersten) Zähler, etwa eine zweite HLAK mit eigener Verteilung, werden dagegen wie die
Hauptverteilung von oben nach unten aufgebaut: Je Kettengerät führt eine Steigleitung direkt neben der Einspeisekette
vom Abgriff hoch zu einer eigenen Speiseleitung oben, von der die Abgänge nach unten abgehen. Darunter folgen die
Schutzorgane, die Endverbraucher stehen immer in der untersten Zeile direkt über der Stromkreistabelle.

### Steuerleitungen

Datenverbindungen zwischen dem ungezählten Bereich (SMGW, Steuerbox) und Geräten der Verteilung (Wechselrichter,
Wallbox, Speicher, Wärmepumpe, Unterverteilung, …) laufen über einen Kanal unter den Endverbrauchern: Jede Leitung
hat dort eine eigene Spur. Endverbraucher werden von unten angefahren, Geräte mit Abgängen über eine eigene Gasse
rechts neben ihrem Teilbaum. Verbindungen innerhalb des ungezählten Bereichs und zum Zähler (LMN, CLS) bleiben kurz und direkt.

### Mehrere Zähler (z. B. § 14a Modul 2)

Zweigt vor dem Hauptzähler ein weiterer Zählerstrang ab (etwa ein eigener Zähler für steuerbare Verbraucher), kommt dieser
auf ein eigenes Blatt. Auf Blatt 1 endet der Abgang in einem Verweispfeil mit der Blattangabe der Gegenstelle, also
des Zuführungspfeils auf Blatt 2 (z. B. `S.2-D1`, daneben `-FC10`). Blatt 2 beginnt mit `von -WD1 S.1-C3`, dem Verweis
zurück auf den Abgangspfeil. Datenverbindungen und Potentialausgleich zwischen den Blättern
werden als Stich mit Verweis gezeichnet (`LMN: -KE1  S.1-B2`, das Planquadrat des Stichs auf Blatt 1). Der ungezählte Bereich mit SPD, SMGW und Steuerbox bleibt dabei auf Blatt 1 beisammen.

### Netzform an HAK und Sammelschiene

`netz.form` gilt für das ganze Projekt. Am HAK lässt sich die Netzform des Anschlusses eigens angeben (Parameter
`netzform`: TN-C, TN-S, TN-C-S, TT); sie steht dann in der Beschriftung des HAK und am Netzanschluss (z. B.
`TN-C 3/PEN ~50 Hz`). Wird der PEN erst an der Sammelschiene in N und PE aufgeteilt, bekommt die Sammelschiene
`netzform: TN-C-S`: Der HAK gilt dann als TN-C, zwischen HAK und Sammelschiene läuft nur der PEN (im einpoligen
Plan PE-Strich mit N-Punkt, im allpoligen ohne eigenen PE-Leiter), und an der Sammelschiene ist die Brücke N → PE
gezeichnet.

### Folgeblätter

Stehen auf einem Blatt mehr Stromkreise als eingestellt (Auswahl „Stromkreise/Blatt“ in der Planleiste; *auto* = 16 bei A3,
10 bei A4, unbegrenzt ohne Rahmen), geht der Plan auf einem Folgeblatt weiter. Umgebrochen wird an ganzen Teilbäumen,
üblicherweise einem FI mit seinen Stromkreisen; passt ein Teilbaum allein nicht auf ein Blatt, wird innerhalb davon
umgebrochen (z. B. zwischen den LS eines großen FI). Auf dem abgebenden Blatt endet der Abgang in einem Verweispfeil
(z. B. `S.2-C1`, daneben `-FB21 ... -FB57`) auf den Zuführungspfeil des Folgeblatts. Das Folgeblatt beginnt mit
`von -QB1 S.1-D8`, dem Verweis zurück auf den Abgangspfeil. Einpoliger und allpoliger Plan
werden gleich aufgeteilt.

### Unterverteilung auf eigenem Blatt

Die Abgänge einer Unterverteilung (`unterverteilung`) gehen standardmäßig auf einem eigenen Blatt weiter. Die UV selbst
bleibt an ihrem Platz und endet in einem Verweispfeil; nur der Teil unterhalb der UV kommt auf das neue Blatt, das mit
`von -UC1 S.1-D7` und dem Namen der UV beginnt. Geräte daneben (FI, LS) laufen auf dem aktuellen Blatt weiter. UV-Blätter
folgen hinter dem Blatt der UV und seinen Folgeblättern; verschachtelte UVs bekommen je ein eigenes Blatt. Beim Umbruch
zählt eine ausgelagerte UV nur als ein Stromkreis. Soll eine UV auf dem Blatt bleiben, im Eigenschaften-Dialog
„Abgänge auf eigenem Blatt“ abwählen bzw. im YAML:

```yaml
  - id: UC1
    typ: unterverteilung
    name: UV Garage
    quelle: FC20
    params: { ort: Garage, eigenesBlatt: false }
```

Querverweise nennen Seite und Planquadrat der Gegenstelle: `S.3-B1` heißt Blatt 3, Zeile B, Spalte 1 der Randeinteilung
(Spalten 1, 2, … oben und unten, Zeilen A, B, … links und rechts). Gegenstelle ist die Stelle, an der die Leitung auf dem
anderen Blatt weitergeht: Der Abgangspfeil verweist auf den Zuführungspfeil des Folgeblatts, dieser zurück auf den
Abgangspfeil; Stiche von Daten- und Potentialausgleichsleitungen verweisen auf den Stich derselben Verbindung. Bei der
Vorlage ohne Rahmen steht nur die Seite (`S.3`).

```yaml
  - { id: FC10, typ: sls,     quelle: WD1, params: { nennstrom: 35 } }
  - { id: PG2,  typ: zaehler, quelle: FC10, name: Zähler § 14a Modul 2 }
  - { id: FC4,  typ: ls,      quelle: PG2, pole: 3 }
datenverbindungen:
  - { von: KE1, nach: PG2, art: LMN }
```

### Informationsverbindungen

Kommunikationsleitungen stehen getrennt von der Energieversorgung in `datenverbindungen` und werden im Plan violett strichpunktiert gezeichnet:

```yaml
datenverbindungen:
  - { von: KE1, nach: PG1, art: LMN }   # SMGW – Zähler
  - { von: KE2, nach: KE1, art: CLS }   # Steuerbox – SMGW
```

Im grafischen Editor haben kommunikationsfähige Bausteine (Zähler, Lasttrennschalter, SMGW, Steuerbox, Wechselrichter, Speicher, Wallbox, Wärmepumpe) violette Anschlüsse links/rechts. Eine Verbindung von rechts nach links erzeugt eine Datenverbindung; die Art (LMN, CLS, Modbus …) lässt sich in den Eigenschaften bearbeiten. Für SMGW–Zähler und SMGW–Steuerbox wird LMN bzw. CLS vorbelegt, für Wechselrichter–Lasttrennschalter Steuersignal.

### Potentialausgleich

Die Potentialausgleichsschiene (`typ: pas`, Kürzel PAS, bewusst abweichend von IEC 81346-2) hat keine Quelle. Ihre Verbindungen stehen getrennt vom Strompfad in `potentialausgleich` und werden im Plan grün mit Querschnitt gezeichnet. Am SPD ersetzt die Verbindung das Erdungssymbol.

```yaml
komponenten:
  - { id: PAS1, typ: pas, params: { erder: Fundamenterder, querschnitt: 16 } }
potentialausgleich:
  - { von: PAS1, nach: XD1, querschnitt: 16 }   # HAK
  - { von: PAS1, nach: WD1, querschnitt: 16 }   # Sammelschiene
  - { von: PAS1, nach: FA1, querschnitt: 16 }   # Überspannungsschutz
```

Im Editor haben anschließbare Bausteine (HAK, Sammelschiene, SPD, Unterverteilung, PV-Generator, Wechselrichter, Speicher, PAS) grüne runde Anschlüsse unten links/rechts.

### Schränke

Zähler- und Verteilerschränke stehen unter `schraenke`. Ein Schrank besteht aus Feldern (Segmenten, 250 mm breit) mit Vorlagen nach VDE-AR-N 4100:2026-04. Die Belegung gehört zum Schrank, nicht zur Komponente.

```yaml
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank        # oder verteiler (dann te: 12 für TE je Reihe, z. B. 6 bei Kleinverteilern)
    felder:
      - { vorlage: ehz }       # ehz (2 Plätze), dreipunkt, dreipunkt-2, verteiler, leer; aar: 1 oder 0 (kein AAR) bzw. bloecke (Verteilerblöcke statt AAR) bei älteren Schränken, aufsatz: 2,
                               # nar: hutschiene | frei (Standard sammelschiene)
      - vorlage: verteiler
        apz: true              # APZ unten auf Höhe der Sammelschienen (2 Reihen)
        bloecke:               # von oben, je Block Reihen und N/PE-Leiste oben/unten/keine
          - { reihen: 3, npe: oben }
          - { reihen: 2, leer: true }   # leerer Block (Blindabdeckung): Reihen nur für die Höhe, nichts einbaubar
          - { reihen: 2, npe: oben }
    belegung:                  # ort = "Segment:Zeile:Teilung", als Koordinate 1-2:3:5
      - { ort: "1:4:1", id: PG1 }
      - { ort: "1:5:1", id: FC1 }
      - { ort: "1:5:12", id: FC2, adapter: true }   # LS auf den Sammelschienen (wird abgeleitet)
      - { ort: "2:3:4", id: FC9, mm: 65.4 }         # nicht im TE-Raster, z. B. direkt hinter Reihenklemmen
      - { ort: "2:5:11", breite: 2, text: Reserve }
```

- Zeilen werden je Segment von oben über alle Bereiche durchgezählt: Aufsatz, AAR (1 oder 2 Reihen), RfZ, Zählerfeld, NAR mit fünf Sammelschienen (L1–L3, N, PE; darauf SLS, SPD und LS mit Adapter) bzw. die Blöcke und das APZ im Verteilerfeld. Die N/PE-Leiste zählt nicht als Zeile, ein leerer Block zählt als eine Zeile. Ohne AAR (`aar: 0`) ist das Zählerfeld 300 mm niedriger. Ältere Schränke mit Hutschienen und N/PE-Klemmen über dem Zählerplatz bekommen statt `aar` eigene `bloecke:` wie ein Verteilerfeld (Auswahl „Verteilerblöcke“); sie nehmen die 300 mm des AAR ein (2 Reihen + N/PE) und wachsen erst ab mehr Reihen (mind. 125 mm je Reihe); Verteiler- und Leerfelder im selben Schrank richten sich nach dem höchsten Zählerfeld.
- Im Reiter **Schränke** liegen links alle einbaubaren Geräte des Plans, die noch nicht eingebaut sind. Geräte in den Schrank ziehen (oder antippen, dann den Platz antippen); sie rasten am TE-Raster oder an der Kante des Nachbargeräts ein. Zurück in die Liste ziehen baut aus. Doppelklick öffnet die Eigenschaften (Kennzeichen, Breite in TE, Zähler-Bauform, Klemmleisten mit Endklemmen und Abdeckplatten).
- **NAR-Ausführung** je Zählerfeld (`nar`, im Reiter Schränke als Auswahl): `sammelschiene` (Standard, fünf Schienen), `hutschiene` (gleich hohes Feld mit einer Hutschiene mittig, darauf jedes Hutschienengerät ohne Adapter, z. B. SLS und SPD) oder `frei` (keine Tragschiene, Geräte frei auf der Montageplatte, üblicherweise NH-Sicherungsunterteile mit PEN-/TN-C-S-Klemme). NH-Sicherungen sind Schmelzsicherungen mit Bauform `NH00`, `NH1` oder `NH2` (Breite 2 TE je Pol) und dürfen auch direkt auf die Sammelschienen. In der Schrankansicht mit Abdeckungen hat der freie NAR eine geschlossene Abdeckung mit Sichtfenster über den NH-Sicherungen und keinen Beschriftungsstreifen.
- Zählerplätze: Ein Dreipunkt-Platz hat Teilung 1 für den Zähler und 2, 3 für den **Zählerbauch** (kurze Hutschiene darunter, z. B. SMGW oder Steuerbox), Koordinate z. B. `1-2:3:2`. Bauch und freie Zählerplätze nehmen jedes Gerät auf, das in die Breite passt (z. B. einen Rundsteuerempfänger), auch ohne Zähler; Zähler mit Bauform eHZ/Dreipunkt bleiben auf ihren Zählerplatz beschränkt.
- **Einzel-LS:** Ein dreiphasiger Verbraucher (z. B. E-Herd an 5G2,5) hängt oft an drei einzelnen 1-poligen LS statt an einem 3-poligen. Dafür bleibt der LS im Plan ein Abgang mit `pole: 3` und bekommt `params: { einzeln: true }` (Eigenschaften: „Als Einzel-LS je Pol“). Im Allpolig-Plan fehlt dann die Wirkverbindung und jeder Pol trägt sein Kennzeichen `-FC2.1` bis `-FC2.3`, im Einpolig-Plan steht „3× B16 1-polig“. Im Schrank erscheinen die Pole als eigene Geräte `FC2.1` (L1), `FC2.2` (L2), `FC2.3` (L3) mit je 1 TE und werden einzeln eingebaut, auch an getrennten Plätzen (`- { ort: "2:3:1", id: FC2.1 }`). Gerätebeschriftung, Streifen und Mappe führen jeden Pol mit „Herd L1“ usw.; Umbenennen, Löschen und Neu nummerieren nehmen die Pole mit. Gewarnt wird, wenn nur ein Teil der Pole oder der LS als Ganzes eingebaut ist, oder wenn `einzeln` an einem nicht 3-poligen LS steht.
- Segmente lassen sich am Griff ⠿ umsortieren; Änderungen an Feldern nehmen die Belegung mit, was nicht mehr passt, kommt zurück in die Liste.
- **Neu nummerieren (Einbaureihenfolge)** vergibt die Kennzeichen in der Reihenfolge Schrank → Segment → Zeile → von links; nicht eingebaute Geräte folgen wie im grafischen Editor. Ein festgeschriebenes Kennzeichen (Doppelklick → „Kennzeichen festschreiben“, im YAML `fest: true`) bleibt stehen und die Zählung fährt danach fort: Ist der erste LS der zweiten Reihe fest `FC101`, wird der nächste `FC102`. So bleiben Nummern für Reserveplätze weiter oben frei. Mit der Auswahl „nur aussparen“ daneben (im YAML `fest: aussparen`) bleibt das Kennzeichen ebenfalls stehen, die übrigen zählen aber normal weiter: Ist ein LS fest `FC100` (z. B. für den Wechselrichter), beginnen die anderen trotzdem bei `FC1`. Ein festes Kennzeichen wird nie doppelt vergeben, die Zählung überspringt es.
- **Präfix für Sammelschiene und Zählerplätze:** Geräte auf der Sammelschiene (NAR) und im APZ sowie Geräte im Zählerbauch und auf freien Zählerplätzen werden getrennt gezählt und bekommen ein Präfix vor die Nummer, Standard `0`: SLS `-FC01`, SPD `-FA01`, SMGW im Bauch `-KE01`. Die Kennbuchstaben nach IEC 81346-2 bleiben unverändert, die Zähler selbst behalten `-PG1`, `-PG2`, und das Verteilerfeld zählt wie bisher ab `FC1`. Einstellbar am Zählerschrank („Präfix Sammelschiene“, „Präfix Zählerplätze“, bis 3 Ziffern, leer = ohne), im YAML `praefix: { nar: "0", zaehlerplatz: "0" }`. Das gilt auch für „Neu nummerieren“ im grafischen Editor.
- Im Plan bekommen eingebaute Geräte einen Strichpunkt-Rahmen mit dem Schrank als Ort, z. B. „+1 Zählerschrank“, auch die Einspeisekette. Liegen Geräte verschiedener Schränke nebeneinander, entsteht je zusammenhängender Gruppe ein eigener Rahmen. Ein Parameter `ort` an der Komponente hat Vorrang.
- Einbau-Eigenschaften stehen in `params` der Komponente: `te` (Breite), `bauform` (Zähler: `ehz`, `dreipunkt`, `hutschiene`), bei Klemmleisten `klemmenbreite`, `endklemmen`, `endklemmeBreite`, `abdeckplatten`, `abdeckplattenAn` (z. B. `"3 6 9"`), `abdeckplatteDicke`.
- In der Planansicht hängt **Schränke** je belegtem Schrank weitere Blätter an, auch im PDF: die Frontansicht im üblichen Maßstab (1:5, 1:10 …, passend zur Blattvorlage) mit Zeilennummern, Kennzeichen und Kurzangabe, danach die **Beschriftungsstreifen** je belegter Reihe im Maßstab 1:1 (Höhe 12 mm, Striche im TE-Raster 18 mm, Geräte 17,5 mm breit, Etikettengrenzen an den Gerätekanten). Zu breite Reihen werden an ganzen TE geteilt. Beim Drucken „Tatsächliche Größe“ wählen. `npm run render-schraenke -- projekt.yaml ordner [a3|a4]` erzeugt die Blätter als SVG.

### Dokumentationsmappen

Im Reiter **Mappen** gibt es je Schrank eine Dokumentationsmappe; rechts steht ihre Vorschau, darüber der PDF-Export (gewählte Mappe, beide Pläne, oder **Alle Mappen als PDF**, je Schrank eine Datei).

- Steht im YAML ein `gist:` (geteilter Plan), beginnt Blatt 1 mit **Plan online**: rechts ein QR-Code (30 mm) und darunter, genauso breit, der Knopf **Shared Link**. Code und Knopf sind auch im PDF klickbar; links stehen ein kurzer Hinweis und die Adresse zum Abtippen.
- Blatt 1 (DIN A4 hoch): die **bedienbaren Geräte im Verteilerfeld**, je Zeile im Schrank gruppiert (`Reihe 1-2:3 · Block 1`) und darin von links nach rechts, mit Lage (`TE 5`), BMK, Gerät, Kenndaten, Stromkreis bzw. Bezeichnung und vorgeschaltetem FI. Bedienbar ist ein Gerätetyp, wenn er in der Bibliothek `bedienbar` hat (derzeit LS, FI, FI/LS, SLS, Lasttrennschalter, Lastumschalter, Schmelzsicherung, Stromstoßschalter, Treppenlichtautomat).
- Beim Zählerschrank darunter (bei Bedarf auf weiteren Blättern) **alle Geräte im Zählerfeld**, ebenso gruppiert (AAR, RfZ, Zählerplätze, Sammelschienen, APZ, Aufsatz).
- Danach die Pläne: Der **Zählerschrank** bekommt den ganzen Plan, ein **Verteiler** nur den Teil ab seiner Unterverteilung samt untergeordneten Verteilungen. Die Unterverteilung wird am Verteiler gewählt (Reiter Schränke, im YAML `uv: UC1`); sie steht in den Mappen immer auf einem eigenen Blatt.
- Querverweise auf Blätter außerhalb der Mappe nennen den Schrank und das Blatt in dessen Mappe, z. B. „von -UC1 +1 S.2-D3“.
- Die Mappen nutzen Blattvorlage, Stromkreise je Blatt, Tabelle und Farbe aus der Planansicht, immer mit der Anordnung „Einspeisung links“.

### Beschriftungen (P-Touch)

Der Reiter **Beschriftungen** zeigt je Schrank alle Streifen, die unter die Geräte auf die Abdeckungen geklebt werden, gedacht für ein Beschriftungsgerät wie den Brother P-Touch. Je belegter Reihe ein Streifen im Maßstab 1:1 mit den **Geräte-IDs** an der Einbaulage.

- Einstellbar: Bandbreite (TZe 6/9/12/18 mm), Bandfarbe, Rand des Druckers (0/4/12/25 mm), Trennstriche, und ob auch AAR, RfZ, NAR und Aufsatz beschriftet werden (sonst nur das Verteilerfeld).
- **Leere TE**: mitdrucken, nur die leeren Enden weglassen, oder gar nicht drucken (jede Gruppe direkt nebeneinander sitzender Geräte wird ein eigenes Stück).
- **Je Schrank ein Band mit Halbschnitten**: alle Abschnitte eines Schranks hintereinander auf einem Band, Halbschnitte dazwischen.
- **Ansicht „Schrank mit Abdeckungen“**: der Schrank von vorne mit Abdeckungen, Geräten in den Ausschnitten und den Streifen darunter; Geräte im Zählerbauch (z. B. SMGW, Steuerbox) schauen wie Hutschienengeräte durch einen Ausschnitt.
- **Alle als PNG (ZIP)**: je Band bzw. Abschnitt ein Bild des bedruckbaren Bereichs mit 360 dpi zum Einfügen in den P-touch Editor; mit Halbschnitt in Druckreihenfolge nummeriert.
- **Print**: Direktdruck auf einen Brother P-touch mit 128-Punkt-Kopf (PT-E560BT, PT-E310BT, PT-E550W, PT-P750W, PT-P710BT), siehe unten.

### Direktdruck auf den P-touch

Die Leiste **P-touch** in den Reitern Beschriftungen und Tools verbindet den Drucker direkt aus dem Browser (nur Chrome oder Edge):

- **Bluetooth verbinden**: über Web Serial und das Bluetooth-Profil SPP. Den Drucker vorher einmal im Betriebssystem koppeln. Der PT-E560BT kann nur Bluetooth Classic, kein BLE, daher nicht über Web Bluetooth.
- **USB verbinden**: über WebUSB. Unter Windows belegt der installierte Brother-Treiber die Schnittstelle (ggf. WinUSB per Zadig zuweisen), unter Linux braucht es eine udev-Regel für die Rechte und ggf. das Entladen von `usblp`.
- Vor dem Druck wird das eingelegte Band abgefragt; passt es nicht zur Auswahl, wird nicht gedruckt.
- **Kettendruck** (Standard): das letzte Etikett bleibt im Gerät und wird erst beim nächsten Druck abgeschnitten, das spart rund 25 mm Vorlauf je Auftrag. **Vorschub & Schnitt** gibt es aus.
- Mit „je Schrank ein Band mit Halbschnitten“ wird jeder Abschnitt eine Seite mit Halbschnitt dazwischen und Vollschnitt am Ende.

### Tools

Der Reiter **Tools** druckt freie Etiketten am Stück, z. B. Schrumpfschläuche für den §14a-Kabelsatz (Vorlagen: §14a-Kabelsatz mit U<sub>NSM</sub>, 60 %, 30 %, 0 %, U<sub>StVE</sub>, StVE; Leiter L1, L2, L3, N, PE; Leiter L, N, PE). Je Zeile ein Etikett, `U_NSM` setzt NSM tiefgestellt. Wählbar sind Band (TZe 3,5–24 mm, HSe 2:1 und 3:1, oder „vom Drucker“), Schrifthöhe, Etikettlänge (nach Text oder fest), Anzahl der Sätze und kleine Schneidmarken oben und unten zwischen den Etiketten zum Trennen mit der Schere. Die Vorschau zeigt genau die gedruckten Punkte (180 dpi). Die Druckbereiche für Schrumpfschlauch 3:1 sind Richtwerte.

## Claude-Skill

Im Repo liegt ein Skill für [Claude](https://claude.ai), mit dem Claude EMoleCAD-Pläne als YAML
anlegen, ändern und prüfen kann (Typen, Kennbuchstaben, Einspeisereihenfolge, Schränke,
Datenleitungen, Potentialausgleich). Er liegt unter
[`plugins/emolecad/skills/emolecad-plan/SKILL.md`](plugins/emolecad/skills/emolecad-plan/SKILL.md).

**Claude Code:** Das Repo ist zugleich ein Plugin-Marketplace. In einer Claude-Code-Sitzung:

```text
/plugin marketplace add the78mole/EMoleCAD
/plugin install emolecad@emolecad
```

Der Skill heißt dann `/emolecad:emolecad-plan` und wird auch von selbst genutzt, wenn es um
EMoleCAD-Pläne geht. Updates holt `/plugin marketplace update emolecad`.

**claude.ai / Claude-App:** Den Ordner `plugins/emolecad/skills/emolecad-plan` als ZIP packen und
unter *Einstellungen → Fähigkeiten (Skills)* hochladen.

## Architektur

```
src/model/      Datenmodell, YAML-Ein-/Ausgabe, Analyse (Baum, Leiter, Prüfungen), Bibliothek
src/schematic/  SVG-Generator einpolig/allpolig (render.ts) und Blattvorlagen mit Schriftfeld (blatt.ts)
src/editor/     Node-Editor (React Flow): Bibliothek, Bausteine, Eigenschaften
src/speicher/   Speicherorte (lokal; Schnittstelle für GitHub, Nextcloud, Google Drive)
src/ui/         Datei-Menü, YAML-Editor (CodeMirror), Planansicht, PDF/SVG-Export (jsPDF + svg2pdf.js)
```

Ein gemeinsames Datenmodell ist die einzige Wahrheit; YAML und Node-Editor sind zwei Ansichten darauf. Die Prüfung meldet u. a. fehlende Quellen, Kreise, doppelte IDs, Phasenkonflikte und Schieflast > 4,6 kVA.

## Lizenz und Mitwirken

EMoleCAD steht unter der [MIT-Lizenz](LICENSE). Beiträge sind willkommen, siehe
[CONTRIBUTING.md](CONTRIBUTING.md) und [Verhaltenskodex](CODE_OF_CONDUCT.md). Sicherheitslücken
bitte vertraulich melden, siehe [SECURITY.md](SECURITY.md).

EMoleCAD ist ein Hilfsmittel zum Zeichnen. Die erzeugten Pläne ersetzen keine Planung und Prüfung
durch eine Elektrofachkraft und keine Abstimmung mit dem Netzbetreiber.
