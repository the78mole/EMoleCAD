import { describe, expect, it } from 'vitest'
import { aktualisieren, entfernen, neuNummerieren } from '../model/ops'
import {
  MAX_KLEMMEN, TE, ausbauen, einbauen, einbauPraefixe, einbaureihenfolge, einrasten, fundort, klemmenMass, komponentenMap, ortLesen, pruefen, schrankMeldungen, segmentVerschieben, teBreite, umbauen, zeilen,
} from '../model/schrank'
import { parseYaml, toYaml } from '../model/yaml'
import { analysiere } from '../model/analyse'
import { schrankOrte, zeichnePlan } from '../schematic/render'
import { textBreite } from '../schematic/svg'
import type { Projekt } from '../model/types'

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
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: verteiler, aar: 1 }] }]')).toThrow(/aar gibt es nur/)
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: ehz, apz: true }] }]')).toThrow(/apz gibt es nur/)
    expect(() => parseYaml('schraenke: [{ nr: 1, art: verteiler, felder: [{ vorlage: verteiler, aufsatz: 2 }] }]')).toThrow(/aufsatz gibt es nur/)
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: ehz }], belegung: [{ ort: "1:1:1", id: A1 }, { ort: "1:2:1", id: A1 }] }]')).toThrow(/doppelt eingebaut/)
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

  it('kennt Felder ohne AAR und leere Blöcke', () => {
    const y = `schraenke:
  - nr: 1
    felder:
      - { vorlage: ehz, aar: 0 }
      - vorlage: verteiler
        bloecke:
          - { reihen: 2, npe: oben }
          - { reihen: 3, leer: true }
          - { reihen: 1, npe: keine }
    belegung:
      - { ort: "2:4:1", breite: 2, text: Reserve }
`
    const p = parseYaml(y)
    const s = p.schraenke![0]
    expect(s.felder[0].aar).toBe(0)
    expect(s.felder[1].bloecke![1]).toEqual({ reihen: 3, npe: 'keine', leer: true })
    expect(zeilen(s.felder[0], s).map((z) => z.bereich)).toEqual(['rfz', 'zaehlerfeld', 'nar'])
    const v = zeilen(s.felder[1], s)
    expect(v.map((z) => z.art)).toEqual(['reihe', 'reihe', 'leer', 'reihe'])
    // Verteilerfeld so hoch wie das Zählerfeld ohne AAR (750 mm); der leere Block hat die Höhe von 3 Reihen
    expect(v.reduce((a, z) => a + z.h, 0)).toBeCloseTo(750)
    expect(v[2].h).toBeCloseTo(v[3].h * 3)
    const ks = komponentenMap(p)
    expect(pruefen(s, ks, { seg: 2, zeile: 3, teil: 1 }, { breite: 1 })).toBe('Leerer Block')
    const out = toYaml(p)
    expect(out).toContain('aar: 0')
    expect(out).toContain('leer: true')
    expect(parseYaml(out).schraenke).toEqual(p.schraenke)
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: ehz, aar: 3 }] }]')).toThrow(/aar/)
  })

  it('kennt Verteilerblöcke statt AAR im Zählerfeld (ältere Schränke)', () => {
    const y = `komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: PG1, typ: zaehler, quelle: XD1, params: { bauform: dreipunkt } }
  - { id: FC1, typ: ls, quelle: PG1 }
  - { id: FC2, typ: ls, quelle: PG1 }
schraenke:
  - nr: 1
    felder:
      - vorlage: dreipunkt
        bloecke:
          - { reihen: 2, npe: oben }
      - vorlage: verteiler
        bloecke:
          - { reihen: 2, npe: oben }
    belegung:
      - { ort: "1:1:1", id: FC1 }
      - { ort: "1:2:3", id: FC2 }
      - { ort: "1:3:1", id: PG1 }
`
    const p = parseYaml(y)
    const s = p.schraenke![0]
    const z = zeilen(s.felder[0], s)
    expect(z.map((x) => x.bereich)).toEqual(['block', 'block', 'zaehlerfeld', 'nar'])
    expect(z[0].npeOben).toBeGreaterThan(0)
    expect(z[0].name).toBe('Verteilerblock 1')
    // 2 Reihen + N/PE passen in die Höhe des AAR: Zählerfeld bleibt 1050 mm, das Verteilerfeld daneben auch
    expect(z.reduce((a, x) => a + x.h, 0)).toBeCloseTo(1050)
    expect(zeilen(s.felder[1], s).reduce((a, x) => a + x.h, 0)).toBeCloseTo(1050)
    expect(schrankMeldungen(p)).toEqual([])
    const ks = komponentenMap(p)
    expect(pruefen(s, ks, { seg: 1, zeile: 1, teil: 1 }, { id: 'PG1' })).toMatch(/Zählerplatz/)
    expect(fundort(p, 'FC2')?.ort).toEqual({ seg: 1, zeile: 2, teil: 3 })
    // viele Reihen: der Bereich wächst (mind. 125 mm je Reihe), Nachbarfelder wachsen mit
    const q = parseYaml(y.replace('- { reihen: 2, npe: oben }\n      - vorlage: verteiler', '- { reihen: 4, npe: oben }\n      - vorlage: verteiler'))
    const t = q.schraenke![0]
    expect(zeilen(t.felder[0], t).reduce((a, x) => a + x.h, 0)).toBeCloseTo(750 + 4 * 125 + 50)
    // YAML: bloecke statt aar, Rundreise; beides zusammen ist ein Fehler
    const out = toYaml(p)
    expect(parseYaml(out).schraenke).toEqual(p.schraenke)
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: ehz, aar: 1, bloecke: [{ reihen: 2 }] }] }]')).toThrow(/entweder aar oder bloecke/)
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: leer, bloecke: [{ reihen: 2 }] }] }]')).toThrow(/bloecke/)
    expect(() => parseYaml('schraenke: [{ nr: 1, felder: [{ vorlage: ehz, aar: 2, bloecke: [{ reihen: 2 }] }] }]')).toThrow(/entweder aar oder bloecke/)
    // zurück zum AAR: Geräte wandern in die AAR-Reihe gleicher Nummer
    const r = umbauen(p, 1, (x) => { delete x.felder[0].bloecke })
    expect(r.raus).toEqual([])
    expect(zeilen(r.projekt.schraenke![0].felder[0], r.projekt.schraenke![0]).map((x) => x.bereich)).toEqual(['aar', 'aar', 'zaehlerfeld', 'nar'])
    expect(fundort(r.projekt, 'FC2')?.ort).toEqual({ seg: 1, zeile: 2, teil: 3 })
    // ohne AAR passen sie nicht mehr: raus und nicht mehr eingebaut
    const r0 = umbauen(p, 1, (x) => { delete x.felder[0].bloecke; x.felder[0].aar = 0 })
    expect(r0.raus.sort()).toEqual(['FC1', 'FC2'])
    expect(fundort(r0.projekt, 'FC1')).toBeUndefined()
    expect(fundort(r0.projekt, 'FC2')).toBeUndefined()
    expect(fundort(r0.projekt, 'PG1')?.ort).toEqual({ seg: 1, zeile: 1, teil: 1 })
    // AAR 1 Reihe → Verteilerblöcke: das Gerät bleibt in Reihe 1
    const a = parseYaml(y.replace('bloecke:\n          - { reihen: 2, npe: oben }\n      - vorlage: verteiler', 'aar: 1\n      - vorlage: verteiler').replace('      - { ort: "1:2:3", id: FC2 }\n', '').replace('"1:3:1", id: PG1', '"1:2:1", id: PG1'))
    expect(schrankMeldungen(a)).toEqual([])
    const ra = umbauen(a, 1, (x) => { delete x.felder[0].aar; x.felder[0].bloecke = [{ reihen: 2, npe: 'oben' }] })
    expect(ra.raus).toEqual([])
    expect(fundort(ra.projekt, 'FC1')?.ort).toEqual({ seg: 1, zeile: 1, teil: 1 })
    expect(fundort(ra.projekt, 'PG1')?.ort).toEqual({ seg: 1, zeile: 3, teil: 1 })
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

  it('kennt NAR mit Hutschiene oder frei (NH-Sicherungen)', () => {
    const y = YAML.replace('- { vorlage: ehz }', '- { vorlage: ehz, nar: hutschiene }').replace('- { vorlage: dreipunkt, aar: 1 }', '- { vorlage: dreipunkt, aar: 1, nar: frei }')
      .replace('  - { id: FA1, typ: spd, quelle: FC1 }', '  - { id: FA1, typ: spd, quelle: FC1 }\n  - { id: FC9, typ: sicherung, quelle: XD1, params: { bauform: NH00, nennstrom: 63 } }')
    const p = parseYaml(y)
    const s = p.schraenke![0]
    const ks = komponentenMap(p)
    const nar1 = zeilen(s.felder[0], s).at(-1)!, nar2 = zeilen(s.felder[1], s).at(-1)!
    expect([nar1.name, nar1.sammelschiene, nar1.frei]).toEqual(['NAR · Hutschiene', undefined, undefined])
    expect([nar2.name, nar2.frei, nar2.h]).toEqual(['NAR · frei', true, 300])
    // auf der Hutschiene braucht der LS keinen Adapter und auch ein RCD ist erlaubt
    expect(pruefen(s, ks, { seg: 1, zeile: 5, teil: 4 }, { id: 'FB1' })).toBe('')
    expect(teBreite(ks.get('FC9')!)).toBe(6)
    expect(pruefen(s, ks, { seg: 2, zeile: 3, teil: 1 }, { id: 'FC9' })).toBe('')
    const y2 = toYaml(p)
    expect(y2).toMatch(/nar: hutschiene/)
    expect(y2).toMatch(/nar: frei/)
    expect(parseYaml(y2).schraenke![0].felder.map((f) => f.nar)).toEqual([ 'hutschiene', 'frei', undefined])
    expect(() => parseYaml(YAML.replace('- { vorlage: ehz }', '- { vorlage: ehz, nar: kupfer }'))).toThrow(/nar muss/)
  })

  it('erlaubt NH-Sicherungen direkt auf den Sammelschienen', () => {
    const p = parseYaml(YAML.replace('  - { id: FA1, typ: spd, quelle: FC1 }', '  - { id: FA1, typ: spd, quelle: FC1 }\n  - { id: FC9, typ: sicherung, quelle: XD1, params: { bauform: NH00 } }\n  - { id: FC8, typ: sicherung, quelle: XD1 }'))
    const s = p.schraenke![0]
    const ks = komponentenMap(p)
    expect(pruefen(s, ks, { seg: 1, zeile: 5, teil: 4 }, { id: 'FC9' })).toBe('')
    expect(pruefen(s, ks, { seg: 1, zeile: 5, teil: 4 }, { id: 'FC8' })).toMatch(/Sammelschienen/)
  })

  it('rechnet Klemmleisten in mm und rastet an der Gerätekante ein', () => {
    const p = parseYaml(YAML)
    const k = p.komponenten.find((x) => x.id === 'XD3')!
    const m = klemmenMass(k)
    expect(m.ab).toEqual([3, 6, 9])
    expect(m.mm).toBeCloseTo(9 * 5.2 + 2 * 6 + 3 * 2.2)
    expect(teBreite(k)).toBe(Math.ceil(m.mm / TE))
    // Maus knapp rechts neben der Klemmleiste: LS rastet an deren rechter Kante ein (nicht im TE-Raster)
    const s = p.schraenke![0]
    const r = einrasten(s, komponentenMap(p), 3, 4, m.mm + 12, { id: 'FC2' })
    expect(r).toMatchObject({ teil: Math.floor(m.mm / TE) + 1, fehler: '', kante: true })
    expect(r.mm).toBeCloseTo(m.mm)
    // weit weg davon: TE-Raster
    expect(einrasten(s, komponentenMap(p), 3, 4, 9.5 * TE, { id: 'FC2' })).toEqual({ teil: 10, mm: undefined, fehler: '', kante: false })
    const q = einbauen(p, 1, 'FC2', { seg: 3, zeile: 4, teil: r.teil }, r.mm)
    const zurueck = fundort(parseYaml(toYaml(q)), 'FC2')!
    expect(zurueck.eintrag.ort).toBe(`3:4:${r.teil}`)
    expect(zurueck.eintrag.mm).toBe(65.4)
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
    expect(fundort(a, 'FB9')!.eintrag.ort).toBe('3:1:1')
    expect(fundort(a, 'FB1')).toBeUndefined()
    expect(a.schraenke![0].belegung!.filter((e) => e.id === 'FB9')).toHaveLength(1)
    expect(fundort(entfernen(p, ['FB1']), 'FB1')).toBeUndefined()
    expect(fundort(ausbauen(p, 'FB1'), 'FB1')).toBeUndefined()
    // FC3 vor FC2 einbauen: nach dem Nummerieren in Einbaureihenfolge heißt FC3 dann FC1, FC2 bleibt FC2
    // (der SLS FC1 auf der Sammelschiene bekommt das Präfix 0 und heißt FC01)
    let q = einbauen(p, 1, 'FC3', { seg: 3, zeile: 1, teil: 5 })
    q = einbauen(q, 1, 'FC2', { seg: 3, zeile: 1, teil: 6 })
    expect(einbaureihenfolge(q)).toEqual(['PG1', 'FC1', 'FB1', 'FC3', 'FC2', 'XD3'])
    const n = neuNummerieren(q, einbaureihenfolge(q))
    const o = (id: string) => ortLesen(fundort(n, id)!.eintrag.ort)
    expect(n.komponenten.find((k) => k.id === 'FC01')!.typ).toBe('sls')
    expect(o('FC1')).toEqual({ seg: 3, zeile: 1, teil: 5 })
    expect(o('FC2')).toEqual({ seg: 3, zeile: 1, teil: 6 })
    expect(n.komponenten.find((k) => k.id === 'FC1')!.quelle).toBe('FB1')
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
    expect(n.komponenten.some((k) => k.id === 'FC01' && k.typ === 'sls')).toBe(true)
  })
  it('spart ein festgeschriebenes Kennzeichen mit fest: aussparen nur aus', () => {
    const p = parseYaml(YAML)
    let q = einbauen(p, 1, 'FC3', { seg: 3, zeile: 1, teil: 5 })
    q = einbauen(q, 1, 'FC2', { seg: 3, zeile: 1, teil: 6 })
    // erster LS fest auf FC100 (z. B. Wechselrichter), der zweite soll trotzdem FC1 werden
    q = aktualisieren(q, 'FC3', { ...q.komponenten.find((k) => k.id === 'FC3')!, id: 'FC100', fest: 'aussparen' })
    const n = neuNummerieren(q, einbaureihenfolge(q))
    expect(ortLesen(fundort(n, 'FC100')!.eintrag.ort)).toEqual({ seg: 3, zeile: 1, teil: 5 })
    expect(ortLesen(fundort(n, 'FC1')!.eintrag.ort)).toEqual({ seg: 3, zeile: 1, teil: 6 })
    // kollidiert die Nummer, wird sie übersprungen: der zweite LS fest als FC1, der erste wird dann FC2
    let r = aktualisieren(n, 'FC100', { ...n.komponenten.find((k) => k.id === 'FC100')!, fest: undefined })
    r = aktualisieren(r, 'FC1', { ...r.komponenten.find((k) => k.id === 'FC1')!, fest: 'aussparen' })
    const m = neuNummerieren(r, einbaureihenfolge(r))
    expect(ortLesen(fundort(m, 'FC2')!.eintrag.ort)).toEqual({ seg: 3, zeile: 1, teil: 5 })
    expect(ortLesen(fundort(m, 'FC1')!.eintrag.ort)).toEqual({ seg: 3, zeile: 1, teil: 6 })
    // YAML: fest: aussparen bleibt erhalten, fest: true wie bisher, andere Werte sind ein Fehler
    expect(parseYaml(toYaml(n)).komponenten.find((k) => k.id === 'FC100')!.fest).toBe('aussparen')
    expect(toYaml(n)).toMatch(/fest: aussparen/)
    expect(parseYaml(YAML.replace('{ id: FC1, typ: sls, quelle: XD1 }', '{ id: FC1, typ: sls, quelle: XD1, fest: true }')).komponenten[1].fest).toBe(true)
    expect(() => parseYaml(YAML.replace('{ id: FC1, typ: sls, quelle: XD1 }', '{ id: FC1, typ: sls, quelle: XD1, fest: weiter }'))).toThrow(/aussparen/)
  })
  it('meldet unbekannte Geräte, ungültige Plätze und Überlappungen', () => {
    const p = parseYaml(YAML.replace('{ ort: "3:4:1", id: XD3 }', '{ ort: "9:1:1", id: XD3 }').replace('{ ort: "1:4:1", id: PG1 }', '{ ort: "1:4:1", id: PG9 }'))
    const m = schrankMeldungen(p).map((x) => x.text)
    expect(m.some((t) => /PG9.*gibt es nicht/.test(t))).toBe(true)
    expect(m.some((t) => /XD3 gilt als nicht eingebaut/.test(t))).toBe(true)
    expect(fundort(p, 'XD3')).toBeUndefined()
    // FB1 wird 4-polig und damit breiter: überlappt dann nichts, aber 12 TE-Ende wird geprüft
    const q = einbauen(parseYaml(YAML), 1, 'FC2', { seg: 3, zeile: 1, teil: 5 })
    const breiter = { ...q, komponenten: q.komponenten.map((k) => (k.id === 'FB1' ? { ...k, params: { te: 6 } } : k)) }
    expect(schrankMeldungen(breiter).some((x) => /FC2 passt nicht|FB1 passt nicht/.test(x.text))).toBe(true)
  })

  it('begrenzt Klemmenanzahl und Maße', () => {
    const k = { id: 'XD9', typ: 'klemmleiste', params: { klemmen: 1e9, endklemmeBreite: -50, abdeckplatteDicke: -3 } }
    const m = klemmenMass(k)
    expect(m.n).toBe(MAX_KLEMMEN)
    expect(m.ehb).toBe(0)
    expect(m.abb).toBe(0)
  })
})

describe('Schrankrahmen im Plan', () => {
  it('zeichnet je Schrank einen Strichpunkt-Rahmen „+nr name“, auch um die Einspeisekette', () => {
    const p = parseYaml(YAML)
    expect(schrankOrte(p.schraenke).get('PG1')).toBe('+1 Zählerschrank')
    // Eintrag auf einem Platz, den es nicht gibt, bekommt keinen Rahmen
    expect(schrankOrte([{ nr: 2, art: 'verteiler', felder: [{ vorlage: 'verteiler', bloecke: [{ reihen: 1, npe: 'oben' }] }], belegung: [{ ort: '1:5:1', id: 'FC3' }] }]).has('FC3')).toBe(false)
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const svg = zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz, schraenke: p.schraenke }).inhalt
      const rahmen = svg.match(/>\+1 Zählerschrank</g) ?? []
      expect(rahmen.length).toBeGreaterThanOrEqual(2) // Einspeisekette und Verteilung
      expect(zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz }).inhalt).not.toContain('+1 Zählerschrank')
    }
  })

  it('legt die Rahmenbeschriftung nicht über Leitungen, die die Rahmenlinie kreuzen', () => {
    const p = parseYaml(YAML)
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const svg = zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz, schraenke: p.schraenke }).inhalt
      const linien = [...svg.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"/g)].map((m) => m.slice(1).map(Number))
      // geführte Leitungen als Pfad (M/L/H/V) in Strecken zerlegen
      for (const [, d] of svg.matchAll(/<path d="([MLHV\d.\s-]+)"/g)) {
        let x = 0, y = 0
        for (const [, c, w] of d.matchAll(/([MLHV])([^MLHV]*)/g)) {
          const n = w.trim().split(/\s+/).map(Number)
          const [nx, ny] = c === 'H' ? [n[0], y] : c === 'V' ? [x, n[0]] : [n[0], n[1]]
          if (c !== 'M') linien.push([x, y, nx, ny])
          x = nx; y = ny
        }
      }
      const texte = [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"[^>]*>\+1 Zählerschrank</g)]
      expect(texte.length).toBeGreaterThanOrEqual(2)
      for (const m of texte) {
        if (m[0].includes('rotate(')) continue
        const x = Number(m[1]), y = Number(m[2]), b = textBreite('+1 Zählerschrank', 1.6, true)
        const getroffen = linien.filter(([x1, y1, x2, y2]) => Math.max(x1, x2) >= x && Math.min(x1, x2) <= x + b && Math.max(y1, y2) >= y - 1.2 && Math.min(y1, y2) <= y)
        expect(getroffen, `${modus} bei x=${x}`).toEqual([])
      }
    }
  })

  it('nimmt `ort` am Gerät vor dem Schrank und rahmt nur einbaubare Geräte', () => {
    const p = parseYaml(YAML.replace('{ id: PG1, typ: zaehler, quelle: FC1 }', '{ id: PG1, typ: zaehler, quelle: FC1, params: { ort: "+9 Wandlerschrank" } }'))
    const svg = zeichnePlan(analysiere(p), { modus: 'einpolig', farbig: true, netz: p.netz, schraenke: p.schraenke }).inhalt
    expect(svg).toContain('+9 Wandlerschrank')
    // Verbraucher im Schrank (nur per YAML möglich) bekommt keinen Rahmen
    const q = parseYaml(YAML.replace('  - { id: XD3, typ: klemmleiste', '  - { id: EA1, typ: verbraucher, quelle: FC3 }\n  - { id: XD3, typ: klemmleiste').replace('{ ort: "3:4:1", id: XD3 }', '{ ort: "3:4:1", id: EA1 }'))
    const r = zeichnePlan(analysiere(q), { modus: 'einpolig', farbig: true, netz: q.netz, schraenke: q.schraenke }).inhalt
    const ohne = { ...q, schraenke: q.schraenke!.map((x) => ({ ...x, belegung: x.belegung!.filter((e) => e.id !== 'EA1') })) }
    const r0 = zeichnePlan(analysiere(ohne), { modus: 'einpolig', farbig: true, netz: q.netz, schraenke: ohne.schraenke }).inhalt
    expect(r).toBe(r0)
  })
})

describe('Schrankblätter', () => {
  it('erzeugt Frontansicht und Beschriftungsstreifen je belegtem Schrank', async () => {
    const { schrankSeiten, streifen, frontMassstab, zeichneFront } = await import('../schematic/schrankBlatt')
    const { VORLAGEN, zeichenflaeche } = await import('../schematic/blatt')
    const p = parseYaml(YAML)
    const s = p.schraenke![0]
    const ks = komponentenMap(p)
    const st = streifen(s, ks)
    // belegte Reihen: NAR 1:5, Block 3:1, 3:4, 3:5
    expect(st.map((x) => x.titel.split(' · ')[1])).toEqual(['Reihe 1-1:5', 'Reihe 1-3:1', 'Reihe 1-3:4', 'Reihe 1-3:5'])
    expect(st[0].breite).toBeCloseTo(12 * TE)
    expect(st[0].etiketten[0]).toMatchObject({ x: 0, w: 3 * TE, oben: 'FC1' })
    expect(st[3].etiketten[0]).toMatchObject({ x: 10 * TE, w: 2 * TE, oben: 'Reserve' })
    // zu breite Reihe in Stücke zu ganzen TE geteilt
    const halb = streifen(s, ks, 6.5 * TE)
    expect(halb.filter((x) => x.titel.includes('1-3:5'))).toHaveLength(1)
    expect(halb.find((x) => x.titel.includes('1-3:5'))!.titel).toContain('Teil 2/2, TE 7–12')
    const a3 = VORLAGEN.find((v) => v.id === 'a3')!
    const fl = zeichenflaeche(a3)
    expect(frontMassstab(s, fl.w, fl.h)).toBe(5)
    expect(frontMassstab(s, fl.w, 200)).toBe(10)
    // passt kein üblicher Maßstab, wird weiter verkleinert statt abgeschnitten
    const n = frontMassstab(s, 6, 20)
    const klein = zeichneFront(s, ks, n)
    expect(klein.breite).toBeLessThanOrEqual(6)
    expect(klein.hoehe).toBeLessThanOrEqual(20)
    const seiten = schrankSeiten(p, a3)
    expect(seiten).toHaveLength(2)
    const b = seiten[0](3, 4)
    expect(b.breite).toBe(420)
    expect(b.svg).toContain('Schrankansicht +1 Zählerschrank')
    expect(b.svg).toContain('3 / 4')
    expect(seiten[1](4, 4).svg).toContain('Beschriftungsstreifen')
    // ohne Belegung bzw. nur mit veralteten Plätzen keine Blätter
    expect(schrankSeiten({ ...p, schraenke: [{ ...s, belegung: [{ ort: '9:1:1', id: 'FC1' }] }] }, a3)).toHaveLength(0)
    expect(schrankSeiten({ ...p, schraenke: [{ ...s, belegung: [] }] }, a3)).toHaveLength(0)
  })
})

describe('Zählerbauch und freie Zählerplätze', () => {
  const Y = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: PG1, typ: zaehler, quelle: XD1, params: { bauform: dreipunkt } }
  - { id: PG2, typ: zaehler, quelle: XD1 }
  - { id: KE1, typ: smgw }
  - { id: KE2, typ: steuerbox }
  - { id: FC1, typ: ls, quelle: XD1 }
  - { id: QB1, typ: trennschalter, quelle: XD1, params: { te: 6 } }
schraenke:
  - nr: 1
    art: zaehlerschrank
    felder: [{ vorlage: dreipunkt }, { vorlage: ehz }]
`
  it('Dreipunkt-Platz hat Zähler (1) und zwei Bauchplätze (2, 3)', async () => {
    const { plaetze } = await import('../model/schrank')
    const p = parseYaml(Y)
    const s = p.schraenke![0]
    const z = zeilen(s.felder[0], s)[2]
    expect(plaetze(z).map((x) => x.art)).toEqual(['zaehler', 'bauch', 'bauch'])
    const ks = komponentenMap(p)
    const o = (teil: number) => ({ seg: 1, zeile: 3, teil })
    expect(pruefen(s, ks, o(1), { id: 'PG1' })).toBe('')
    expect(pruefen(s, ks, o(2), { id: 'KE1' })).toBe('')
    // ohne Typ-Einschränkung, auch ohne Zähler auf Platz 1
    expect(pruefen(s, ks, o(3), { id: 'FC1' })).toBe('')
    expect(pruefen(s, ks, o(2), { id: 'PG1' })).toMatch(/nicht in den Zählerbauch/)
    expect(pruefen(s, ks, o(3), { id: 'QB1' })).toMatch(/zu breit für den Zählerbauch/)
    expect(pruefen(s, ks, o(4), { id: 'KE1' })).toBe('Platz fehlt')
    // Grenze der Breite = nutzbare Breite der kurzen Hutschiene (87 mm Bauch - 2 x 4 mm Rand)
    expect(pruefen(s, ks, o(2), { breite: 4 })).toBe('')
    expect(pruefen(s, ks, o(2), { breite: 5 })).toMatch(/zu breit für den Zählerbauch \(79 mm\)/)
    // freier eHZ-Platz nimmt andere Geräte auf, Zähler weiter nur passend
    expect(pruefen(s, ks, { seg: 2, zeile: 4, teil: 2 }, { id: 'KE2' })).toBe('')
    expect(pruefen(s, ks, { seg: 2, zeile: 4, teil: 1 }, { id: 'PG1' })).toMatch(/Dreipunkt-Platz/)
    let q = einbauen(p, 1, 'PG1', o(1))
    q = einbauen(q, 1, 'KE1', o(2))
    q = einbauen(q, 1, 'KE2', o(3))
    expect(fundort(q, 'KE2')!.ort).toEqual(o(3))
    expect(einbaureihenfolge(q).slice(0, 3)).toEqual(['PG1', 'KE1', 'KE2'])
    const { schrankSeiten } = await import('../schematic/schrankBlatt')
    const { VORLAGEN } = await import('../schematic/blatt')
    const svg = schrankSeiten(q, VORLAGEN[0])[0](1, 1).svg
    expect(svg).toContain('>KE1<')
    expect(svg).toContain('>KE2<')
    // Zähler im Bauch (z. B. aus dem YAML) wird nicht als eingebauter Zähler gezeichnet
    const falsch = { ...q, schraenke: [{ ...q.schraenke![0], belegung: [{ ort: '1:3:2', id: 'PG1' }] }] }
    expect(schrankMeldungen(falsch).map((m) => m.text).join()).toMatch(/nicht in den Zählerbauch/)
    expect(schrankSeiten(einbauen(p, 1, 'KE1', o(2)), VORLAGEN[0])[0](1, 1).svg).toContain('Platz 3 Zählerbauch')
  })
})

describe('Präfix für Sammelschiene und Zählerplätze', () => {
  /** Ort der ersten Zeile eines Bereichs in Segment seg */
  const zeileVon = (p: Projekt, seg: number, pruef: (z: ReturnType<typeof zeilen>[number]) => boolean) =>
    zeilen(p.schraenke![0].felder[seg - 1], p.schraenke![0]).findIndex(pruef) + 1
  const aufbau = (praefix?: string) => {
    let p = parseYaml(YAML.replace('    art: zaehlerschrank\n', `    art: zaehlerschrank\n${praefix ?? ''}`))
    p = { ...p, komponenten: [...p.komponenten, { id: 'KE1', typ: 'smgw', quelle: 'FC1' }] }
    const nar = zeileVon(p, 1, (z) => z.bereich === 'nar')
    const platz = zeileVon(p, 2, (z) => z.platz === 'dreipunkt')
    p = einbauen(p, 1, 'FA1', { seg: 1, zeile: nar, teil: 4 })
    p = einbauen(p, 1, 'PG2', { seg: 2, zeile: platz, teil: 1 })
    p = einbauen(p, 1, 'KE1', { seg: 2, zeile: platz, teil: 2 })
    return p
  }
  it('Sammelschiene und Zählerbauch bekommen Präfix 0, Zähler und Reihen nicht', () => {
    const p = aufbau()
    expect(einbauPraefixe(p)).toEqual(new Map([['PG1', ''], ['FC1', '0'], ['FA1', '0'], ['PG2', ''], ['KE1', '0'], ['FB1', ''], ['XD3', '']]))
    const n = neuNummerieren(p, einbaureihenfolge(p))
    const typ = (id: string) => n.komponenten.find((k) => k.id === id)?.typ
    expect(typ('FC01')).toBe('sls')
    expect(typ('FA01')).toBe('spd')
    expect(typ('KE01')).toBe('smgw')
    expect(typ('PG1')).toBe('zaehler')
    expect(typ('PG2')).toBe('zaehler')
    expect(typ('FB1')).toBe('rcd')
    // nicht eingebaute LS zählen ohne Präfix ab 1
    expect(typ('FC1')).toBe('ls')
    // Belegung zieht mit
    expect(fundort(n, 'KE01')).toBeDefined()
  })
  it('Präfix je Bereich einstellbar, leer = ohne', () => {
    const p = aufbau('    praefix: { nar: "", zaehlerplatz: "9" }\n')
    expect(p.schraenke![0].praefix).toEqual({ nar: '', zaehlerplatz: '9' })
    const n = neuNummerieren(p, einbaureihenfolge(p))
    expect(n.komponenten.find((k) => k.typ === 'sls')!.id).toBe('FC1')
    expect(n.komponenten.find((k) => k.typ === 'smgw')!.id).toBe('KE91')
    // verlustfrei geschrieben
    expect(parseYaml(toYaml(n)).schraenke![0].praefix).toEqual({ nar: '', zaehlerplatz: '9' })
  })
  it('vergibt kein Kennzeichen doppelt, wenn Präfix und Nummer zusammenfallen', () => {
    const p = aufbau('    praefix: { nar: "1" }\n')
    // FC mit Präfix 1 → FC11; zehn LS ohne Präfix dürfen FC11 nicht noch einmal bekommen
    const ls = Array.from({ length: 12 }, (_, i) => ({ id: `FC${20 + i}`, typ: 'ls', quelle: 'FB1' }))
    const n = neuNummerieren({ ...p, komponenten: [...p.komponenten, ...ls] }, einbaureihenfolge(p))
    const ids = n.komponenten.map((k) => k.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(n.komponenten.find((k) => k.typ === 'sls')!.id).toBe('FC11')
  })
  it('prüft das Präfix im YAML', () => {
    const mit = (x: string) => () => parseYaml(YAML.replace('    art: zaehlerschrank\n', `    art: zaehlerschrank\n    praefix: ${x}\n`))
    expect(mit('{ nar: "N" }')).toThrow(/Ziffern/)
    // ohne Anführungszeichen gingen führende Nullen verloren (007 → 7)
    expect(mit('{ nar: 007 }')).toThrow(/Anführungszeichen/)
    expect(mit('{ nar: "007" }')().schraenke![0].praefix).toEqual({ nar: '007' })
  })
  it('Präfix aus dem Modell mit Sonderzeichen bricht nicht ab', () => {
    const p = aufbau()
    // nur die Ziffern zählen: "[7" → Präfix 7
    p.schraenke![0].praefix = { nar: '[7' }
    const n = neuNummerieren(p, einbaureihenfolge(p))
    expect(n.komponenten.find((k) => k.typ === 'sls')!.id).toBe('FC71')
  })
  it('festes Kennzeichen setzt die Zählung seiner Gruppe fort, auch ohne Präfix', () => {
    let p = aufbau()
    // SPD fest als FA05 (mit Präfix) → nächstes Gerät mit Präfix wäre FA06
    p = aktualisieren(p, 'FA1', { ...p.komponenten.find((k) => k.id === 'FA1')!, id: 'FA05', fest: true })
    p = { ...p, komponenten: [...p.komponenten, { id: 'FA9', typ: 'spd', quelle: 'FC1' }] }
    const nar = zeileVon(p, 1, (z) => z.bereich === 'nar')
    p = einbauen(p, 1, 'FA9', { seg: 1, zeile: nar, teil: 8 })
    let n = neuNummerieren(p, einbaureihenfolge(p))
    expect(n.komponenten.find((k) => k.id === 'FA06')).toBeDefined()
    // altes festes Kennzeichen ohne Präfix (FA5) zählt in der Gruppe ohne Präfix, die SPD mit Präfix beginnen bei FA01
    p = aktualisieren(p, 'FA05', { ...p.komponenten.find((k) => k.id === 'FA05')!, id: 'FA5', fest: true })
    // dazu eine nicht eingebaute SPD ohne Präfix: folgt auf FA5
    p = { ...p, komponenten: [...p.komponenten, { id: 'FA30', typ: 'spd', quelle: 'FC1' }] }
    n = neuNummerieren(p, einbaureihenfolge(p))
    expect(n.komponenten.map((k) => k.id)).toEqual(expect.arrayContaining(['FA5', 'FA01', 'FA6']))
  })
})
