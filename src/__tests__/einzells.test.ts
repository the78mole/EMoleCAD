import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { aktualisieren, entfernen, neuNummerieren } from '../model/ops'
import { einbauGeraete, einbaureihenfolge, fundort, komponentenMap, planId, schrankMeldungen, teBreite } from '../model/schrank'
import { parseYaml } from '../model/yaml'
import { mappenListen, stromkreisName } from '../schematic/mappe'
import { schrankOrte, zeichnePlan } from '../schematic/render'
import { erwarteteWirk, festeKontakte, laenge, passtZu, wirkAmGeraet } from './hilfen/wirk'

// E-Herd an 5G2,5 über drei getrennte 1-polige LS, die im Schrank nicht nebeneinander sitzen
const YAML = `
projekt: { titel: Einzel-LS }
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: PG1, typ: zaehler, quelle: XD1 }
  - { id: FB1, typ: rcd, name: FI Küche, quelle: PG1 }
  - { id: FC2, typ: ls, name: Herd, quelle: FB1, pole: 3, params: { charakteristik: B, nennstrom: 16, einzeln: true } }
  - { id: EB1, typ: verbraucher, name: Herd, quelle: FC2, pole: 3 }
  - { id: FC3, typ: ls, name: Steckdosen, quelle: FB1, phase: L1 }
  - { id: XD3, typ: verbraucher, name: Steckdosen, quelle: FC3 }
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank
    felder:
      - { vorlage: ehz }
      - { vorlage: verteiler, bloecke: [{ reihen: 4, npe: oben }] }
    belegung:
      - { ort: "2:1:1", id: FB1 }
      - { ort: "2:2:1", id: FC2.1 }
      - { ort: "2:2:2", id: FC2.2 }
      - { ort: "2:2:3", id: FC3 }
      - { ort: "2:3:5", id: FC2.3 }
`

describe('Einzel-LS (ein Abgang, je Pol ein Gerät)', () => {
  const p = parseYaml(YAML)

  it('stellt die Pole als eigene 1-TE-Geräte mit Phase bereit', () => {
    const ks = komponentenMap(p)
    expect(['FC2.1', 'FC2.2', 'FC2.3'].map((id) => [ks.get(id)?.phase, teBreite(ks.get(id)!), ks.get(id)?.name])).toEqual([
      ['L1', 1, 'Herd L1'], ['L2', 1, 'Herd L2'], ['L3', 1, 'Herd L3'],
    ])
    expect(einbauGeraete(p).map((k) => k.id).filter((id) => id.startsWith('FC2'))).toEqual(['FC2.1', 'FC2.2', 'FC2.3'])
    expect(fundort(p, 'FC2')?.eintrag.id).toBe('FC2.1')
    expect(planId(ks, 'FC2.3')).toBe('FC2')
    expect(planId(ks, 'FC3')).toBe('FC3')
  })

  it('meldet nichts, wenn alle Pole eingebaut sind', () => {
    expect(schrankMeldungen(p)).toEqual([])
    expect(analysiere(p).meldungen.filter((m) => m.stufe !== 'info')).toEqual([])
  })

  it('meldet fehlende Pole, den LS als Ganzes und falsche Polzahl', () => {
    const ohne = { ...p, schraenke: p.schraenke!.map((s) => ({ ...s, belegung: s.belegung!.filter((e) => e.id !== 'FC2.3') })) }
    expect(schrankMeldungen(ohne).map((m) => m.text)).toEqual(['FC2: Einzel-LS FC2.3 nicht eingebaut'])
    const ganz = { ...p, schraenke: p.schraenke!.map((s) => ({ ...s, belegung: [...s.belegung!.filter((e) => !e.id?.startsWith('FC2')), { ort: '2:4:1', id: 'FC2' }] })) }
    expect(schrankMeldungen(ganz).map((m) => m.text)).toContain('FC2 ist als Einzel-LS ausgeführt: statt FC2 die Pole FC2.1 bis FC2.3 einbauen')
    const fc2 = p.komponenten.find((k) => k.id === 'FC2')!
    const einpolig = aktualisieren(p, 'FC2', { ...fc2, pole: 1 })
    expect(schrankMeldungen(einpolig).map((m) => m.text)).toContain('FC2: Einzel-LS gibt es nur 3-polig (Polzahl auf 3 stellen oder Haken entfernen)')
  })

  it('Umbenennen und Löschen nehmen die Pole mit', () => {
    const fc2 = p.komponenten.find((k) => k.id === 'FC2')!
    const um = aktualisieren(p, 'FC2', { ...fc2, id: 'FC7' })
    expect(um.schraenke![0].belegung!.map((e) => e.id)).toEqual(['FB1', 'FC7.1', 'FC7.2', 'FC3', 'FC7.3'])
    expect(um.komponenten.map((k) => k.id)).toContain('FC7')
    expect(um.komponenten.map((k) => k.id)).not.toContain('FC2')
    expect(um.komponenten.find((k) => k.id === 'EB1')!.quelle).toBe('FC7')
    const weg = entfernen(p, ['FC2'])
    expect(weg.schraenke![0].belegung!.map((e) => e.id)).toEqual(['FB1', 'FC3'])
    expect(weg.komponenten.map((k) => k.id)).not.toContain('FC2')
  })

  it('Neu nummerieren in Einbaureihenfolge zählt den Einzel-LS am ersten Pol', () => {
    expect(einbaureihenfolge(p)).toEqual(['FB1', 'FC2', 'FC3'])
    // Herd zuerst: FC2 wird FC1 (Pole FC1.1–FC1.3), FC3 wird FC2
    const n = neuNummerieren(p, einbaureihenfolge(p))
    expect(n.komponenten.filter((k) => k.typ === 'ls').map((k) => [k.id, k.name])).toEqual([['FC1', 'Herd'], ['FC2', 'Steckdosen']])
    expect(n.schraenke![0].belegung!.map((e) => e.id)).toEqual(['FB1', 'FC1.1', 'FC1.2', 'FC2', 'FC1.3'])
    // FC3 vor den ersten Pol gesetzt: dann bekommt FC3 die 1
    const tausch = { ...p, schraenke: p.schraenke!.map((s) => ({ ...s, belegung: s.belegung!.map((e) => (e.id === 'FC3' ? { ...e, ort: '2:1:5' } : e)) })) }
    expect(einbaureihenfolge(tausch)).toEqual(['FB1', 'FC3', 'FC2'])
    expect(neuNummerieren(tausch, einbaureihenfolge(tausch)).komponenten.filter((k) => k.typ === 'ls').map((k) => [k.id, k.name])).toEqual([['FC2', 'Herd'], ['FC1', 'Steckdosen']])
    expect(schrankMeldungen(n)).toEqual([])
  })

  it('Haken setzen und entfernen stellt die Belegung um', () => {
    const fc2 = p.komponenten.find((k) => k.id === 'FC2')!
    // FC3 aus dem Weg, damit der 3-polige LS auf FC2.1 bis 3 TE Platz hat
    const q = { ...p, schraenke: p.schraenke!.map((s) => ({ ...s, belegung: s.belegung!.map((e) => (e.id === 'FC3' ? { ...e, ort: '2:4:1' } : e)) })) }
    const aus = aktualisieren(q, 'FC2', { ...fc2, params: { charakteristik: 'B', nennstrom: 16 } })
    expect(aus.schraenke![0].belegung!.filter((e) => e.id?.startsWith('FC2')).map((e) => [e.ort, e.id])).toEqual([['2:2:1', 'FC2']])
    expect(schrankMeldungen(aus).map((m) => m.text)).toEqual([])
    const wieder = aktualisieren(aus, 'FC2', fc2)
    expect(wieder.schraenke![0].belegung!.filter((e) => e.id?.startsWith('FC2')).map((e) => [e.ort, e.id])).toEqual([['2:2:1', 'FC2.1'], ['2:2:2', 'FC2.2'], ['2:2:3', 'FC2.3']])
  })

  it('Pole sind immer 1 TE, echte Komponenten mit gleicher ID gehen vor', () => {
    const fc2 = p.komponenten.find((k) => k.id === 'FC2')!
    const breit = aktualisieren(p, 'FC2', { ...fc2, params: { ...fc2.params, te: 3 } })
    expect(teBreite(komponentenMap(breit).get('FC2.1')!)).toBe(1)
    const echt = { ...p, komponenten: [...p.komponenten, { id: 'FC2.1', typ: 'ls', quelle: 'FB1' }] }
    const ks = komponentenMap(echt)
    expect(ks.get('FC2.1')!.name).toBeUndefined()
    expect(planId(ks, 'FC2.1')).toBe('FC2.1')
    expect(planId(ks, 'FC2.2')).toBe('FC2')
    expect(einbauGeraete(echt).filter((k) => k.id === 'FC2.1')).toHaveLength(1)
    expect(entfernen(echt, ['FC2']).schraenke![0].belegung!.map((e) => e.id)).toEqual(['FB1', 'FC2.1', 'FC3'])
  })

  it('Plan: Schrankrahmen über die Pole, Einzelkennzeichen und keine Wirkverbindung', () => {
    expect(schrankOrte(p.schraenke).get('FC2')).toBe('+1 Zählerschrank')
    const a = analysiere(p)
    const allp = zeichnePlan(a, { modus: 'allpolig', farbig: false, netz: p.netz, schraenke: p.schraenke }).inhalt
    for (const t of ['-FC2.1…3', '-FC2.1', '-FC2.2', '-FC2.3', '>3× B16<', '>1-polig<']) expect(allp).toContain(t)
    const einp = zeichnePlan(a, { modus: 'einpolig', farbig: false, netz: p.netz, schraenke: p.schraenke }).inhalt
    expect(einp).toContain('>3× B16<')
    // Einzel-LS: an FC2 keine Wirkverbindung; gekoppelter 3-poliger LS: genau eine über alle drei Pole
    expect(wirkAmGeraet(zeichnePlan(a, { modus: 'allpolig', farbig: false, netz: p.netz }), 'FC2')).toEqual([])
    const fc2 = p.komponenten.find((k) => k.id === 'FC2')!
    const q = aktualisieren(p, 'FC2', { ...fc2, params: { charakteristik: 'B', nennstrom: 16 } })
    const planQ = zeichnePlan(analysiere(q), { modus: 'allpolig', farbig: false, netz: q.netz })
    const gekoppelt = wirkAmGeraet(planQ, 'FC2')
    expect(gekoppelt).toHaveLength(1)
    expect(laenge(gekoppelt[0])).toBeCloseTo(8, 1) // zwei Leiterabstände (L1 bis L3)
    const k = festeKontakte(planQ, 'FC2')
    expect(k.xs).toHaveLength(3)
    passtZu(gekoppelt[0], erwarteteWirk(k))
  })

  it('Mappe: je Pol eine Zeile mit FI und Stromkreis', () => {
    const z = mappenListen(p, analysiere(p), p.schraenke![0]).verteiler.filter((x) => x.bmk.startsWith('-FC2'))
    expect(z.map((x) => [x.bmk, x.kenndaten, x.bezeichnung, x.fi])).toEqual([
      ['-FC2.1', 'B16', 'Herd L1', '-FB1'], ['-FC2.2', 'B16', 'Herd L2', '-FB1'], ['-FC2.3', 'B16', 'Herd L3', '-FB1'],
    ])
  })

  it('Stromkreis eines Pols ohne Namen am LS kommt vom gespeisten Abgang', () => {
    const q = { ...p, komponenten: p.komponenten.map((k) => (k.id === 'FC2' ? { ...k, name: undefined } : k)) }
    const kinder = analysiere(q).knoten.get('FC2')!.kinder.map((c) => c.k.name).filter(Boolean).join(', ')
    expect(kinder).not.toBe('')
    expect(stromkreisName(analysiere(q), komponentenMap(q), 'FC2.2')).toBe(`${kinder} L2`)
  })
})
