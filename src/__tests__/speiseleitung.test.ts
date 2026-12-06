import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { zeichnePlan } from '../schematic/render'
import { parseYaml } from '../model/yaml'

// Zwei Kettengeräte (Zähler PG1, Unterzähler PG2) mit Abgängen hinter dem Zähler, dazu ein
// ungezählter Bereich mit SPD und SMGW
const YAML = `
projekt: { titel: Speiseleitung }
netz: { form: TN-C-S, spannung: 400, frequenz: 50 }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: WD1, typ: sammelschiene, quelle: XD1 }
  - { id: FA1, typ: spd, quelle: WD1 }
  - { id: FC2, typ: ls, quelle: WD1, phase: L1, params: { charakteristik: B, nennstrom: 6 } }
  - { id: KE1, typ: smgw, quelle: FC2 }
  - { id: FC1, typ: sls, quelle: WD1, params: { nennstrom: 50 } }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: PG2, typ: zaehler, quelle: PG1, params: { art: Unterzähler } }
  - { id: XD2, typ: hlak, quelle: PG2 }
  - { id: FC3, typ: ls, quelle: PG1, pole: 3, params: { charakteristik: B, nennstrom: 20 } }
  - { id: TB1, typ: wechselrichter, quelle: FC3, kabel: { typ: NYM-J, querschnitt: 5G4 }, params: { leistung: 10 } }
  - { id: FC13, typ: ls, quelle: PG2, pole: 3, params: { charakteristik: C, nennstrom: 16 } }
  - { id: TB2, typ: wechselrichter, quelle: FC13, params: { leistung: 10 } }
  - { id: FC15, typ: ls, quelle: PG2, phase: L1, params: { charakteristik: B, nennstrom: 16 } }
  - { id: XD9, typ: verbraucher, quelle: FC15, params: { verwendung: Steckdosen } }
  - { id: FB1, typ: rcd, quelle: XD2 }
  - { id: FC5, typ: ls, quelle: FB1, phase: L1 }
  - { id: XD3, typ: verbraucher, quelle: FC5, params: { verwendung: Steckdosen } }
`

/** x der Beschriftung (BMK) */
function textX(svg: string, text: string): number {
  const m = svg.match(new RegExp(`<text x="([\\d.-]+)" y="[\\d.-]+"[^>]*>${text}</text>`))
  if (!m) throw new Error(`Text ${text} fehlt`)
  return Number(m[1])
}

describe('Speiseleitung der Abgänge hinter dem Zähler', () => {
  it('steigt neben der Kette hoch und läuft oben zu den Abgängen (keine Schlaufe am Abgang)', () => {
    const p = parseYaml(YAML)
    const svg = zeichnePlan(analysiere(p), { modus: 'einpolig', farbig: false, netz: p.netz, tabelle: true }).inhalt
    // Abgriff – Steigleitung – Speiseleitung als ein Pfad je Kettengerät
    const pfade = [...svg.matchAll(/d="M ([\d.]+) ([\d.]+) H ([\d.]+) V ([\d.]+) H ([\d.]+)"/g)].map((m) => m.slice(1).map(Number)).filter(([, ya, , yt]) => ya - yt > 20)
    expect(pfade).toHaveLength(2)
    const smgw = textX(svg, '-KE1')
    for (const [, ya, rx, yt] of pfade) {
      // Steigleitung links vom ungezählten Bereich, Speiseleitung oberhalb des Abgriffs
      expect(rx).toBeLessThan(smgw - 10)
      expect(yt).toBeLessThan(ya)
    }
    // die Speiseleitung des tieferen Zählers (PG1) liegt unten und endet vor den Abgängen von PG2
    const [tief, hoch] = [...pfade].sort((p, q) => q[1] - p[1])
    expect(tief[3]).toBeGreaterThan(hoch[3])
    expect(tief[2]).toBeGreaterThan(hoch[2])
    expect(tief[4]).toBeLessThan(textX(svg, '-FC13'))
    // keine Schlaufe mehr neben jedem einzelnen Abgang
    expect(svg).not.toMatch(/d="M [\d.]+ [\d.]+ V [\d.]+ H [\d.]+"/)
  })

  it('zeichnet allpolig je Leiter eine Steigleitung', () => {
    const p = parseYaml(YAML)
    const svg = zeichnePlan(analysiere(p), { modus: 'allpolig', farbig: true, netz: p.netz, tabelle: true }).inhalt
    const pfade = [...svg.matchAll(/d="M [\d.]+ ([\d.]+) H [\d.]+ V ([\d.]+) H [\d.]+"/g)].filter((m) => Number(m[1]) - Number(m[2]) > 20)
    // PG1: L1–L3, N, PE; PG2 ebenso
    expect(pfade).toHaveLength(10)
  })
})
