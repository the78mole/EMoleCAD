# PV mit Speicher

Zweirichtungszähler → Lasttrennschalter → Smart Meter des WR-/Speicherherstellers (Hutschiene, Modbus zum WR) → HLAK. Hybrid-Wechselrichter am 3-poligen LS mit PV-Generator (DC) und Batteriespeicher, Potentialausgleich an WR und Generator. Lasttrennschalter und Smart Meter sitzen im Schrank nebeneinander im AAR.

**Wann:** Für Überschusseinspeisung mit Speicher. Das Messkonzept nur eintragen, wenn es feststeht.

```yaml
# Grundbeispiel 3: PV mit Hybrid-Wechselrichter, Speicher und Zweirichtungszähler (Überschusseinspeisung)
projekt:
  titel: PV-Anlage mit Speicher
netz:
  form: TN-C-S
  spannung: 230/400 V
komponenten:
  - { id: XD1, typ: hausanschluss, name: HAK, params: { sicherung: 63, sicherungstyp: NH00 gG } }
  - { id: WD1, typ: sammelschiene, quelle: XD1, params: { nennstrom: 63 } }
  - { id: FA1, typ: spd, quelle: WD1, params: { spdtyp: 1+2 } }
  - { id: FC2, typ: ls, quelle: WD1, phase: L1, params: { charakteristik: B, nennstrom: 6 } }
  - { id: KE1, typ: smgw, quelle: FC2 }
  - { id: FC1, typ: sls, quelle: WD1, params: { nennstrom: 50 } }
  # Zweirichtungszähler; Messkonzept nur eintragen, wenn es feststeht
  - { id: PG1, typ: zaehler, name: Zweirichtungszähler, quelle: FC1, params: { art: Zweirichtung } }
  # Lasttrennschalter im AAR zwischen Zähler und HLAK (heute üblich, Pflicht bei PV/Speicher)
  - { id: QB1, typ: trennschalter, name: Lasttrennschalter, quelle: PG1, params: { nennstrom: 63 } }
  # Smart Meter des Speicher-/WR-Herstellers am Netzverknüpfungspunkt (Hutschiene), misst für die Speicherregelung
  - { id: PG2, typ: zaehler, name: Smart Meter WR, quelle: QB1, produkt: { hersteller: Fronius, artikel: Smart Meter TS 65A-3 }, params: { art: Zweirichtung, bauform: hutschiene } }
  - { id: XD2, typ: hlak, quelle: PG2 }
  - { id: FB1, typ: rcd, quelle: XD2, pole: 4, params: { nennstrom: 40, fehlerstrom: 30, rcdtyp: A } }
  - { id: FC3, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 } }
  - { id: XD3, typ: steckdose, quelle: FC3, kabel: { typ: NYM-J, querschnitt: "3x2,5" } }
  # PV: LS -> Hybrid-WR -> PV-Generator (DC) und Speicher
  - { id: FC4, typ: ls, name: PV, quelle: XD2, pole: 3, params: { charakteristik: B, nennstrom: 20 } }
  - { id: TB1, typ: wechselrichter, name: Hybrid-Wechselrichter, quelle: FC4, kabel: { typ: NYM-J, querschnitt: 5x4 }, params: { leistung: 10, hybrid: true } }
  - { id: GC1, typ: pv_generator, name: PV-Dach Süd, quelle: TB1, kabel: { typ: H1Z2Z2-K, querschnitt: 1x6 }, params: { leistung: 9.9, module: 22, strings: 2 } }
  - { id: CC1, typ: speicher, name: Batteriespeicher, quelle: TB1, params: { kapazitaet: 10, leistung: 5 } }
  - { id: PAS1, typ: pas }
datenverbindungen:
  - { von: KE1, nach: PG1, art: LMN }
  - { von: PG2, nach: TB1, art: Modbus RTU }
  - { von: TB1, nach: CC1, art: CAN }
potentialausgleich:
  - { von: PAS1, nach: XD1, querschnitt: 16 }
  - { von: PAS1, nach: FA1, querschnitt: 16 }
  - { von: PAS1, nach: TB1, querschnitt: 6 }
  - { von: PAS1, nach: GC1, querschnitt: 6 }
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
      - { ort: "1:2:5", id: PG2 }
      - { ort: "1:3:1", id: KE1 }
      - { ort: "1:4:1", id: PG1 }
      - { ort: "1:5:1", id: FC1 }
      - { ort: "1:5:4", id: FA1 }
      - { ort: "1:5:9", id: FC2 }
      - { ort: "2:1:1", id: FB1 }
      - { ort: "2:1:5", id: FC3 }
      - { ort: "2:2:1", id: FC4 }
```
