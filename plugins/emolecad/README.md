# EMoleCAD plugin for Claude

This plugin contains the skill **emolecad-plan**. It lets Claude create, edit and check
[EMoleCAD](https://github.com/the78mole/EMoleCAD) projects written in YAML: service connection
(HAK), meter cabinet, PV, battery storage, wallbox, heat pump, circuits, sub-distribution boards,
cabinets, data lines and equipotential bonding. EMoleCAD turns the YAML into a single-line and a
multi-line schematic (https://the78mole.github.io/EMoleCAD/).

The skill follows German practice (VDE-AR-N 4100, DIN EN IEC 81346-2 reference designations,
VBEW metering concepts). Claude answers in your language; the YAML keys stay as defined by
EMoleCAD.

## Installation (Claude Code)

```text
/plugin marketplace add the78mole/EMoleCAD
/plugin install emolecad@emolecad
```

## Usage

Just describe what you need, for example: "Create an EMoleCAD plan for a single-family house with
a 10 kWp PV system, hybrid inverter, an 11 kW wallbox controllable under § 14a EnWG and three RCD
groups." You can also invoke the skill directly: `/emolecad:emolecad-plan`.

## License

MIT, same as EMoleCAD.

---

## Deutsch

Der Skill **emolecad-plan** lässt Claude EMoleCAD-Pläne als YAML anlegen, ändern und prüfen
(Hausanschluss, Zählerschrank, PV, Speicher, Wallbox, Wärmepumpe, Stromkreise, Schränke,
Datenleitungen, Potentialausgleich). Installation wie oben, Aufruf direkt mit
`/emolecad:emolecad-plan`.
