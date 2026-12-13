import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { parseYaml } from '../model/yaml'
import { zeichnePlan } from '../schematic/render'
import { textBreiteGenau } from '../schematic/svg'

// Schrankrahmen um eine LS-Reihe mit Leitermarken, Kabelangaben an Geräten mit Abgängen und
// Gerätetexten bis an den rechten Rand („B16 30mA Typ“)
const YAML = `
projekt: { titel: Schrankrahmen }
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FC1, typ: sls, quelle: XD1, params: { nennstrom: 50 } }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: XD2, typ: hlak, quelle: PG1 }
  - { id: FC100, typ: ls, name: Wechselrichter AlphaESS, quelle: XD2, pole: 3, params: { charakteristik: B, nennstrom: 32 } }
  - { id: TB1, typ: wechselrichter, quelle: FC100 }
  - { id: FB1, typ: rcbo, name: Heizung, quelle: XD2, pole: 2, phase: L1, kabel: { typ: H07V-K, querschnitt: "10" }, params: { charakteristik: B, nennstrom: 16, fehlerstrom: 30, rcdtyp: A } }
  - { id: EH1, typ: verbraucher, name: Heizstab, quelle: FB1 }
  - { id: FB2, typ: rcbo, name: Lüftung, quelle: XD2, pole: 2, phase: L2, kabel: { typ: H07V-K, querschnitt: "10" }, params: { charakteristik: B, nennstrom: 16, fehlerstrom: 30, rcdtyp: A } }
  - { id: EL1, typ: verbraucher, name: Lüftungsgerät, quelle: FB2 }
schraenke:
  - nr: 1
    name: Zählerschrank Hager univers Z ZB32S
    art: zaehlerschrank
    felder:
      - { vorlage: verteiler, bloecke: [{ reihen: 2, npe: oben }] }
    belegung:
      - { ort: "1:1:1", id: FC100 }
      - { ort: "1:1:4", id: FB1 }
      - { ort: "1:1:6", id: FB2 }
`

const zahl = (e: string, a: string) => Number(new RegExp(`\\b${a}="(-?[\\d.]+)"`).exec(e)?.[1])
type Box = [number, number, number, number]

/** Rahmen (Strichpunkt) und Hüllrechtecke von waagerechten Texten und schrägen Strichen */
function teile(svg: string) {
  const els = svg.split('\n')
  const rahmen = els.filter((e) => e.startsWith('<rect') && e.includes('2 0.8 0.4 0.8'))
    .map((e) => [zahl(e, 'x'), zahl(e, 'x') + zahl(e, 'width'), zahl(e, 'y'), zahl(e, 'y') + zahl(e, 'height')] as Box)
  const texte: Box[] = els.filter((e) => e.startsWith('<text') && !e.includes('rotate') && e.includes('text-anchor="start"')).map((e) => {
    const t = (/>([^<]*)</.exec(e)?.[1] ?? '').replace(/&amp;/g, '&')
    const gr = zahl(e, 'font-size'), x = zahl(e, 'x'), y = zahl(e, 'y')
    return [x, x + textBreiteGenau(t, gr, e.includes('bold')), y - gr * 0.7, y]
  })
  const endText: Box[] = els.filter((e) => e.startsWith('<text') && !e.includes('rotate') && e.includes('text-anchor="end"')).map((e) => {
    const t = (/>([^<]*)</.exec(e)?.[1] ?? '').replace(/&amp;/g, '&')
    const gr = zahl(e, 'font-size'), x = zahl(e, 'x'), y = zahl(e, 'y')
    return [x - textBreiteGenau(t, gr, e.includes('bold')), x, y - gr * 0.7, y]
  })
  // Striche bis 3 mm Länge (Leitermarken samt PE-Querstrich, Schaltzeichen-Details); längere sind Leitungen
  const striche: Box[] = els.filter((e) => e.startsWith('<line')).map((e) => [zahl(e, 'x1'), zahl(e, 'x2'), zahl(e, 'y1'), zahl(e, 'y2')] as Box)
    .map(([a, b, c, d]) => [Math.min(a, b), Math.max(a, b), Math.min(c, d), Math.max(c, d)] as Box)
    .filter(([a, b, c, d]) => Math.hypot(b - a, d - c) <= 3)
  // N-Punkte und andere Kreise
  const punkte: Box[] = els.filter((e) => e.startsWith('<circle')).map((e) => {
    const x = zahl(e, 'cx'), y = zahl(e, 'cy'), r = zahl(e, 'r')
    return [x - r, x + r, y - r, y + r]
  })
  return { rahmen, hindernisse: [...texte, ...endText, ...striche, ...punkte] }
}

/** liegt das Rechteck auf einer der vier Rahmenkanten? Ein senkrechter Strich kreuzt eine waagerechte
 *  Kante nur rechtwinklig (Zuleitung) und zählt dort nicht, ebenso ein waagerechter an einer senkrechten. */
function aufKante([x0, x1, y0, y1]: Box, [a, b, c, d]: Box) {
  const E = 0.05
  const waag = (y: number) => b - a > 0.01 && c <= y + E && d >= y - E && b > x0 && a < x1
  const senk = (x: number) => d - c > 0.01 && a <= x + E && b >= x - E && d > y0 && c < y1
  return waag(y0) || waag(y1) || senk(x0) || senk(x1)
}

describe('Schrankrahmen ohne Überlappungen', () => {
  for (const modus of ['einpolig', 'allpolig'] as const) {
    it(`keine Leitermarke, Kabelangabe oder Gerätetext auf der Rahmenlinie (${modus})`, () => {
      const p = parseYaml(YAML)
      const plan = zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz, schraenke: p.schraenke, tabelle: true })
      const { rahmen, hindernisse } = teile(plan.inhalt)
      expect(rahmen.length).toBeGreaterThan(0)
      for (const r of rahmen) expect(hindernisse.filter((h) => aufKante(r, h))).toEqual([])
    })
  }

  it('Kabelangabe hält Abstand zu den Leitermarken (einpolig)', () => {
    const p = parseYaml(YAML)
    const svg = zeichnePlan(analysiere(p), { modus: 'einpolig', farbig: true, netz: p.netz, schraenke: p.schraenke, tabelle: true }).inhalt
    const kabel = svg.split('\n').find((e) => e.includes('>H07V-K 10 mm²<'))!
    const x = zahl(kabel, 'x')
    // nächster Strich rechts davon
    const marken = svg.split('\n').filter((e) => e.startsWith('<line')).map((e) => Math.min(zahl(e, 'x1'), zahl(e, 'x2')))
      .filter((v) => v > x).sort((a, b) => a - b)
    // marken[0] ist das linke Ende des nächsten Strichs, also der Leitermarke selbst (0,85 mm links der
    // Leitung), nicht die Leitung: mindestens 1 mm Luft zur Marke (vorher 0,65 mm)
    expect(marken[0] - x).toBeGreaterThanOrEqual(1)
  })
})

