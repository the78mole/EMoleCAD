import { describe, expect, it } from 'vitest'
import { kanalHoehe, paPunkte, STUMMEL, UNTER } from '../editor/paWeg'

describe('Führung der PA-Leitung im Node-Editor', () => {
  it('liegt ein Anschluss schon unter den Knoten, läuft sie auf seiner Höhe und knickt erst am Gegenanschluss', () => {
    const kanal = kanalHoehe(114, 1530, -Infinity, -Infinity, [{ x: 300, y: 200, w: 170, h: 70 }, { x: 300, y: 340, w: 170, h: 70 }])
    expect(kanal).toBe(410 + UNTER)
    const p = paPunkte({ x: 100, y: 500, r: 1 }, { x: 1544, y: 131, r: -1 }, kanal)
    expect(p).toEqual([
      { x: 100, y: 500 },
      { x: 1544 - STUMMEL, y: 500 },
      { x: 1544 - STUMMEL, y: 131 },
      { x: 1544, y: 131 },
    ])
  })
  it('geht unter die Knoten, wenn beide Anschlüsse höher liegen', () => {
    const p = paPunkte({ x: 0, y: 100, r: 1 }, { x: 600, y: 120, r: -1 }, 432)
    expect(p.map((q) => q.y)).toEqual([100, 100, 432, 432, 120, 120])
    expect(p[1].x).toBe(STUMMEL)
    expect(p[3].x).toBe(600 - STUMMEL)
  })
  it('ohne Hindernis knickt sie nur an den Anschlüssen', () => {
    const p = paPunkte({ x: 0, y: 100, r: 1 }, { x: 600, y: 100, r: -1 }, kanalHoehe(14, 586, -Infinity, -Infinity, []))
    expect(p).toEqual([{ x: 0, y: 100 }, { x: 600, y: 100 }])
  })
  it('übereinander: außen herum auf derselben Seite', () => {
    const p = paPunkte({ x: 170, y: 50, r: 1 }, { x: 210, y: 300, r: 1 }, 0)
    expect(p).toEqual([{ x: 170, y: 50 }, { x: 210 + STUMMEL, y: 50 }, { x: 210 + STUMMEL, y: 300 }, { x: 210, y: 300 }])
  })
  it('schmaler Spalt: Knick in der Mitte des Spalts statt im Gegenknoten', () => {
    const p = paPunkte({ x: 170, y: 50, r: 1 }, { x: 190, y: 150, r: -1 }, 0)
    expect(p).toEqual([{ x: 170, y: 50 }, { x: 180, y: 50 }, { x: 180, y: 150 }, { x: 190, y: 150 }])
  })
})
