import { describe, expect, it } from 'vitest'
import { parseYaml } from '../model/yaml'
import { analysiere } from '../model/analyse'
import { schrankMeldungen } from '../model/schrank'
import { blattTeilung } from '../schematic/blaetter'

// Grundbeispiele des Claude-Skills: müssen ohne Fehler und Warnungen laden
const DATEIEN = import.meta.glob<string>('../../plugins/emolecad/skills/emolecad-plan/beispiele/*.md', { query: '?raw', import: 'default', eager: true })
const name = (pfad: string) => pfad.split('/').pop()!
const beispiele = Object.keys(DATEIEN).map(name)
const yamlAus = (f: string) => /```yaml\n([\s\S]*?)```/.exec(DATEIEN[Object.keys(DATEIEN).find((k) => name(k) === f)!])![1]

describe('Skill-Grundbeispiele', () => {
  it('sind vorhanden', () => expect(beispiele.length).toBeGreaterThanOrEqual(4))
  it.each(beispiele)('%s ohne Meldungen', (f) => {
    const p = parseYaml(yamlAus(f))
    expect(analysiere(p).meldungen).toEqual([])
    expect(schrankMeldungen(p)).toEqual([])
  })
  it('eigenständige Unterverteilung wird an den FI auf Blätter aufgeteilt', () => {
    const a = analysiere(parseYaml(yamlAus('unterverteilung.md')))
    expect(blattTeilung(a, { anordnung: 'hager', maxAbgaenge: 16 }).length).toBe(2)
  })
})
