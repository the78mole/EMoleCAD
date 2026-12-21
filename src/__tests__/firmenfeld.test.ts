import { describe, expect, it } from 'vitest'
import { firmaZeilen, firmenfeldPruefen } from '../einstellungen/firmenfeld'
import { STANDARD_TOOLS, etiketten, firmenfeldMasse, toolSvg, toolSvgEinzeln, toolOptionenPruefen } from '../druck/werkzeuge'

const feld = { firma: 'Elektro-Glaser', form: 'GmbH', logo: { daten: 'data:image/png;base64,AAAA', breite: 100, hoehe: 100, name: 'l.png' } }
const opt = { ...STANDARD_TOOLS, medium: 'TZe 12 mm', texte: ['Stichsäge', 'Akkuschrauber'], schrift: 5, firmenfeld: true }

describe('Firmenfeld', () => {
  it('bricht die Firma nach dem Bindestrich um', () => {
    expect(firmaZeilen('Elektro-Glaser')).toEqual(['Elektro-', 'Glaser'])
    expect(firmaZeilen('Muster')).toEqual(['Muster'])
    expect(firmaZeilen('  ')).toEqual([])
  })

  it('prüft gespeicherte Werte', () => {
    expect(firmenfeldPruefen({ firma: 5, form: 'GmbH', logo: { daten: 'javascript:x' } })).toEqual({ firma: '', form: 'GmbH', logo: undefined })
  })

  it('verlängert jedes Etikett um das Feld und setzt die Gesellschaftsform hochkant', () => {
    const ohne = etiketten({ ...opt, firmenfeld: false }, feld)
    const mit = etiketten(opt, feld)
    const b = firmenfeldMasse(feld, 9.88).breite
    expect(mit[0].w - ohne[0].w).toBeCloseTo(b, 1)
    const s = toolSvg(opt, feld).svg
    expect(s).toContain('rotate(-90)')
    expect(s).toContain('>GmbH<')
    expect(s).toContain('filter="url(#logo-weiss)"')
  })

  it('ohne Einstellung oder ausgeschaltet kein Feld', () => {
    expect(toolSvg(opt, { firma: '', form: '' }).svg).not.toContain('rotate(-90)')
    expect(toolSvg({ ...opt, firmenfeld: false }, feld).svg).not.toContain('GmbH')
  })

  it('Halbschnitt: ein Bild je Etikett ohne Schneidmarken', () => {
    const b = toolSvgEinzeln({ ...opt, halbschnitt: true }, feld)
    expect(b).toHaveLength(2)
    expect(b[0].svg).not.toContain('<line')
  })

  it('übernimmt neue Optionen aus dem Speicher', () => {
    const o = toolOptionenPruefen({ halbschnitt: true, firmenfeld: true })
    expect(o.halbschnitt && o.firmenfeld).toBe(true)
    expect(toolOptionenPruefen({}).halbschnitt).toBe(false)
  })
})
