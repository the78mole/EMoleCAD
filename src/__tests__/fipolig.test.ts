import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { standardTe, teBreite } from '../model/schrank'
import { parseYaml, toYaml } from '../model/yaml'

const YAML = `
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FB1, typ: rcd, quelle: XD1 }
  - { id: FB2, typ: rcd, quelle: XD1, pole: 1 }
  - { id: FB3, typ: rcd, quelle: XD1, pole: 3 }
  - { id: FB4, typ: rcbo, quelle: FB1, phase: L2 }
  - { id: FB5, typ: rcbo, quelle: FB1, pole: 3 }
  - { id: FB6, typ: rcbo, quelle: FB1, pole: 2, params: { te: 1 } }
`

describe('FI und FI/LS 2-/4-polig', () => {
  const p = parseYaml(YAML)
  const k = (id: string) => p.komponenten.find((x) => x.id === id)!
  it('migriert 1/3-polig aus älteren Dateien zu 2/4-polig', () => {
    expect(k('FB1').pole).toBeUndefined()
    expect(k('FB2').pole).toBe(2)
    expect(k('FB3').pole).toBe(4)
    expect(k('FB5').pole).toBe(4)
    const wieder = parseYaml(toYaml(p)).komponenten
    expect(wieder.map((x) => x.pole)).toEqual([undefined, undefined, 2, 4, undefined, 4, 2])
  })
  it('schaltet N immer mit, 2-polig mit Phasenwahl', () => {
    const a = analysiere(p)
    const n = (id: string) => a.knoten.get(id)!
    expect(n('FB1').pole).toBe(3)
    expect(n('FB1').nGeschaltet).toBe(true)
    expect(n('FB2').pole).toBe(1)
    expect(n('FB2').nGeschaltet).toBe(true)
    expect(n('FB4').pole).toBe(1)
    expect(n('FB4').phase).toBe('L2')
    expect(n('FB4').leiter).toEqual(['L2', 'N', 'PE'])
    expect(n('FB5').leiter).toEqual(['L1', 'L2', 'L3', 'N', 'PE'])
    expect(a.meldungen.filter((m) => /N nicht schalten|voreilend/.test(m.text))).toEqual([])
  })
  it('Standardbreite: 4-polig 4 TE, 2-polig 2 TE, 1 TE wählbar', () => {
    expect(standardTe(k('FB1'))).toBe(4)
    expect(standardTe(k('FB2'))).toBe(2)
    expect(standardTe(k('FB3'))).toBe(4)
    expect(standardTe(k('FB4'))).toBe(2)
    expect(standardTe(k('FB5'))).toBe(4)
    expect(teBreite(k('FB6'))).toBe(1)
  })
})
