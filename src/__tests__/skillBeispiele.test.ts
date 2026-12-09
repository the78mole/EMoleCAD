import { describe, expect, it } from 'vitest'
import { parseYaml } from '../model/yaml'
import { analysiere } from '../model/analyse'
import { schrankMeldungen } from '../model/schrank'
import { blattTeilung } from '../schematic/blaetter'
import { BEISPIEL_YAML, BEISPIEL_YAML_OHNE_SCHRANK } from '../model/beispiel'
import { BEISPIEL_WANDLER_YAML } from '../model/beispielWandler'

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
  it('Unterverteilung ohne Quelle neben einem HAK oder einer zweiten UV bleibt eine Warnung', () => {
    const uv = (id: string) => ({ id, typ: 'unterverteilung' })
    const mitHak = analysiere({ projekt: { titel: 't' }, komponenten: [{ id: 'XD1', typ: 'hausanschluss' }, uv('UC1')] } as never)
    expect(mitHak.meldungen.map((m) => m.text)).toContain('-UC1 hat keine Quelle (nicht angeschlossen)')
    const zwei = analysiere({ projekt: { titel: 't' }, komponenten: [uv('UC1'), uv('UC2')] } as never)
    expect(zwei.meldungen.map((m) => m.text)).toEqual(expect.arrayContaining(['-UC1 hat keine Quelle (nicht angeschlossen)', '-UC2 hat keine Quelle (nicht angeschlossen)', 'Kein Hausanschluss vorhanden']))
  })
  it.each([['Einfamilienhaus', BEISPIEL_YAML], ['Wandlermessung', BEISPIEL_WANDLER_YAML]])('App-Beispiel %s hat einen Schrank ohne Meldungen', (_, y) => {
    const p = parseYaml(y)
    expect(p.schraenke?.length).toBeGreaterThan(0)
    expect(schrankMeldungen(p)).toEqual([])
  })
  it('altes App-Beispiel ohne Schrank ist der Anfang des neuen', () => {
    expect(BEISPIEL_YAML_OHNE_SCHRANK.length).toBeGreaterThan(100)
    expect(BEISPIEL_YAML_OHNE_SCHRANK.trimEnd().endsWith('- { von: PAS1, nach: FA1, querschnitt: 16 }')).toBe(true)
    expect(parseYaml(BEISPIEL_YAML_OHNE_SCHRANK).schraenke).toBeUndefined()
  })
})
