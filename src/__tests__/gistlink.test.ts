import { describe, expect, it } from 'vitest'
import { parseYaml, toYaml, yamlGistSetzen, yamlLogoSetzen } from '../model/yaml'
import { VORLAGEN } from '../schematic/blatt'
import { mappe } from '../schematic/mappe'
import { qrModule } from '../schematic/qr'
import { gistIdAusLink, gistLeseLink } from '../teilen/gist'

const ID = '8f3a51c0e2b94d7a9b6f0c1d2e3f4a5b'
const LINK = `https://the78mole.github.io/EMoleCAD/#gist=${ID}&lesen`
const YAML = `projekt: { titel: QR }
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: WD1, typ: sammelschiene, quelle: XD1 }
  - { id: FC1, typ: ls, quelle: WD1, phase: L1 }
schraenke:
  - nr: 1
    art: verteiler
    felder:
      - { vorlage: verteiler, bloecke: [{ reihen: 1, npe: oben }] }
    belegung:
      - { ort: "1:1:1", id: FC1 }
`

describe('Gist-Link im YAML', () => {
  it('Lese-Link und ID', () => {
    expect(gistLeseLink(ID, 'https://the78mole.github.io/EMoleCAD/')).toBe(LINK)
    expect(gistIdAusLink(LINK)).toBe(ID)
    expect(gistIdAusLink(`http://localhost:5173/#gist=${ID}&bearbeiten`)).toBe(ID)
    expect(gistIdAusLink('https://example.com/')).toBeUndefined()
    expect(gistIdAusLink(undefined)).toBeUndefined()
  })

  it('liest, prüft und schreibt `gist`', () => {
    const p = parseYaml(`${YAML}gist: ${LINK}\n`)
    expect(p.gist).toBe(LINK)
    expect(parseYaml(toYaml(p)).gist).toBe(LINK)
    expect(parseYaml(`${YAML}gist: http://localhost:5173/#gist=${ID}\n`).gist).toContain('localhost')
    expect(() => parseYaml(`${YAML}gist: javascript:alert(1)\n`)).toThrow(/EMoleCAD-Link/)
    // nur Links auf ein Gist, keine beliebigen Seiten, nicht übermäßig lang
    expect(() => parseYaml(`${YAML}gist: https://boese.example/phish\n`)).toThrow(/EMoleCAD-Link/)
    expect(() => parseYaml(`${YAML}gist: https://x.example/${'a'.repeat(300)}#gist=${ID}\n`)).toThrow(/EMoleCAD-Link/)
    expect(() => parseYaml(`${YAML}gist: 5\n`)).toThrow(/gist/)
  })

  it('setzt den Link ohne den übrigen Text umzuformatieren, vor dem Logo', () => {
    const mit = yamlGistSetzen(YAML, LINK)
    expect(mit.startsWith(YAML.trimEnd())).toBe(true)
    expect(parseYaml(mit).gist).toBe(LINK)
    expect(yamlGistSetzen(mit, LINK)).toBe(mit)
    const neu = LINK.replace(ID, 'a'.repeat(32))
    // Ersetzen ändert nur die eine Zeile
    const ersetzt = yamlGistSetzen(mit, neu)
    expect(ersetzt).toBe(mit.replace(LINK, neu))
    expect(parseYaml(ersetzt).gist).toBe(neu)
    expect(parseYaml(yamlGistSetzen(mit, undefined)).gist).toBeUndefined()

    const logo = yamlLogoSetzen(YAML, 'https://example.com/logo.svg')
    const beide = yamlGistSetzen(logo, LINK)
    expect(beide.indexOf('gist:')).toBeLessThan(beide.indexOf('# Logo im Schriftfeld'))
    const p = parseYaml(beide)
    expect(p.gist).toBe(LINK)
    expect(p.logo).toBe('https://example.com/logo.svg')
    // toYaml legt gist ebenfalls vor das Logo
    const t = toYaml(p)
    expect(t.indexOf('gist:')).toBeLessThan(t.indexOf('logo:'))
  })
})

describe('QR-Code in der Mappe', () => {
  const opt = { vorlage: VORLAGEN[0], modi: ['einpolig' as const], farbig: false, tabelle: true, maxAbgaenge: 16 }

  it('erzeugt eine gültige Modulmatrix', () => {
    const m = qrModule(LINK)
    // Version 4 (33 Module) bis 6 (41) reicht für den Link
    expect(m.length).toBeGreaterThanOrEqual(33)
    expect(m.every((z) => z.length === m.length)).toBe(true)
    // Suchmuster oben links: 7×7 Rahmen dunkel, innen Ring hell, Kern dunkel
    expect(m[0].slice(0, 7).every(Boolean)).toBe(true)
    expect(m[1][1]).toBe(false)
    expect(m[3][3]).toBe(true)
  })

  it('erste Seite der Mappe hat QR-Code und klickbaren „Shared Link“ in QR-Breite', () => {
    const ohne = mappe(parseYaml(YAML), 1, opt)
    expect(ohne[0].svg).not.toContain('Shared Link')
    const b = mappe(parseYaml(`${YAML}gist: ${LINK}\n`), 1, opt)
    const erste = b[0].svg
    expect(erste).toContain('Shared Link')
    expect(erste).toContain(`<a href="${LINK.replaceAll('&', '&amp;')}"`)
    // Knopf so breit wie der QR-Code (30 mm)
    expect(erste).toMatch(/<a [^>]*data-bereich="\S+ \S+ 30 37.5"/)
    expect(erste).toMatch(/<rect [^>]*width="30" height="5.5"[^>]*fill="#e8f0fe"/)
    // nur auf der ersten Seite
    expect(b.slice(1).some((x) => x.svg.includes('Shared Link'))).toBe(false)
  })
})
