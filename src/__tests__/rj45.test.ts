import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { typDef } from '../model/library'
import { standardDatenart } from '../model/ops'
import { parseYaml } from '../model/yaml'
import { FARBE_14A, zeichnePlan } from '../schematic/render'

// Generische RJ45-Doppelbuchse: Patchkabel für Modbus RTU vom Smart Meter zum Modbus-Adapter des Speichers
const Y = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD0, typ: hausanschluss }
  - { id: WD1, typ: sammelschiene, quelle: XD0 }
  - { id: FC1, typ: sls, quelle: WD1 }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: XD2, typ: hlak, quelle: PG1 }
  - { id: FC3, typ: ls, quelle: XD2, pole: 3 }
  - { id: TB1, typ: wechselrichter, quelle: FC3 }
  - { id: XD1, typ: rj45, params: { modell: Delock 86230, verwendung: Modbus RTU } }
datenverbindungen:
  - { von: PG1, nach: XD1, art: RS485 Modbus Patchkabel }
  - { von: XD1, nach: TB1, art: RS485 Modbus Patchkabel }
`

describe('RJ45-Doppelbuchse (generisch)', () => {
  it('heißt nicht 14a-EEBus, sondern nach Modell und Verwendung', () => {
    expect(typDef('rj45').kurz!({ modell: 'Delock 86230', verwendung: 'Modbus RTU' })).toBe('Delock 86230, Modbus RTU')
    expect(typDef('rj45').kurz!({})).toBe('RJ45-Kupplung')
  })

  it('schlägt keine EEBus-Leitungsart vor', () => {
    const p = parseYaml(Y)
    expect(standardDatenart(p, 'PG1', 'XD1')).toBeUndefined()
  })

  for (const modus of ['einpolig', 'allpolig'] as const) {
    it(`zeichnet keine § 14a-Leitung (${modus})`, () => {
      const p = parseYaml(Y)
      const plan = zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz, daten: p.datenverbindungen })
      expect(plan.inhalt).toContain('-XD1')
      expect(plan.inhalt).toContain('Delock 86230, Modbus RTU')
      expect(plan.inhalt).not.toContain('14a-EEBus')
      expect(plan.inhalt).not.toContain(FARBE_14A)
    })
  }

  it('meldet keine Warnung bei zwei Verbindungen', () => {
    const a = analysiere(parseYaml(Y))
    expect(a.meldungen.filter((m) => m.id === 'XD1' && m.stufe === 'warnung')).toEqual([])
  })
})
