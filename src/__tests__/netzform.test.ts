import { describe, expect, it } from 'vitest'
import { BEISPIEL_YAML } from '../model/beispiel'
import { parseYaml } from '../model/yaml'
import { analysiere } from '../model/analyse'
import { zeichnePlan } from '../schematic/render'
import type { Projekt } from '../model/types'

const mitParams = (hak?: string, schiene?: string): Projekt => {
  const p = parseYaml(BEISPIEL_YAML)
  for (const k of p.komponenten) {
    if (k.id === 'XD1' && hak) k.params = { ...k.params, netzform: hak }
    if (k.id === 'WD1' && schiene) k.params = { ...k.params, netzform: schiene }
  }
  return p
}
const plan = (p: Projekt, modus: 'einpolig' | 'allpolig') => zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz }).inhalt

describe('Netzform an HAK und Sammelschiene', () => {
  it('TN-C ist als Netzform des Projekts erlaubt', () => {
    expect(parseYaml(BEISPIEL_YAML.replace('form: TN-C-S', 'form: TN-C')).netz.form).toBe('TN-C')
    expect(() => parseYaml(BEISPIEL_YAML.replace('form: TN-C-S', 'form: IT'))).toThrow(/TN-C, TT/)
  })
  it('Netzform am HAK geht der des Projekts vor und steht in der Beschriftung', () => {
    const p = mitParams('TT')
    const e = plan(p, 'einpolig')
    expect(e).toContain('TT  3/N/PE ~50 Hz')
    expect(e).toMatch(/NH00 gG 63A,<\/text>\s*<text[^>]*>TT</)
    expect(plan(p, 'allpolig')).toContain('Anlagenerder')
  })
  it('ohne Angabe bleibt alles wie bisher', () => {
    const p = parseYaml(BEISPIEL_YAML)
    expect(plan(p, 'einpolig')).toContain('TN-C-S  3/N/PE ~50 Hz')
  })
  it('PEN-Aufteilung an der Sammelschiene: HAK als TN-C, davor kein PE-Leiter', () => {
    const p = mitParams(undefined, 'TN-C-S')
    const e = plan(p, 'einpolig')
    expect(e).toContain('TN-C  3/PEN ~50 Hz')
    expect(e).toMatch(/12x5,<\/text>\s*<text[^>]*>TN-C-S</)
    const a = plan(p, 'allpolig')
    // im HAK keine Aufteilung mehr, PEN-Beschriftung am Netzanschluss
    expect(a).toContain('>PEN<')
    const standard = plan(parseYaml(BEISPIEL_YAML), 'allpolig')
    // genau eine PE-Leitung weniger (HAK → Sammelschiene)
    const pfade = (t: string) => (t.match(/<path [^>]*stroke="#2e9e3e"/g) ?? []).length
    expect(pfade(a)).toBe(pfade(standard) - 1)
    // die Brücke N → PE (grüner Punkt) sitzt woanders: nicht mehr im HAK, sondern an der Sammelschiene
    const punkte = (t: string) => new Set([...t.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"[^>]*fill="#2e9e3e"/g)].map((m) => `${m[1]},${m[2]}`))
    const neu = [...punkte(a)].filter((x) => !punkte(standard).has(x))
    const weg = [...punkte(standard)].filter((x) => !punkte(a).has(x))
    expect(neu).toHaveLength(1)
    expect(weg).toHaveLength(1)
    // Brücke liegt höher (näher an der Sammelschiene) als die bisherige im HAK
    expect(Number(neu[0].split(',')[1])).toBeLessThan(Number(weg[0].split(',')[1]))
  })
  it('nur eine Sammelschiene teilt den PEN auf, andere Geräte nicht', () => {
    const p = parseYaml(BEISPIEL_YAML)
    p.komponenten.find((k) => k.id === 'PG1')!.params!.netzform = 'TN-C-S'
    expect(plan(p, 'einpolig')).toContain('TN-C-S  3/N/PE ~50 Hz')
  })
  it('HAK mit eigener Netzform und Aufteilung an der Sammelschiene gilt als TN-C', () => {
    expect(plan(mitParams('TN-C-S', 'TN-C-S'), 'einpolig')).toContain('TN-C  3/PEN ~50 Hz')
  })
  it('Baum-Anordnung übernimmt die Netzform am HAK', () => {
    const p = mitParams('TT')
    expect(zeichnePlan(analysiere(p), { modus: 'einpolig', farbig: true, netz: p.netz, anordnung: 'baum' }).inhalt).toContain('TT')
  })
})
