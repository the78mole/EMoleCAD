import { describe, expect, it } from 'vitest'
import { parseYaml } from '../model/yaml'
import { analysiere } from '../model/analyse'
import { zeichnePlan } from '../schematic/render'

// PAS nur an Geräten der Einspeisekette und am Wechselrichter, keiner der Endverbraucher daran:
// die Schiene lag früher auf Höhe des SPD quer durch Speicher, PV-Generator und Steuerleitungen
const YAML = `
projekt: { titel: PAS-Test }
netz: { form: TN-C-S, spannung: 230/400 V }
komponenten:
  - { id: XD1, typ: hausanschluss, params: { sicherung: 63 } }
  - { id: WD1, typ: sammelschiene, quelle: XD1 }
  - { id: PAS1, typ: pas, params: { erder: Fundamenterder, querschnitt: 16 } }
  - { id: FA1, typ: spd, quelle: WD1, params: { spdtyp: 1+2 } }
  - { id: FC1, typ: sls, quelle: WD1, params: { nennstrom: 50 } }
  - { id: PG1, typ: zaehler, quelle: FC1, params: { art: Zweirichtung } }
  - { id: XD2, typ: hlak, quelle: PG1 }
  - { id: FB1, typ: rcd, quelle: XD2, params: { nennstrom: 40, fehlerstrom: 30 } }
  - { id: CC1, typ: speicher, quelle: FB1, params: { kapazitaet: 10 } }
  - { id: FB2, typ: rcd, quelle: XD2, params: { nennstrom: 40, fehlerstrom: 30 } }
  - { id: TB1, typ: wechselrichter, quelle: FB2, params: { leistung: 10, hybrid: true } }
  - { id: GC1, typ: pv_generator, quelle: TB1, params: { leistung: 10 } }
  - { id: FC5, typ: ls, quelle: XD2, params: { nennstrom: 16 } }
  - { id: EB1, typ: verbraucher, quelle: FC5 }
datenverbindungen:
  - { von: PG1, nach: TB1, art: Modbus RTU }
  - { von: CC1, nach: TB1, art: Modbus RTU }
potentialausgleich:
  - { von: PAS1, nach: XD1, querschnitt: 16 }
  - { von: PAS1, nach: FA1, querschnitt: 16 }
  - { von: PAS1, nach: TB1, querschnitt: 6 }
`

describe('PA-Schiene', () => {
  for (const modus of ['einpolig', 'allpolig'] as const) {
    it(`weicht unter Endverbraucher und Steuerleitungen aus (${modus})`, () => {
      const p = parseYaml(YAML)
      const plan = zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz, daten: p.datenverbindungen, pa: p.potentialausgleich, tabelle: true })
      const pas = plan.orte!.get('PAS1')!
      // unter den Geräten der untersten Zeile
      for (const id of ['CC1', 'GC1', 'EB1']) expect(pas.y, id).toBeGreaterThan(plan.orte!.get(id)!.y + 8)
      // unter allen Steuerleitungen (strichpunktierte Pfade)
      // (Mess-/Signalleitungen als Linienzug „M x y L x y …“, alle Stützpunkte)
      const zuege = [...plan.inhalt.matchAll(/<path d="(M [\d.]+ [\d.]+(?: L [\d.]+ [\d.]+)+)"[^>]*stroke-dasharray/g)]
      expect(zuege.length).toBe(2)
      const ys = zuege.flatMap((m) => [...m[1].matchAll(/[ML] [\d.]+ ([\d.]+)/g)].map((v) => Number(v[1])))
      expect(pas.y).toBeGreaterThan(Math.max(...ys))
      // Netzangabe unter der Schiene
      const netz = Number(/<text x="[\d.]+" y="([\d.]+)"[^>]*>TN-C-S/.exec(plan.inhalt)![1])
      expect(netz).toBeGreaterThan(pas.y)
    })
  }
})
