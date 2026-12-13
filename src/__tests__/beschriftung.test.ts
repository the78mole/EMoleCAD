import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { komponentenMap } from '../model/schrank'
import { stromkreisName } from '../schematic/mappe'
import { parseYaml } from '../model/yaml'
import { STANDARD_BESCHRIFTUNG, abdeckungSvg, optionenPruefen, passend, abschnitte, beschriftungsReihen, druckbaender, druckbandSvg, type BeschriftungsOptionen } from '../schematic/beschriftung'

const YAML = `
projekt: { titel: Beschriftung }
netz: { form: TN-C-S, spannung: 400, frequenz: 50 }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: WD1, typ: sammelschiene, quelle: XD1 }
  - { id: FC1, typ: sls, quelle: WD1 }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: XD2, typ: hlak, quelle: PG1 }
  - { id: FB1, typ: rcd, quelle: XD2, pole: 2 }
  - { id: FC5, typ: ls, quelle: FB1, phase: L1 }
  - { id: FC6, typ: ls, quelle: FB1, phase: L2 }
  - { id: FC9, typ: ls, quelle: FB1, phase: L3 }
schraenke:
  - nr: 1
    name: Zählerschrank
    art: zaehlerschrank
    felder:
      - { vorlage: ehz }
      - { vorlage: verteiler, bloecke: [{ reihen: 4, npe: oben }] }
    belegung:
      - { ort: "1:1:1", id: XD2 }
      - { ort: "1:4:1", id: PG1 }
      - { ort: "1:5:1", id: FC1 }
      - { ort: "2:1:1", id: FB1 }
      - { ort: "2:1:5", id: FC5 }
      - { ort: "2:1:6", id: FC6 }
      - { ort: "2:1:9", id: FC9 }
`
const p = parseYaml(YAML)
const s = p.schraenke![0]
const ks = komponentenMap(p)
const opt = (o: Partial<BeschriftungsOptionen> = {}) => ({ ...STANDARD_BESCHRIFTUNG, ...o })

describe('Beschriftungsstreifen', () => {
  it('zeigt nur das Verteilerfeld, mit Option auch AAR und NAR', () => {
    expect(beschriftungsReihen(s, ks, false).map((r) => r.wo)).toEqual(['1-2:1'])
    expect(beschriftungsReihen(s, ks, true).map((r) => r.wo)).toEqual(['1-1:1', '1-1:5', '1-2:1'])
  })
  it('NAR frei: kein Streifen, Fenster nur über NH-Sicherungen', () => {
    const p2 = parseYaml(YAML.replace('- { vorlage: ehz }', '- { vorlage: ehz, nar: frei }').replace('{ id: FC1, typ: sls, quelle: WD1 }', '{ id: FC1, typ: sicherung, quelle: WD1, params: { bauform: NH00 } }')
      .replace('      - { ort: "1:5:1", id: FC1 }', '      - { ort: "1:5:1", id: FC1 }\n      - { ort: "1:5:9", id: XD2 }').replace('      - { ort: "1:1:1", id: XD2 }\n', ''))
    const s2 = p2.schraenke![0], ks2 = komponentenMap(p2)
    expect(beschriftungsReihen(s2, ks2, true).map((r) => r.wo)).toEqual(['1-2:1'])
    const svg = abdeckungSvg(s2, ks2, STANDARD_BESCHRIFTUNG).svg
    expect(svg).toContain('-FC1')
    expect(svg).toContain('fill-opacity="0.45"')
    expect(svg.match(/fill-opacity="0.45"/g)).toHaveLength(1)
  })
  it('beschriftet nur mit Geräte-IDs an der Einbaulage', () => {
    const [r] = beschriftungsReihen(s, ks, false)
    expect(r.breite).toBe(216)
    expect(r.schilder).toEqual([
      { x: 0, w: 36, text: '-FB1' },
      { x: 72, w: 18, text: '-FC5' },
      { x: 90, w: 18, text: '-FC6' },
      { x: 144, w: 18, text: '-FC9' },
    ])
  })
  it('teilt leere TE je nach Einstellung', () => {
    const [r] = beschriftungsReihen(s, ks, false)
    expect(abschnitte(r, 'mitdrucken').map((a) => [a.x, a.w])).toEqual([[0, 216]])
    expect(abschnitte(r, 'enden').map((a) => [a.x, a.w])).toEqual([[0, 162]])
    expect(abschnitte(r, 'stuecke').map((a) => [a.x, a.w])).toEqual([[0, 36], [72, 36], [144, 18]])
  })
  it('legt mit Halbschnitt alle Abschnitte eines Schranks auf ein Band', () => {
    const einzeln = druckbaender(s, ks, opt({ leer: 'stuecke', zaehlerfeld: true }))
    expect(einzeln.map((b) => b.name)).toEqual(['1-1:1', '1-1:5', '1-2:1 (1)', '1-2:1 (2)', '1-2:1 (3)'])
    const kette = druckbaender(s, ks, opt({ leer: 'stuecke', halbschnitt: true, rand: 4 }))
    expect(kette).toHaveLength(1)
    expect(kette[0].laenge).toBe(36 + 36 + 18 + 8)
    const svg = druckbandSvg(kette[0], opt({ leer: 'stuecke', halbschnitt: true })).svg
    expect(svg.match(/#e02020/g)).toHaveLength(2)
    expect(svg).toContain('-FC9')
  })
  it('druckt ohne Rand und ohne Markierungen für die PNG-Ausgabe', () => {
    const [b] = druckbaender(s, ks, opt({ rand: 12 }))
    const voll = druckbandSvg(b, opt({ rand: 12 }))
    const druck = druckbandSvg(b, opt({ rand: 12 }), true)
    expect(voll.breite).toBe(240)
    expect(druck.breite).toBe(216)
    expect(druck.hoehe).toBe(9)
  })
  it('zeigt die Streifen in der Schrankansicht unter den Geräten', () => {
    const svg = abdeckungSvg(s, ks, opt()).svg
    for (const t of ['-FB1', '-FC5', '-FC9', '-PG1']) expect(svg).toContain(t)
    expect(svg).toContain('plombiert')
  })
})

describe('Beschriftungsoptionen', () => {
  it('übernimmt nur erlaubte Werte', () => {
    expect(optionenPruefen({ band: 18, farbe: 'gelb', rand: 0, leer: 'enden', halbschnitt: true })).toMatchObject({ band: 18, farbe: 'gelb', rand: 0, leer: 'enden', halbschnitt: true })
    expect(optionenPruefen({ band: '12"><script>', farbe: 'rot', rand: 7, leer: 1, ansicht: 'x', trennstriche: 'ja' })).toEqual(STANDARD_BESCHRIFTUNG)
    expect(optionenPruefen(null)).toEqual(STANDARD_BESCHRIFTUNG)
  })
})

describe('Schilder', () => {
  it('kürzt zu lange IDs mit …', () => {
    expect(passend('-FC5', 18, 6)).toEqual({ t: '-FC5', g: 6 })
    const lang = passend('-SEHRLANGEKENNZEICHNUNG123', 18, 6)
    expect(lang.g).toBe(1.6)
    expect(lang.t.endsWith('…')).toBe(true)
  })
  it('lässt freie Texte und unbekannte IDs weg', () => {
    const p2 = parseYaml(YAML.replace('- { ort: "2:1:9", id: FC9 }', '- { ort: "2:1:9", id: FC9 }\n      - { ort: "2:1:11", text: Reserve }'))
    const [r] = beschriftungsReihen(p2.schraenke![0], komponentenMap(p2), false)
    expect(r.schilder.map((x) => x.text)).toEqual(['-FB1', '-FC5', '-FC6', '-FC9'])
  })
})

describe('Schrankansicht mit Zählerbauch', () => {
  it('zeigt SMGW und Steuerbox im Bauch durch einen Ausschnitt statt verdeckt', () => {
    const p3 = parseYaml(`
projekt: { titel: Bauch }
netz: { form: TN-C-S, spannung: 400, frequenz: 50 }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: PG1, typ: zaehler, quelle: XD1, params: { bauform: dreipunkt } }
  - { id: KE1, typ: smgw }
  - { id: KE2, typ: steuerbox }
schraenke:
  - nr: 1
    art: zaehlerschrank
    felder: [{ vorlage: dreipunkt }]
    belegung:
      - { ort: "1:3:1", id: PG1 }
      - { ort: "1:3:2", id: KE1 }
      - { ort: "1:3:3", id: KE2 }
`)
    const svg = abdeckungSvg(p3.schraenke![0], komponentenMap(p3), opt()).svg
    expect(svg).not.toContain('hinter Abdeckung')
    // je Gerät im Bauch ein Ausschnitt (Blindfeld) und eine dunkle Front mit LEDs
    expect(svg.match(/fill="#4a4f56"/g)).toHaveLength(2)
    expect(svg.match(/fill="#3ad06a"/g)).toHaveLength(4)
    expect(svg).toContain('-KE1')
    expect(svg).toContain('-KE2')
    expect(svg).toContain('-PG1')
  })
})

describe('Stromkreis unter der Geräte-ID', () => {
  const q = parseYaml(YAML.replace('{ id: FC5, typ: ls, quelle: FB1, phase: L1 }', '{ id: FC5, typ: ls, quelle: FB1, phase: L1 }\n  - { id: XD5, typ: verbraucher, quelle: FC5, name: Küche }')
    .replace('{ id: FC6, typ: ls, quelle: FB1, phase: L2 }', '{ id: FC6, typ: ls, quelle: FB1, phase: L2, name: Bad }'))
  const qks = komponentenMap(q)
  const namen = (id: string) => stromkreisName(analysiere(q), qks, id)

  it('ist standardmäßig aus', () => {
    expect(STANDARD_BESCHRIFTUNG.stromkreis).toBe(false)
    expect(optionenPruefen({ stromkreis: true }).stromkreis).toBe(true)
  })

  it('nimmt dieselbe Bezeichnung wie die Geräteliste der Mappe', () => {
    const [r] = beschriftungsReihen(q.schraenke![0], qks, false, namen)
    expect(r.schilder.map((x) => [x.text, x.unten])).toEqual([['-FB1', 'Küche, Bad'], ['-FC5', 'Küche'], ['-FC6', 'Bad'], ['-FC9', undefined]])
  })

  it('druckt die zweite Zeile im Band und in der Schrankansicht', () => {
    const o = opt({ stromkreis: true })
    const [b] = druckbaender(q.schraenke![0], qks, o, namen)
    expect(druckbandSvg(b, o, true).svg).toContain('>Küche<')
    expect(abdeckungSvg(q.schraenke![0], qks, opt({ ansicht: 'schrank' }), namen).svg).toContain('>Bad<')
    expect(druckbandSvg(druckbaender(q.schraenke![0], qks, o)[0], o).svg).not.toContain('Küche')
  })
})

describe('6-mm-Band', () => {
  it('ist wählbar und passt in den Druckbereich (32 Punkte = 4,5 mm)', async () => {
    const { BANDBREITEN, druckHoehe, schriftHoehe, optionenPruefen } = await import('../schematic/beschriftung')
    expect(BANDBREITEN).toContain(6)
    expect(optionenPruefen({ band: 6 }).band).toBe(6)
    expect(druckHoehe(6)).toBeLessThanOrEqual((32 / 180) * 25.4)
    expect(Math.round((druckHoehe(6) / 25.4) * 180)).toBe(32)
    expect(schriftHoehe(6)).toBeLessThan(druckHoehe(6))
  })
})
