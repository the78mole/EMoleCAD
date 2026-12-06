import { describe, expect, it } from 'vitest'
import { aktualisieren, entfernen, neuNummerieren } from '../model/ops'
import {
  TE, ausbauen, einbauen, einbaureihenfolge, fundort, klemmenMass, komponentenMap, ortLesen, pruefen, segmentVerschieben, teBreite, umbauen, zeilen,
} from '../model/schrank'
import { parseYaml, toYaml } from '../model/yaml'

const YAML = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FC1, typ: sls, quelle: XD1 }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: PG2, typ: zaehler, quelle: FC1, params: { bauform: dreipunkt } }
  - { id: FA1, typ: spd, quelle: FC1 }
  - { id: XD2, typ: hlak, quelle: PG1 }
  - { id: FB1, typ: rcd, quelle: XD2 }
  - { id: FC3, typ: ls, quelle: FB1 }
  - { id: FC2, typ: ls, quelle: FB1 }
  - { id: XD3, typ: klemmleiste, params: { klemmen: 9, belegung: "L, N, PE, L, N, PE, L, N, PE", abdeckplattenAn: "3 6 9" } }
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank
    felder:
      - { vorlage: ehz }
      - { vorlage: dreipunkt, aar: 1 }
      - vorlage: verteiler
        apz: true
        bloecke:
          - { reihen: 3, npe: oben }
          - { reihen: 2, npe: unten }
    belegung:
      - { ort: "1:4:1", id: PG1 }
      - { ort: "1:5:1", id: FC1 }
      - { ort: "3:1:1", id: FB1 }
      - { ort: "3:4:1", id: XD3 }
      - { ort: "3:5:11", breite: 2, text: Reserve }
`

describe('Schränke', () => {
  it('liest und schreibt die Schrankdaten verlustfrei', () => {
    const p = parseYaml(YAML)
    expect(p.schraenke).toHaveLength(1)
    const s = p.schraenke![0]
    expect(s.felder[1].aar).toBe(1)
    expect(s.felder[2].bloecke).toEqual([{ reihen: 3, npe: 'oben' }, { reihen: 2, npe: 'unten' }])
    const y = toYaml(p)
    expect(y).toContain('ort: "3:4:1"')
    expect(parseYaml(y).schraenke).toEqual(p.schraenke)
  })

  it('meldet Fehler in den Schrankdaten', () => {
    expect(() => parseYaml('schraenke: [{ nr: 1, art: kiste, felder: [{ vorlage: ehz }] }]')).toThrow(/art muss/)
    expect(() => parseYaml('schraenke: [{ nr: 1, art: verteiler, felder: [{ vorlage: ehz }] }]')).toThrow(/nur Felder mit vorlage verteiler/)
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: ehz }], belegung: [{ ort: "1-2", id: X }] }]')).toThrow(/Segment:Zeile:Teilung/)
  })

  it('zählt Zeilen je Segment von oben über alle Bereiche', () => {
    const p = parseYaml(YAML)
    const s = p.schraenke![0]
    expect(zeilen(s.felder[0], s).map((z) => z.bereich)).toEqual(['aar', 'aar', 'rfz', 'zaehlerfeld', 'nar'])
    expect(zeilen(s.felder[1], s).map((z) => z.bereich)).toEqual(['aar', 'zaehlerfeld', 'nar'])
    const v = zeilen(s.felder[2], s)
    expect(v.map((z) => z.bereich)).toEqual(['block', 'block', 'block', 'block', 'block', 'apz', 'apz'])
    expect(v[0].npeOben).toBeGreaterThan(0)
    expect(v[4].npeUnten).toBeGreaterThan(0)
  })

  it('prüft Zählerplätze, Sammelschienen und Überlappung', () => {
    const p = parseYaml(YAML)
    const s = p.schraenke![0]
    const ks = komponentenMap(p)
    expect(pruefen(s, ks, { seg: 2, zeile: 2, teil: 1 }, { id: 'PG2' })).toBe('')
    expect(pruefen(s, ks, { seg: 1, zeile: 4, teil: 2 }, { id: 'PG2' })).toMatch(/Dreipunkt/)
    expect(pruefen(s, ks, { seg: 1, zeile: 1, teil: 1 }, { id: 'PG2' })).toMatch(/Zählerplatz/)
    expect(pruefen(s, ks, { seg: 1, zeile: 5, teil: 4 }, { id: 'FA1' })).toBe('')
    expect(pruefen(s, ks, { seg: 1, zeile: 5, teil: 4 }, { id: 'FB1' })).toMatch(/Sammelschienen/)
    expect(pruefen(s, ks, { seg: 1, zeile: 5, teil: 4 }, { id: 'FC2' })).toBe('') // LS mit Adapter
    expect(pruefen(s, ks, { seg: 3, zeile: 1, teil: 2 }, { id: 'FC2' })).toMatch(/belegt \(FB1\)/)
    expect(pruefen(s, ks, { seg: 3, zeile: 1, teil: 12 }, { id: 'FB1' })).toMatch(/12 TE/)
  })

  it('rechnet Klemmleisten in mm und rastet an der Gerätekante ein', () => {
    const p = parseYaml(YAML)
    const k = p.komponenten.find((x) => x.id === 'XD3')!
    const m = klemmenMass(k)
    expect(m.ab).toEqual([3, 6, 9])
    expect(m.mm).toBeCloseTo(9 * 5.2 + 2 * 6 + 3 * 2.2)
    expect(teBreite(k)).toBe(Math.ceil(m.mm / TE))
    // LS direkt hinter der Klemmleiste (nicht im TE-Raster)
    const q = einbauen(p, 1, 'FC2', { seg: 3, zeile: 4, teil: Math.floor(m.mm / TE) + 1 }, m.mm)
    expect(fundort(q, 'FC2')!.eintrag.mm).toBeCloseTo(Math.round(m.mm * 10) / 10)
    expect(toYaml(q)).toMatch(/id: FC2, mm: 65\.4/)
    // davor geht nicht mehr
    expect(() => einbauen(q, 1, 'FC3', { seg: 3, zeile: 4, teil: 4 })).toThrow(/belegt/)
  })

  it('nimmt Belegungen beim Umbau mit und wirft heraus, was nicht passt', () => {
    const p = parseYaml(YAML)
    // ersten Block entfernen: XD3 (Block 2, Zeile 4) rückt auf Zeile 1, FB1 fällt heraus
    const r = umbauen(p, 1, (s, ids) => { s.felder[2].bloecke!.splice(0, 1); ids[2].splice(0, 1) })
    expect(r.raus).toEqual(['FB1'])
    expect(fundort(r.projekt, 'XD3')!.eintrag.ort).toBe('3:1:1')
    // Segmente tauschen
    const t = segmentVerschieben(p, 1, 2, 0)
    expect(fundort(t.projekt, 'FB1')!.eintrag.ort).toBe('1:1:1')
    expect(fundort(t.projekt, 'PG1')!.eintrag.ort).toBe('2:4:1')
  })

  it('führt Umbenennen, Entfernen und Neu nummerieren in der Belegung nach', () => {
    const p = parseYaml(YAML)
    const a = aktualisieren(p, 'FB1', { ...p.komponenten.find((k) => k.id === 'FB1')!, id: 'FB9' })
    expect(fundort(a, 'FB9')).toBeTruthy()
    expect(fundort(entfernen(p, ['FB1']), 'FB1')).toBeUndefined()
    expect(fundort(ausbauen(p, 'FB1'), 'FB1')).toBeUndefined()
    // FC3 vor FC2 einbauen: nach dem Nummerieren in Einbaureihenfolge heißt FC3 dann FC2 und umgekehrt
    let q = einbauen(p, 1, 'FC3', { seg: 3, zeile: 1, teil: 5 })
    q = einbauen(q, 1, 'FC2', { seg: 3, zeile: 1, teil: 6 })
    expect(einbaureihenfolge(q)).toEqual(['PG1', 'FC1', 'FB1', 'FC3', 'FC2', 'XD3'])
    const n = neuNummerieren(q, einbaureihenfolge(q))
    const o = (id: string) => ortLesen(fundort(n, id)!.eintrag.ort)
    expect(o('FC2')).toEqual({ seg: 3, zeile: 1, teil: 5 })
    expect(o('FC3')).toEqual({ seg: 3, zeile: 1, teil: 6 })
    expect(n.komponenten.find((k) => k.id === 'FC2')!.quelle).toBe('FB1')
  })
  it('fährt nach einem festgeschriebenen Kennzeichen mit dessen Nummer fort', () => {
    const p = parseYaml(YAML)
    let q = einbauen(p, 1, 'FC3', { seg: 3, zeile: 2, teil: 1 })
    q = einbauen(q, 1, 'FC2', { seg: 3, zeile: 2, teil: 2 })
    // erster LS der zweiten Reihe fest auf FC101
    q = aktualisieren(q, 'FC3', { ...q.komponenten.find((k) => k.id === 'FC3')!, id: 'FC101', fest: true })
    const n = neuNummerieren(q, einbaureihenfolge(q))
    expect(ortLesen(fundort(n, 'FC101')!.eintrag.ort)).toEqual({ seg: 3, zeile: 2, teil: 1 })
    expect(ortLesen(fundort(n, 'FC102')!.eintrag.ort)).toEqual({ seg: 3, zeile: 2, teil: 2 })
    expect(n.komponenten.some((k) => k.id === 'FC1' && k.typ === 'sls')).toBe(true)
  })
})
