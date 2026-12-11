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
    const plan = (verwendung: string, modus: 'einpolig' | 'allpolig') => {
      const p = parseYaml(YAML.replace('verwendung: Lüftung', `verwendung: ${verwendung}`))
      const a = analysiere(p)
      return { a, svg: zeichnePlan(a, { modus, farbig: true, netz: p.netz }).inhalt }
    }
    const zahl = (svg: string, tag: string) => (svg.match(new RegExp(`<${tag}\\b`, 'g')) ?? []).length
    expect(verbraucherArt(plan('Lüftung', 'einpolig').a.knoten.get('GQ1')!)).toBe('lueftung')
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const lueft = plan('Lüftung', modus).svg
      const motor = plan('Motor/Antrieb', modus).svg
      expect(lueft).toContain('Lüftung Bad')
      // gleicher Kreis wie beim Motor, aber zwei Sehnen statt „M“
      expect(zahl(lueft, 'circle')).toBe(zahl(motor, 'circle'))
      expect(zahl(lueft, 'line')).toBe(zahl(motor, 'line') + 2)
      expect(motor).toMatch(/>M<\/text>/)
      expect(lueft).not.toMatch(/>M<\/text>/)
    }
  })
})
