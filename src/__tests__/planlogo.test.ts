import { describe, expect, it } from 'vitest'
import { BEISPIEL_YAML } from '../model/beispiel'
import { istLogoWert, parseYaml, toYaml, YamlFehler, yamlLogoSetzen } from '../model/yaml'

const DATEN = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const URL_ = 'https://raw.githubusercontent.com/the78mole/EMoleCAD/main/public/favicon.svg'

describe('Logo im YAML', () => {
  it('erlaubt Bilddaten und https-Adressen, sonst verständlicher Fehler', () => {
    expect(istLogoWert(DATEN)).toBe(true)
    expect(istLogoWert(URL_)).toBe(true)
    expect(istLogoWert('http://example.org/a.png')).toBe(false)
    expect(istLogoWert('javascript:alert(1)')).toBe(false)
    expect(istLogoWert('data:text/html;base64,PHNjcmlwdD4=')).toBe(false)
    expect(parseYaml(`projekt: { titel: X }\nlogo: ${DATEN}\n`).logo).toBe(DATEN)
    expect(() => parseYaml('logo: http://example.org/a.png\n')).toThrow(YamlFehler)
    expect(() => parseYaml('logo: { a: 1 }\n')).toThrow(/logo/)
    expect(parseYaml('logo:\n').logo).toBeUndefined()
  })
  it('setzen hängt ans Ende an, entfernen stellt den Text wieder her', () => {
    const mit = yamlLogoSetzen(BEISPIEL_YAML, URL_)
    expect(mit.startsWith(BEISPIEL_YAML.trimEnd())).toBe(true)
    expect(mit.trimEnd().endsWith(`logo: ${URL_}`)).toBe(true)
    expect(parseYaml(mit).logo).toBe(URL_)
    const ersetzt = yamlLogoSetzen(mit, DATEN)
    expect(parseYaml(ersetzt).logo).toBe(DATEN)
    expect(ersetzt.split('\n').filter((z) => z.startsWith('logo:'))).toHaveLength(1)
    expect(yamlLogoSetzen(ersetzt, undefined).trimEnd()).toBe(BEISPIEL_YAML.trimEnd())
    expect(yamlLogoSetzen(BEISPIEL_YAML, undefined)).toBe(BEISPIEL_YAML)
  })
  it('bleibt beim Rundweg über den grafischen Editor erhalten, als letzte Zeile ohne Umbruch', () => {
    const p = parseYaml(yamlLogoSetzen(BEISPIEL_YAML, DATEN))
    const t = toYaml(p)
    expect(parseYaml(t).logo).toBe(DATEN)
    expect(t.trimEnd().split('\n').at(-1)).toBe(`logo: ${DATEN}`)
    expect(toYaml(parseYaml(BEISPIEL_YAML))).not.toContain('logo')
  })
})
