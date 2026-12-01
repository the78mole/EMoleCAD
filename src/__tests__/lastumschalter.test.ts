import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { kennbuchstaben } from '../model/library'
import { aktualisieren, entfernen, neuNummerieren, setzeErsatzquelle } from '../model/ops'
import { parseYaml, toYaml } from '../model/yaml'
import { einspeiseKette, zeichnePlan } from '../schematic/render'
import { zeichnePlaene } from '../schematic/blaetter'

const YAML = `
netz: { form: TN-C-S, spannung: 230/400 V }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FC1, typ: sls, quelle: XD1 }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: QB1, typ: lastumschalter, quelle: PG1, ersatzquelle: GA1, pole: 4 }
  - { id: XD2, typ: hlak, quelle: QB1 }
  - { id: FC5, typ: ls, quelle: XD2, phase: L1 }
  - { id: EA1, typ: verbraucher, quelle: FC5, params: { verwendung: Beleuchtung } }
  - { id: FC6, typ: ls, quelle: XD2, phase: L2 }
  - { id: XD3, typ: verbraucher, quelle: FC6 }
  - { id: FC7, typ: ls, quelle: XD2, phase: L3 }
  - { id: XD4, typ: verbraucher, quelle: FC7 }
  - { id: GA1, typ: ersatzstromerzeuger, params: { leistung: 12 } }
`
const projekt = () => parseYaml(YAML)

describe('Lastumschalter', () => {
  it('liest und schreibt die Ersatzquelle', () => {
    const p = projekt()
    expect(p.komponenten.find((k) => k.id === 'QB1')!.ersatzquelle).toBe('GA1')
    expect(parseYaml(toYaml(p)).komponenten.find((k) => k.id === 'QB1')!.ersatzquelle).toBe('GA1')
  })

  it('verknüpft Eingang II und liegt in der Einspeisekette', () => {
    const a = analysiere(projekt())
    expect(a.meldungen.filter((m) => m.stufe !== 'info')).toEqual([])
    const qb = a.knoten.get('QB1')!
    expect(qb.eltern!.k.id).toBe('PG1')
    expect(qb.ersatz!.k.id).toBe('GA1')
    expect(qb.nGeschaltet).toBe(true)
    expect(a.knoten.get('GA1')!.ersatzFuer!.map((n) => n.k.id)).toEqual(['QB1'])
    // Ersatzstromerzeuger braucht keine Quelle
    expect(a.meldungen.some((m) => m.id === 'GA1')).toBe(false)
    expect(einspeiseKette(a.knoten.get('XD1')!).map((k) => k.k.id)).toEqual(['XD1', 'FC1', 'PG1', 'QB1', 'XD2'])
  })

  it('Kennbuchstaben: Hand QB, motorisch QA', () => {
    expect(kennbuchstaben('lastumschalter')).toBe('QB')
    expect(kennbuchstaben('lastumschalter', { antrieb: 'Motor' })).toBe('QA')
    expect(kennbuchstaben('ersatzstromerzeuger')).toBe('GA')
  })

  it('meldet fehlende, unpassende und kreisförmige Ersatzquellen', () => {
    const m = (p: ReturnType<typeof projekt>) => analysiere(p).meldungen.filter((x) => x.id === 'QB1').map((x) => x.stufe + ': ' + x.text)
    expect(m(setzeErsatzquelle(projekt(), 'QB1', undefined)).join()).toMatch(/Eingang II .* nicht angeschlossen/)
    expect(m(setzeErsatzquelle(projekt(), 'QB1', 'XX')).join()).toMatch(/fehler: .*existiert nicht/)
    expect(m(setzeErsatzquelle(projekt(), 'QB1', 'FC5')).join()).toMatch(/hinter dem Umschalter/)
    const p = projekt()
    const drei = aktualisieren(p, 'QB1', { ...p.komponenten.find((k) => k.id === 'QB1')!, pole: 3 })
    expect(m(drei).join()).toMatch(/N mitgeschaltet/)
    // keine Abgänge, Kreis über Ersatzversorgungen, falsche Phase
    expect(m(setzeErsatzquelle(projekt(), 'QB1', 'EA1')).join()).toMatch(/keine Abgänge/)
    const kreis = parseYaml(YAML + `
  - { id: QB2, typ: lastumschalter, quelle: GA1, ersatzquelle: QB3 }
  - { id: QB3, typ: lastumschalter, quelle: GA1, ersatzquelle: QB2 }
`)
    expect(analysiere(kreis).meldungen.filter((x) => /Kreis über Ersatzversorgungen/.test(x.text)).map((x) => x.id)).toEqual(['QB2', 'QB3'])
    const einph = parseYaml(YAML + `
  - { id: FC9, typ: ls, quelle: XD2, phase: L2 }
  - { id: QB4, typ: lastumschalter, quelle: FC5, ersatzquelle: FC9, pole: 1 }
`)
    expect(analysiere(einph).meldungen.some((x) => x.id === 'QB4' && /Phase L1 .* nicht vorhanden/.test(x.text))).toBe(true)
    // nur Lastumschalter haben einen zweiten Eingang
    const ls = setzeErsatzquelle(p, 'FC5', 'GA1')
    expect(analysiere(ls).meldungen.some((x) => x.id === 'FC5' && /keinen zweiten Eingang/.test(x.text))).toBe(true)
  })

  it('Umbenennen, Neu nummerieren und Entfernen behalten die Ersatzquelle im Blick', () => {
    const p = projekt()
    const ga = p.komponenten.find((k) => k.id === 'GA1')!
    expect(aktualisieren(p, 'GA1', { ...ga, id: 'G9' }).komponenten.find((k) => k.id === 'QB1')!.ersatzquelle).toBe('G9')
    const n = neuNummerieren(p)
    const qb = n.komponenten.find((k) => k.typ === 'lastumschalter')!
    expect(n.komponenten.find((k) => k.id === qb.ersatzquelle)!.typ).toBe('ersatzstromerzeuger')
    expect(entfernen(p, ['GA1']).komponenten.find((k) => k.id === 'QB1')!.ersatzquelle).toBeUndefined()
  })

  it('zeichnet Eingang II und den Abgang am Aggregat (ein- und allpolig)', () => {
    const p = projekt()
    const a = analysiere(p)
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const plan = zeichnePlan(a, { modus, farbig: true, netz: p.netz })
      expect(plan.inhalt).toContain('II: Ersatzstrom (-GA1)')
      expect(plan.inhalt).toContain('zu -QB1 (II)')
      expect(plan.anker!.has('#ersatz-ein:QB1')).toBe(true)
      expect(plan.anker!.has('#ersatz-ab:QB1')).toBe(true)
    }
  })

  it('Querverweise mit Blattangabe bei mehreren Blättern', () => {
    const p = projekt()
    const plaene = zeichnePlaene(analysiere(p), { modus: 'einpolig', farbig: false, netz: p.netz, maxAbgaenge: 2 })
    expect(plaene.length).toBeGreaterThan(1)
    const alle = plaene.map((x) => x.inhalt).join()
    expect(alle).toMatch(/II: Ersatzstrom \(-GA1 S\.\d+\)/)
    expect(alle).toMatch(/zu -QB1 \(II\) S\.\d+/)
  })
})
