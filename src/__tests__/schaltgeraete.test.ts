import { describe, expect, it } from 'vitest'
import { typDef } from '../model/library'
import { analysiere } from '../model/analyse'
import { parseYaml } from '../model/yaml'
import { zeichnePlan } from '../schematic/render'
import { EINBAU_TYPEN, teBreite } from '../model/schrank'

const YAML = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FC1, typ: ls, quelle: XD1, phase: L1 }
  - { id: QA1, typ: stromstoss, quelle: FC1 }
  - { id: EA1, typ: leuchte, quelle: QA1 }
  - { id: FC2, typ: ls, quelle: XD1, pole: 3 }
  - { id: QA2, typ: treppenlicht, quelle: FC2, pole: 3 }
  - { id: XD2, typ: steckdose, quelle: QA2, pole: 3 }
`

describe('Schaltgeräte und Endverbraucher', () => {
  it('Stromstoßschalter und Treppenlichtautomat liegen im Strompfad wie ein LS', () => {
    for (const t of ['stromstoss', 'treppenlicht']) {
      const d = typDef(t)
      expect(d.durchgang).toBe(true)
      expect(d.kinder).toBe(true)
      expect(d.kategorie).toBe('Schalten')
      expect(EINBAU_TYPEN.has(t)).toBe(true)
      expect(teBreite({ id: 'x', typ: t })).toBe(1)
    }
    expect(typDef('leuchte').bmk).toBe('EA')
    expect(typDef('steckdose').bmk).toBe('XD')
  })

  it('zeichnet Antriebe und Verbraucherzeichen einpolig und allpolig', () => {
    const p = parseYaml(YAML)
    const a = analysiere(p)
    expect(a.meldungen.filter((m) => m.stufe === 'fehler')).toEqual([])
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const plan = zeichnePlan(a, { modus, farbig: true, netz: p.netz })
      // Impulszeichen des Stromstoßschalters und Zeitglied t des Treppenlichtautomaten
      expect(plan.inhalt).toMatch(/<path d="M [\d.]+ [\d.]+ H [\d.]+ V/)
      expect(plan.inhalt).toContain('>t</text>')
      expect(plan.inhalt).toContain('-QA1')
    }
    // allpolig, 3-polig: gemeinsame Wirklinie über die Kontakte
    expect(zeichnePlan(a, { modus: 'allpolig', farbig: true, netz: p.netz }).inhalt.match(/stroke-dasharray="0.8 0.6"/g)!.length).toBeGreaterThanOrEqual(3)
  })
})
