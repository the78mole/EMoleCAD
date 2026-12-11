import { describe, expect, it } from 'vitest'
import { typDef, VERWENDUNG } from '../model/library'
import { analysiere } from '../model/analyse'
import { parseYaml } from '../model/yaml'
import { verbraucherArt, zeichnePlan } from '../schematic/render'

const YAML = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FC1, typ: ls, quelle: XD1, phase: L1 }
  - { id: GQ1, typ: verbraucher, name: Lüftung Bad, quelle: FC1, params: { verwendung: Lüftung } }
`

describe('Verwendung Lüftung', () => {
  it('steht in der Auswahl und bekommt GQ (Gasstrom erzeugen, IEC 81346-2)', () => {
    expect(VERWENDUNG['Lüftung']).toBe('GQ')
    expect(typDef('verbraucher').bmkAus?.({ verwendung: 'Lüftung' })).toBe('GQ')
  })

  it('zeichnet das Lüfter-Schaltzeichen in beiden Plänen', () => {
    const p = parseYaml(YAML)
    const a = analysiere(p)
    const n = a.knoten.get('GQ1')!
    expect(verbraucherArt(n)).toBe('lueftung')
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const svg = zeichnePlan(a, { modus, farbig: true, netz: p.netz }).inhalt
      expect(svg).toContain('Lüftung Bad')
    }
  })
})
