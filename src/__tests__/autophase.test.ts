import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { parseYaml } from '../model/yaml'

// Fall aus dem Fehlerbericht: 4-poliger FI, darunter LS ohne Phasenangabe
const YAML = `
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FB2, typ: rcd, name: FI linke Seite, quelle: XD1, pole: 4 }
  - { id: FC2, typ: ls, name: L1, quelle: FB2 }
  - { id: FC3, typ: ls, name: L2, quelle: FB2 }
  - { id: FC4, typ: ls, name: L3, quelle: FB2 }
  - { id: FC5, typ: ls, name: L4, quelle: FB2 }
  - { id: FC6, typ: ls, name: L5, quelle: FB2 }
  - { id: FC7, typ: ls, quelle: FB2, pole: 3 }
  - { id: FC8, typ: ls, quelle: FC7 }
  - { id: FB9, typ: rcd, quelle: XD1 }
  - { id: FC10, typ: ls, quelle: FB9, phase: L1 }
  - { id: FC11, typ: ls, quelle: FB9, phase: L1 }
  - { id: FC12, typ: ls, quelle: FB9 }
  - { id: FC13, typ: ls, quelle: FB9 }
  - { id: FB14, typ: rcd, quelle: XD1, pole: 2, phase: L2 }
  - { id: FC15, typ: ls, quelle: FB14 }
  - { id: FC16, typ: ls, quelle: FB14 }
  - { id: TB1, typ: wechselrichter, quelle: XD1 }
  - { id: GB1, typ: speicher, quelle: TB1, pole: 1 }
  - { id: FC17, typ: ls, quelle: TB1 }
  - { id: FC18, typ: ls, quelle: TB1 }
`

describe('Phase auto', () => {
  const a = analysiere(parseYaml(YAML))
  const ph = (id: string) => a.knoten.get(id)!.phase
  it('verteilt LS unter 4-poligem FI reihum auf L1/L2/L3', () => {
    expect(['FC2', 'FC3', 'FC4', 'FC5', 'FC6'].map(ph)).toEqual(['L1', 'L2', 'L3', 'L1', 'L2'])
    expect(a.knoten.get('FC3')!.leiter).toEqual(['L2', 'N', 'PE'])
  })
  it('zählt 3-polige Abgänge nicht mit, darunter gilt die erste Phase', () => {
    expect(a.knoten.get('FC7')!.pole).toBe(3)
    expect(ph('FC8')).toBe('L1')
  })
  it('füllt neben festen Phasen die wenig belegten auf', () => {
    expect(['FC10', 'FC11', 'FC12', 'FC13'].map(ph)).toEqual(['L1', 'L1', 'L2', 'L3'])
  })
  it('zählt DC-Speicher am Wechselrichter nicht mit', () => {
    expect(a.knoten.get('GB1')!.dc).toBe(true)
    expect(['FC17', 'FC18'].map(ph)).toEqual(['L1', 'L2'])
  })
  it('bleibt an einphasiger Zuleitung auf deren Phase', () => {
    expect(['FC15', 'FC16'].map(ph)).toEqual(['L2', 'L2'])
  })
})
