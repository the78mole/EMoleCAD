import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { typDef } from '../model/library'
import { aktualisieren, entfernen } from '../model/ops'
import { schrankMeldungen } from '../model/schrank'
import { parseYaml, toYaml } from '../model/yaml'
import { VORLAGEN } from '../schematic/blatt'
import { abschnitt, alleMappen, mappe, mappenListen, umbrechen, type MappenOptionen, type MappenZeile } from '../schematic/mappe'

const YAML = `
projekt: { titel: Mappen }
netz: { form: TN-C-S, spannung: 400, frequenz: 50 }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: WD1, typ: sammelschiene, quelle: XD1 }
  - { id: FA1, typ: spd, quelle: WD1 }
  - { id: FC1, typ: sls, quelle: WD1, params: { nennstrom: 50 } }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: XD2, typ: hlak, quelle: PG1 }
  - { id: FB1, typ: rcd, name: FI EG, quelle: XD2 }
  - { id: FC5, typ: ls, quelle: FB1, phase: L1, params: { charakteristik: B, nennstrom: 16 } }
  - { id: XD5, typ: verbraucher, name: Steckdosen Küche, quelle: FC5, params: { verwendung: Steckdosen } }
  - { id: XD9, typ: klemmleiste, quelle: FB1 }
  - { id: FC20, typ: ls, quelle: XD2, pole: 3, params: { charakteristik: B, nennstrom: 32 } }
  - { id: UC1, typ: unterverteilung, name: UV OG, quelle: FC20 }
  - { id: FB10, typ: rcd, name: FI OG, quelle: UC1 }
  - { id: FC21, typ: ls, quelle: FB10, phase: L1 }
  - { id: XD21, typ: verbraucher, name: Steckdosen Büro, quelle: FC21, params: { verwendung: Steckdosen } }
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank
    felder:
      - { vorlage: ehz }
      - { vorlage: verteiler, bloecke: [{ reihen: 4, npe: oben }] }
    belegung:
      - { ort: "1:4:1", id: PG1 }
      - { ort: "1:5:1", id: FC1 }
      - { ort: "1:5:4", id: FA1 }
      - { ort: "2:1:1", id: FB1 }
      - { ort: "2:1:5", id: FC5 }
      - { ort: "2:1:6", id: XD9 }
      - { ort: "2:2:1", id: FC20 }
  - nr: 2
    name: UV OG
    art: verteiler
    uv: UC1
    felder:
      - { vorlage: verteiler, bloecke: [{ reihen: 2, npe: oben }] }
    belegung:
      - { ort: "1:1:1", id: FB10 }
      - { ort: "1:1:5", id: FC21 }
`

const OPT: MappenOptionen = { vorlage: VORLAGEN[0], modi: ['einpolig'], farbig: false, tabelle: true, maxAbgaenge: 16 }

describe('Dokumentationsmappe', () => {
  it('liest und schreibt die Unterverteilung eines Verteilers', () => {
    const p = parseYaml(YAML)
    expect(p.schraenke![1].uv).toBe('UC1')
    expect(parseYaml(toYaml(p)).schraenke![1].uv).toBe('UC1')
    expect(() => parseYaml('schraenke: [{ nr: 1, art: zaehlerschrank, uv: UC1, felder: [{ vorlage: ehz }] }]')).toThrow(/uv gibt es nur bei Verteilern/)
    const ohne = parseYaml(YAML.replace('uv: UC1', 'uv: UC9'))
    expect(schrankMeldungen(ohne).map((m) => m.text)).toContain('Schrank 2: Unterverteilung "UC9" gibt es nicht im Plan')
  })

  it('führt Umbenennen und Löschen der Unterverteilung nach', () => {
    const p = parseYaml(YAML)
    const uc = p.komponenten.find((k) => k.id === 'UC1')!
    expect(aktualisieren(p, 'UC1', { ...uc, id: 'UC7' }).schraenke![1].uv).toBe('UC7')
    expect(entfernen(p, ['UC1']).schraenke![1].uv).toBeUndefined()
  })

  it('listet im Verteilerfeld nur bedienbare Geräte, im Zählerfeld alle', () => {
    const p = parseYaml(YAML)
    const l = mappenListen(p, analysiere(p), p.schraenke![0])
    // Klemmleiste ist nicht bedienbar
    expect(l.verteiler.map((z) => z.bmk)).toEqual(['-FB1', '-FC5', '-FC20'])
    const fc5 = l.verteiler[1]
    expect(fc5).toMatchObject({ ort: '1-2:1:5', geraet: 'Leitungsschutzschalter (LS)', kenndaten: 'B16', bezeichnung: 'Steckdosen Küche', fi: '-FB1' })
    expect(l.verteiler[2].bezeichnung).toBe('UV OG')
    // der FI selbst bekommt in der Spalte FI einen Haken, der LS dahinter nicht
    expect(l.verteiler[0]).toMatchObject({ fi: '', selbstFi: true })
    expect(fc5.selbstFi).toBe(false)
    expect(l.zaehler.map((z) => z.bmk)).toEqual(['-PG1', '-FC1', '-FA1'])
  })

  it('enthält beim Zählerschrank den ganzen Plan, beim Verteiler nur den Teil ab der UV', () => {
    const p = parseYaml(YAML)
    const [z, v] = alleMappen(p, OPT)
    // Zählerschrank: Geräteliste (beide Listen auf einem Blatt, A4 hoch) + Hauptblatt + UV-Blatt
    expect(z.blaetter).toHaveLength(3)
    expect([z.blaetter[0].breite, z.blaetter[0].hoehe]).toEqual([210, 297])
    expect(z.blaetter[0].svg).toContain('Bedienbare Geräte im Verteilerfeld')
    expect(z.blaetter[0].svg).toContain('Geräte im Zählerfeld')
    // je Zeile im Schrank eine Gruppe, Geräte darin von links nach rechts
    const liste = z.blaetter[0].svg
    expect(liste).toContain('Reihe 1-2:1 · Block 1')
    expect(liste.indexOf('>-FB1<')).toBeLessThan(liste.indexOf('>-FC5<'))
    // grüner Haken beim FI als Pfad (auch im PDF darstellbar)
    expect(liste).toContain('stroke="#16a34a"')
    expect(liste).toContain('>TE 5<')
    for (const bmk of ['-PG1', '-FC1', '-FA1']) expect(liste, bmk).toContain(`>${bmk}<`)
    // ganzer Plan: alle Stromkreise des Hauptblatts, die UV als Verweis
    for (const bmk of ['-FB1', '-FC5', '-XD5', '-FC20', '-UC1']) expect(z.blaetter[1].svg, bmk).toContain(`>${bmk}<`)
    expect(z.blaetter[2].svg).toContain('>-FC21<')
    // Verteiler: 1 Liste + UV-Blatt
    expect(v.blaetter).toHaveLength(2)
    expect(v.blaetter[0].svg).not.toContain('Geräte im Zählerfeld')
    const plan = v.blaetter[1].svg
    expect(plan).toContain('-FC21')
    expect(plan).not.toContain('-FC5<')
    expect(plan).toContain('Übersichtsschaltplan (einpolig) · +2 UV OG')
    // Zuführung verweist auf den Schrank, in dessen Mappe die UV steht (Zählerschrank, Blatt 2)
    expect(plan).toMatch(/von -UC1 +\+1 S\.2-[A-F]\d/)
    // in der Mappe des Zählerschranks verweist die UV auf das Blatt in derselben Mappe
    expect(z.blaetter[1].svg).toMatch(/S\.3-[A-F]\d/)
    expect(mappe(p, 2, OPT).map((b) => b.svg)).toEqual(v.blaetter.map((b) => b.svg))
  })

  it('legt die UV des Verteilers auch ohne eigenesBlatt auf ein eigenes Blatt', () => {
    const p = parseYaml(YAML.replace('name: UV OG, quelle: FC20 }', 'name: UV OG, quelle: FC20, params: { eigenesBlatt: false } }'))
    expect(mappe(p, 2, OPT)).toHaveLength(2)
  })

  it('warnt, wenn eine Unterverteilung zu zwei Verteilern gehört', () => {
    const p = parseYaml(YAML + `  - nr: 3
    art: verteiler
    uv: UC1
    felder: [{ vorlage: verteiler }]
`)
    expect(schrankMeldungen(p).map((m) => m.text)).toContain('Schrank 3: Unterverteilung "UC1" gehört schon zu Schrank 2')
  })

  it('nennt ohne Zählerschrank nie den eigenen Schrank als Ziel', () => {
    // Speisender LS im selben Verteiler, aber nicht in seiner Mappe; kein Zählerschrank als Rückfall
    const y = YAML.replace(/  - nr: 1\n[\s\S]*?(?=  - nr: 2)/, '').replace('      - { ort: "1:1:5", id: FC21 }', '      - { ort: "1:1:5", id: FC21 }\n      - { ort: "1:2:1", id: FC20 }')
    const p = parseYaml(y)
    const plan = mappe(p, 2, OPT)[1].svg
    const zu = plan.match(/>von -UC1[^<]*</)?.[0]
    expect(zu).toBeDefined()
    expect(zu).not.toContain('+')
  })

  it('zeigt einen Verteiler ohne Unterverteilung nur mit Liste', () => {
    const p = parseYaml(YAML.replace('    uv: UC1\n', ''))
    expect(mappe(p, 2, OPT)).toHaveLength(1)
  })
})

describe('Umbruch der Geräteliste', () => {
  const z = (reihe: string, i: number): MappenZeile => ({ ort: `${reihe}:${i}`, reihe, bereich: 'Block 1', platz: `TE ${i}`, bmk: `-FC${i}`, geraet: 'LS', kenndaten: 'B16', bezeichnung: '', fi: '', selbstFi: false })
  const titel = (seite: { art: string; text?: string }[]) => seite.filter((p) => p.art === 'titel' || p.art === 'gruppe').map((p) => p.text)
  it('wiederholt Überschrift und Gruppe auf der Folgeseite genau einmal', () => {
    const posten = abschnitt('Liste', Array.from({ length: 10 }, (_, i) => z('1-2:1', i + 1)), '')
    // Titel 10 + Kopf 6 + Gruppe 6 + 5 Zeilen à 6 = 52
    const seiten = umbrechen(posten, 52)
    expect(seiten).toHaveLength(2)
    expect(titel(seiten[1])).toEqual(['Liste (Fortsetzung)', 'Reihe 1-2:1 · Block 1 (Fortsetzung)'])
    expect(seiten[1].filter((p) => p.art === 'kopf')).toHaveLength(1)
  })
  it('beginnt eine neue Gruppe oder einen neuen Abschnitt ohne doppelte Köpfe', () => {
    const posten = [...abschnitt('A', [z('1-2:1', 1), z('1-2:1', 2), z('1-2:2', 1)], ''), { art: 'abstand' as const }, ...abschnitt('B', [z('1-1:1', 1)], '')]
    const seiten = umbrechen(posten, 40)
    for (const s of seiten) {
      const t = titel(s)
      expect(new Set(t).size, JSON.stringify(t)).toBe(t.length)
      expect(s.filter((p) => p.art === 'kopf').length).toBeLessThanOrEqual(1)
    }
    expect(seiten.flatMap(titel)).toEqual(['A', 'Reihe 1-2:1 · Block 1', 'A (Fortsetzung)', 'Reihe 1-2:2 · Block 1', 'B', 'Reihe 1-1:1 · Block 1'])
  })
})

describe('Kenndaten FI/LS', () => {
  it('nennen den Typ wie beim FI', () => {
    expect(typDef('rcbo').kurz!({ charakteristik: 'B', nennstrom: 16, fehlerstrom: 30, rcdtyp: 'A' })).toBe('B16 30mA Typ A')
  })

  it('stehen in der Mappe ungekürzt, auch mit Standardtyp', () => {
    // FB1 hat keine params: Standardwerte einsetzen
    const p = parseYaml(YAML)
    expect(mappenListen(p, analysiere(p), p.schraenke![0]).verteiler[0].kenndaten).toBe('40A/30mA Typ A')
    p.komponenten.find((k) => k.id === 'FB1')!.params = { nennstrom: 40, fehlerstrom: 30, rcdtyp: 'A EV' }
    const svg = mappe(p, 1, OPT)[0].svg
    expect(svg).toContain('>40A/30mA Typ A EV<')
  })
})
