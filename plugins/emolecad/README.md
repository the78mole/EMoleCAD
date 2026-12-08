# EMoleCAD-Plugin für Claude

Dieses Plugin enthält den Skill **emolecad-plan**. Mit ihm legt Claude Projekte für
[EMoleCAD](https://github.com/the78mole/EMoleCAD) als YAML an, ändert und prüft sie: Hausanschluss,
Zählerschrank, PV, Speicher, Wallbox, Wärmepumpe, Stromkreise, Unterverteilungen, Schränke,
Datenleitungen und Potentialausgleich. Aus dem YAML erzeugt EMoleCAD den einpoligen und den
allpoligen Schaltplan (https://the78mole.github.io/EMoleCAD/).

## Installation (Claude Code)

```text
/plugin marketplace add the78mole/EMoleCAD
/plugin install emolecad@emolecad
```

## Nutzung

Einfach beschreiben, was gebraucht wird, z. B. „Lege einen EMoleCAD-Plan für ein Einfamilienhaus
mit 10-kWp-PV, Hybrid-Wechselrichter, 11-kW-Wallbox nach § 14a und drei FI-Gruppen an.“ Der Skill
lässt sich auch direkt aufrufen: `/emolecad:emolecad-plan`.

## Lizenz

MIT, wie EMoleCAD.
