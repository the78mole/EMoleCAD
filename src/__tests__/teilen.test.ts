import { describe, expect, it } from 'vitest'
import { BEISPIEL_YAML } from '../model/beispiel'
import { basisAdresse, dekodiere, istTeilLink, kodiere, PRAEFIX } from '../teilen/link'

const logo = { daten: 'data:image/png;base64,iVBORw0KGgo=', breite: 200, hoehe: 100 }

describe('Teilen-Link', () => {
  it('YAML, Modus und Logo kommen unverändert an', async () => {
    const f = await kodiere({ modus: 'lesen', yaml: BEISPIEL_YAML, logo })
    expect(f.startsWith(PRAEFIX)).toBe(true)
    expect(f).toMatch(/^plan=[A-Za-z0-9_-]+$/) // URL-sicher, kein Escaping nötig
    expect(istTeilLink('#' + f)).toBe(true)
    expect(await dekodiere('#' + f)).toEqual({ modus: 'lesen', yaml: BEISPIEL_YAML, logo })
    const b = await dekodiere(await kodiere({ modus: 'bearbeiten', yaml: 'a: ü€' }))
    expect(b).toEqual({ modus: 'bearbeiten', yaml: 'a: ü€' })
  })
  it('komprimiert deutlich', async () => {
    const yaml = BEISPIEL_YAML
    const f = await kodiere({ modus: 'bearbeiten', yaml })
    expect(f.length).toBeLessThan(yaml.length / 2)
  })
  it('abgeschnittener oder fremder Link gibt verständliche Fehlermeldung', async () => {
    const f = await kodiere({ modus: 'lesen', yaml: BEISPIEL_YAML })
    await expect(dekodiere(f.slice(0, f.length / 2))).rejects.toThrow(/abgeschnitten/)
    await expect(dekodiere('#anders')).rejects.toThrow(/kein EMoleCAD/)
  })
  it('Logo mit unerwartetem Inhalt wird verworfen', async () => {
    const f = await kodiere({ modus: 'lesen', yaml: 'x: 1', logo: { daten: 'data:image/png;base64,AA"/><script>', breite: 1, hoehe: 1 } })
    expect((await dekodiere(f)).logo).toBeUndefined()
    const g = await kodiere({ modus: 'lesen', yaml: 'x: 1', logo: { daten: 'javascript:alert(1)', breite: 1, hoehe: 1 } })
    expect((await dekodiere(g)).logo).toBeUndefined()
  })
  it('aus file:// (molecad.html) zeigt der Link auf die öffentliche Seite', () => {
    expect(basisAdresse({ protocol: 'file:', origin: 'null', pathname: '/x/molecad.html', search: '' })).toBe('https://the78mole.github.io/EMoleCAD/')
    expect(basisAdresse({ protocol: 'https:', origin: 'https://a.b', pathname: '/EMoleCAD/', search: '' })).toBe('https://a.b/EMoleCAD/')
  })
})
