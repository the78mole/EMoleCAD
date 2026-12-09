# Unterverteilung (Kleinverteiler)

Reiner Kleinverteiler 4 × 12 TE ohne Zählerfeld: Reihe 1 elf LS B16, Reihe 2 acht LS B16 und ein LS C25 3-polig (Durchlauferhitzer), Reihe 3 zwei FI 40 A/30 mA Typ A 4-polig, Reihe 4 frei. Die `unterverteilung` hat **keine `quelle`**: Ihre Zuleitung kommt aus dem nicht gezeichneten Zählerschrank (eigenständiger Plan, keine Warnung). Der Plan teilt sich an den FI auf zwei Blätter.

**Wann:** Für eine UV als eigenes Projekt. Gehört die UV in einen bestehenden Plan, stattdessen `quelle` auf das Schutzorgan im Zählerschrank setzen.

```yaml
# Grundbeispiel 4: Unterverteilung (Kleinverteiler 4 x 12 TE, z. B. Hager Volta), ohne Zählerfeld
# Belegung: Reihe 1 elf LS B16, Reihe 2 acht LS B16 + ein LS C25 3-polig, Reihe 3 zwei FI 40/4/0,03 Typ A, Reihe 4 frei.
# Die UV hat keine Quelle im Plan: Sie wird aus dem Zählerschrank gespeist, der hier nicht gezeichnet ist.
projekt:
  titel: Unterverteilung Obergeschoss
netz:
  form: TN-S
  spannung: 230/400 V
komponenten:
  - { id: UC1, typ: unterverteilung, name: UV Obergeschoss, kabel: { typ: NYM-J, querschnitt: 5x10, laenge: 12 }, produkt: { hersteller: Hager, artikel: Volta 4-reihig }, params: { ort: Flur OG, eigenesBlatt: false } }
  # Zwei 4-polige FI, je eine Gruppe; die LS-Phasen verteilt EMoleCAD automatisch (Phasenschiene)
  - { id: FB1, typ: rcd, name: FI 1, quelle: UC1, pole: 4, params: { nennstrom: 40, fehlerstrom: 30, rcdtyp: A }, produkt: { hersteller: Eaton, artikel: PXF-40/4/003-A } }
  - { id: FB2, typ: rcd, name: FI 2, quelle: UC1, pole: 4, params: { nennstrom: 40, fehlerstrom: 30, rcdtyp: A }, produkt: { hersteller: Eaton, artikel: PXF-40/4/003-A } }
  - { id: FC1, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EA1, typ: leuchte, name: Licht Schlafen, quelle: FC1, kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 14 }, params: { anzahl: 2, leistung: 0.05 } }
  - { id: FC2, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD1, typ: steckdose, name: Steckdosen Schlafen, quelle: FC2, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 16 }, params: { anzahl: 6 } }
  - { id: FC3, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EA2, typ: leuchte, name: Licht Kind 1, quelle: FC3, kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 12 }, params: { anzahl: 1, leistung: 0.03 } }
  - { id: FC4, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD2, typ: steckdose, name: Steckdosen Kind 1, quelle: FC4, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 15 }, params: { anzahl: 5 } }
  - { id: FC5, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EA3, typ: leuchte, name: Licht Kind 2, quelle: FC5, kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 13 }, params: { anzahl: 1, leistung: 0.03 } }
  - { id: FC6, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD3, typ: steckdose, name: Steckdosen Kind 2, quelle: FC6, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 17 }, params: { anzahl: 5 } }
  - { id: FC7, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EA4, typ: leuchte, name: Licht Flur/Treppe, quelle: FC7, kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 10 }, params: { anzahl: 3, leistung: 0.04 } }
  - { id: FC8, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD4, typ: steckdose, name: Steckdosen Flur, quelle: FC8, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 9 }, params: { anzahl: 2 } }
  - { id: FC9, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EA5, typ: leuchte, name: Licht Bad, quelle: FC9, kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 8 }, params: { anzahl: 2, leistung: 0.04 } }
  - { id: FC10, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD5, typ: steckdose, name: Steckdosen Bad, quelle: FC10, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 9 }, params: { anzahl: 3 } }
  - { id: FC11, typ: ls, quelle: FB1, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EB1, typ: verbraucher, name: Waschmaschine, quelle: FC11, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 12 }, params: { verwendung: Waschmaschine, leistung: 2.2 } }
  - { id: FC12, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EB2, typ: verbraucher, name: Wäschetrockner, quelle: FC12, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 12 }, params: { verwendung: Wäschetrockner, leistung: 2.5 } }
  - { id: FC13, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EA6, typ: leuchte, name: Licht Arbeitszimmer, quelle: FC13, kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 11 }, params: { anzahl: 2, leistung: 0.05 } }
  - { id: FC14, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD6, typ: steckdose, name: Steckdosen Arbeitszimmer, quelle: FC14, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 13 }, params: { anzahl: 8, leistung: 1.5 } }
  - { id: FC15, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: MA1, typ: verbraucher, name: Rollläden OG, quelle: FC15, kabel: { typ: NYM-J, querschnitt: "5x1,5", laenge: 18 }, params: { verwendung: Motor/Antrieb, leistung: 0.6 } }
  - { id: FC16, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: EA7, typ: leuchte, name: Licht Dachboden, quelle: FC16, kabel: { typ: NYM-J, querschnitt: "3x1,5", laenge: 9 }, params: { anzahl: 2, leistung: 0.04 } }
  - { id: FC17, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD7, typ: steckdose, name: Steckdosen Dachboden, quelle: FC17, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 10 }, params: { anzahl: 3 } }
  - { id: FC18, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD8, typ: steckdose, name: Netzwerkschrank, quelle: FC18, kabel: { typ: NYM-J, querschnitt: "3x2,5", laenge: 4 }, params: { anzahl: 2, leistung: 0.3 } }
  - { id: FC19, typ: ls, quelle: FB2, params: { charakteristik: B, nennstrom: 16 }, produkt: { hersteller: Eaton, artikel: PXL-B16/1 } }
  - { id: XD9, typ: verbraucher, name: Reserve, quelle: FC19, kabel: { typ: NYM-J, querschnitt: "3x2,5" }, params: { verwendung: Reserve } }
  # Drehstromabgang: elektronischer Durchlauferhitzer im Bad
  - { id: FC20, typ: ls, quelle: FB2, pole: 3, params: { charakteristik: C, nennstrom: 25 }, produkt: { hersteller: Eaton, artikel: PXL-C25/3 } }
  - { id: EB3, typ: verbraucher, name: Durchlauferhitzer Bad, quelle: FC20, pole: 3, kabel: { typ: NYM-J, querschnitt: 5x4, laenge: 7 }, produkt: { hersteller: Stiebel Eltron, artikel: DHB-E 13 SLi }, params: { verwendung: Elektrogerät, leistung: 13.5 } }
schraenke:
  - nr: 1
    name: UV Obergeschoss
    art: verteiler
    te: 12
    uv: UC1
    felder:
      - { vorlage: verteiler, bloecke: [{ reihen: 4, npe: oben }] }
    belegung:
      - { ort: "1:1:1", id: FC1 }
      - { ort: "1:1:2", id: FC2 }
      - { ort: "1:1:3", id: FC3 }
      - { ort: "1:1:4", id: FC4 }
      - { ort: "1:1:5", id: FC5 }
      - { ort: "1:1:6", id: FC6 }
      - { ort: "1:1:7", id: FC7 }
      - { ort: "1:1:8", id: FC8 }
      - { ort: "1:1:9", id: FC9 }
      - { ort: "1:1:10", id: FC10 }
      - { ort: "1:1:11", id: FC11 }
      - { ort: "1:2:1", id: FC12 }
      - { ort: "1:2:2", id: FC13 }
      - { ort: "1:2:3", id: FC14 }
      - { ort: "1:2:4", id: FC15 }
      - { ort: "1:2:5", id: FC16 }
      - { ort: "1:2:6", id: FC17 }
      - { ort: "1:2:7", id: FC18 }
      - { ort: "1:2:8", id: FC19 }
      - { ort: "1:2:9", id: FC20 }
      - { ort: "1:3:1", id: FB1 }
      - { ort: "1:3:5", id: FB2 }
```
