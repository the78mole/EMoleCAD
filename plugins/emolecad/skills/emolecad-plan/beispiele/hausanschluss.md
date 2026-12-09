# Hausanschluss mit eHZ

Grundform eines deutschen Hausanschlusses: HAK, ungezählte Sammelschiene mit SPD und Vorzählerbereich (LS 6 A für SMGW und Steuerbox), SLS → eHZ → Lasttrennschalter → HLAK → ein 4-poliger FI mit Licht, Steckdosen und Herd. Mit Schrank: ein eHZ-Feld (AAR: HLAK, Lasttrennschalter; RfZ: SMGW, Steuerbox; NAR: SLS, SPD, LS) und ein Verteilerfeld.

**Wann:** Ausgangspunkt für jeden Plan mit Zählerschrank. Die Mappe (Geräteliste + Plan) entsteht aus dem Schrank automatisch.

```yaml
# Grundbeispiel 1: Hausanschluss mit eHZ, Vorzählerbereich und kleiner Verteilung (TN-C-S)
projekt:
  titel: Einfamilienhaus Grundausstattung
  ersteller: Elektro Muster
netz:
  form: TN-C-S
  spannung: 230/400 V
komponenten:
  # Netzanschluss: HAK mit NH-Sicherungen, PEN-Aufteilung an der Sammelschiene
  - { id: XD1, typ: hausanschluss, name: HAK, params: { sicherung: 63, sicherungstyp: NH00 gG, netzform: TN-C } }
  - { id: WD1, typ: sammelschiene, name: Sammelschiene ungezählt, quelle: XD1, kabel: { typ: NYY-J, querschnitt: 4x16 }, params: { nennstrom: 63, netzform: TN-C-S } }
  # Ungezählter Bereich: SPD und LS 6 A für SMGW + Steuerbox
  - { id: FA1, typ: spd, name: Überspannungsschutz, quelle: WD1, params: { spdtyp: 1+2 } }
  - { id: FC2, typ: ls, name: Vorzählerbereich, quelle: WD1, phase: L1, params: { charakteristik: B, nennstrom: 6 } }
  - { id: KE1, typ: smgw, name: Smart-Meter-Gateway, quelle: FC2 }
  - { id: KE2, typ: steuerbox, name: Steuerbox, quelle: FC2 }
  # Gezählter Bereich: SLS -> Zähler -> Lasttrennschalter -> HLAK
  - { id: FC1, typ: sls, quelle: WD1, params: { nennstrom: 50 } }
  - { id: PG1, typ: zaehler, name: Bezugszähler, quelle: FC1, params: { art: Bezug, bauform: ehz } }
  # Lasttrennschalter im AAR zwischen Zähler und HLAK (heute üblich, Pflicht bei PV/Speicher)
  - { id: QB1, typ: trennschalter, name: Lasttrennschalter, quelle: PG1, params: { nennstrom: 63 } }
  - { id: XD2, typ: hlak, quelle: QB1, params: { querschnitt: "35", nennstrom: 63 } }
  # Verteilung: ein 4-poliger FI, einphasige LS (Phase wird automatisch verteilt)
  - { id: FB1, typ: rcd, name: FI Wohnung, quelle: XD2, pole: 4, params: { nennstrom: 40, fehlerstrom: 30, rcdtyp: A } }
  - { id: FC3, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 10 } }
  - { id: EA1, typ: leuchte, name: Licht EG, quelle: FC3, kabel: { typ: NYM-J, querschnitt: "3x1,5" } }
  - { id: FC4, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 } }
  - { id: XD3, typ: steckdose, name: Steckdosen Wohnen, quelle: FC4, kabel: { typ: NYM-J, querschnitt: "3x2,5" } }
  - { id: FC5, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 } }
  - { id: XD4, typ: steckdose, name: Steckdosen Küche, quelle: FC5, kabel: { typ: NYM-J, querschnitt: "3x2,5" } }
  # Herd dreiphasig direkt am FI
  - { id: FC6, typ: ls, quelle: FB1, pole: 3, params: { charakteristik: B, nennstrom: 16 } }
  - { id: EB1, typ: verbraucher, name: Herd, quelle: FC6, pole: 3, kabel: { typ: NYM-J, querschnitt: "5x2,5" }, params: { verwendung: Herd } }
  # Potentialausgleichsschiene (keine Quelle)
  - { id: PAS1, typ: pas, params: { erder: Fundamenterder, querschnitt: 16 } }
datenverbindungen:
  - { von: KE1, nach: PG1, art: LMN }
  - { von: KE2, nach: KE1, art: CLS }
potentialausgleich:
  - { von: PAS1, nach: XD1, querschnitt: 16 }
  - { von: PAS1, nach: WD1, querschnitt: 16 }
  - { von: PAS1, nach: FA1, querschnitt: 16 }
# Zählerschrank: Feld 1 eHZ-Zählerfeld (AAR oben, Raum für Zusatzanwendungen, Zählerplatz, NAR unten), Feld 2 Verteilerfeld
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank
    felder:
      - { vorlage: ehz }
      - { vorlage: verteiler, bloecke: [{ reihen: 3, npe: oben }] }
    belegung:
      - { ort: "1:1:1", id: XD2 }
      - { ort: "1:2:1", id: QB1 }
      - { ort: "1:3:1", id: KE1 }
      - { ort: "1:3:5", id: KE2 }
      - { ort: "1:4:1", id: PG1 }
      - { ort: "1:5:1", id: FC1 }
      - { ort: "1:5:4", id: FA1 }
      - { ort: "1:5:9", id: FC2 }
      - { ort: "2:1:1", id: FB1 }
      - { ort: "2:1:5", id: FC3 }
      - { ort: "2:1:6", id: FC4 }
      - { ort: "2:1:7", id: FC5 }
      - { ort: "2:1:8", id: FC6 }
```
