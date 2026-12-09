# § 14a Modul 2 (Wärmepumpe mit eigenem Zähler)

Zusätzlich zum Haushaltszähler ein zweiter SLS mit Zähler für die steuerbare Wärmepumpe. Der Zweig landet automatisch auf Blatt 2 mit Querverweisen. Das SMGW liest beide Zähler (LMN), die Steuerbox steuert die WP. Schrank mit zwei eHZ-Feldern, das zweite mit SLS, Modul-2-Zähler und dem LS der WP im AAR.

**Wann:** Für Wärmepumpe oder Wallbox nach § 14a EnWG mit getrennter Messung (Modul 2).

```yaml
# Grundbeispiel 2: Zweiter Zähler für steuerbare Verbraucher (§ 14a EnWG, Modul 2)
# Der Zweig hinter FC10/PG2 kommt automatisch auf ein eigenes Blatt (mit Querverweisen).
projekt:
  titel: Wärmepumpe mit eigenem Zähler (§ 14a Modul 2)
netz:
  form: TN-C-S
  spannung: 230/400 V
komponenten:
  - { id: XD1, typ: hausanschluss, name: HAK, params: { sicherung: 63, sicherungstyp: NH00 gG } }
  - { id: WD1, typ: sammelschiene, name: Sammelschiene ungezählt, quelle: XD1, params: { nennstrom: 63 } }
  - { id: FA1, typ: spd, quelle: WD1, params: { spdtyp: 1+2 } }
  - { id: FC2, typ: ls, quelle: WD1, phase: L1, params: { charakteristik: B, nennstrom: 6 } }
  - { id: KE1, typ: smgw, quelle: FC2 }
  - { id: KE2, typ: steuerbox, quelle: FC2 }
  # Haushaltsstrom
  - { id: FC1, typ: sls, quelle: WD1, params: { nennstrom: 50 } }
  - { id: PG1, typ: zaehler, name: Haushalt, quelle: FC1, params: { art: Bezug } }
  # Lasttrennschalter im AAR zwischen Zähler und HLAK (heute üblich, Pflicht bei PV/Speicher)
  - { id: QB1, typ: trennschalter, name: Lasttrennschalter, quelle: PG1, params: { nennstrom: 63 } }
  - { id: XD2, typ: hlak, quelle: QB1 }
  - { id: FB1, typ: rcd, quelle: XD2, pole: 4, params: { nennstrom: 40, fehlerstrom: 30, rcdtyp: A } }
  - { id: FC3, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 } }
  - { id: XD3, typ: steckdose, name: Steckdosen, quelle: FC3, kabel: { typ: NYM-J, querschnitt: "3x2,5" } }
  # Steuerbare Verbrauchseinrichtung: eigener SLS + Zähler, Steuerung über die Steuerbox
  - { id: FC10, typ: sls, quelle: WD1, params: { nennstrom: 35 } }
  - { id: PG2, typ: zaehler, name: Zähler § 14a Modul 2, quelle: FC10, params: { art: Bezug } }
  - { id: FC11, typ: ls, quelle: PG2, pole: 3, params: { charakteristik: C, nennstrom: 16 } }
  - { id: EG1, typ: waermepumpe, name: Wärmepumpe, quelle: FC11, kabel: { typ: NYM-J, querschnitt: "5x2,5" }, params: { leistung: 4, steuerbar: true } }
  - { id: PAS1, typ: pas }
datenverbindungen:
  - { von: KE1, nach: PG1, art: LMN }
  - { von: KE1, nach: PG2, art: LMN }
  - { von: KE2, nach: KE1, art: CLS }
  - { von: KE2, nach: EG1, art: Steuersignal }
potentialausgleich:
  - { von: PAS1, nach: XD1, querschnitt: 16 }
  - { von: PAS1, nach: FA1, querschnitt: 16 }
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank
    felder:
      - { vorlage: ehz }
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
      - { ort: "2:2:1", id: FC11 }
      - { ort: "2:4:1", id: PG2 }
      - { ort: "2:5:1", id: FC10 }
      - { ort: "3:1:1", id: FB1 }
      - { ort: "3:1:5", id: FC3 }
```
