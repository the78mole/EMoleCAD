import { describe, expect, it } from 'vitest'
import { MEDIEN, druckauftrag, leereBitmap, mediumSuchen, packBits, packBitsEntpacken, rasterZeile, statusLesen, vorschubUndSchnitt, type AuftragsOptionen } from '../druck/ptouch'
import { bandPruefen } from '../druck/drucker'
import { STANDARD_TOOLS, etiketten, textTeile, toolMedium, toolSvg } from '../druck/werkzeuge'

const tze12 = mediumSuchen('tze', 12)!
const opt = (o: Partial<AuftragsOptionen> = {}): AuftragsOptionen => ({ medium: tze12, rand: 2, halbschnitt: false, vollschnittAlle: 1, kettendruck: true, ...o })

/** Steuerbefehl ESC i <b> suchen und die folgenden n Byte liefern */
function befehl(d: Uint8Array, b: number, n: number, ab = 0): number[] | undefined {
  for (let i = ab; i < d.length - 2; i++) if (d[i] === 0x1b && d[i + 1] === 0x69 && d[i + 2] === b) return [...d.subarray(i + 3, i + 3 + n)]
  return undefined
}

describe('PackBits', () => {
  it('packt und entpackt verlustfrei', () => {
    const muster = [new Uint8Array(16), Uint8Array.from({ length: 16 }, (_, i) => i), Uint8Array.of(1, 1, 1, 2, 3, 4, 4, 4, 4, 5), Uint8Array.from({ length: 300 }, (_, i) => (i % 7 < 3 ? 9 : i & 0xff))]
    for (const m of muster) expect([...packBitsEntpacken(packBits(m))]).toEqual([...m])
  })
  it('fasst Wiederholungen zusammen', () => {
    expect([...packBits(new Uint8Array(16))]).toEqual([0xf1, 0])
  })
})

describe('Rasterzeile', () => {
  it('setzt Punkt 0 der Bitmap auf das höchste Bit beim Rand', () => {
    const b = leereBitmap(1, 2)
    b.bits[0] = 1
    b.bits[1] = 1
    const z = rasterZeile(b, 0, 29)
    // Punkte 29 und 30 → Byte 3, Bits 0x04 und 0x02
    expect(z[3]).toBe(0x06)
    expect(z.reduce((a, v) => a + v, 0)).toBe(6)
  })
})

describe('Druckauftrag', () => {
  it('beginnt mit Init und Raster-Modus und endet mit Druck + Vorschub', () => {
    const d = druckauftrag([leereBitmap(10, 70)], opt())
    expect(d.subarray(0, 100).every((v) => v === 0)).toBe(true)
    expect([...d.subarray(100, 106)]).toEqual([0x1b, 0x40, 0x1b, 0x69, 0x61, 0x01])
    expect(d[d.length - 1]).toBe(0x1a)
    expect(befehl(d, 0x21, 1)).toEqual([0x00])
  })
  it('schreibt Medium, Länge und Seitennummer in ESC i z', () => {
    const d = druckauftrag([leereBitmap(300, 70)], opt())
    expect(befehl(d, 0x7a, 10)).toEqual([0x86, 0x01, 12, 0, 0x2c, 0x01, 0, 0, 0, 0])
  })
  it('Kettendruck lässt Bit 3 frei, sonst „kein Kettendruck“; Halbschnitt = Bit 2', () => {
    expect(befehl(druckauftrag([leereBitmap(5, 70)], opt()), 0x4b, 1)).toEqual([0x00])
    expect(befehl(druckauftrag([leereBitmap(5, 70)], opt({ kettendruck: false })), 0x4b, 1)).toEqual([0x08])
    expect(befehl(druckauftrag([leereBitmap(5, 70), leereBitmap(5, 70)], opt({ halbschnitt: true, vollschnittAlle: 2 })), 0x4b, 1)).toEqual([0x04])
  })
  it('Auto-Schnitt und Vollschnitt nach n Seiten', () => {
    const d = druckauftrag([leereBitmap(5, 70), leereBitmap(5, 70), leereBitmap(5, 70)], opt({ halbschnitt: true, vollschnittAlle: 3 }))
    expect(befehl(d, 0x4d, 1)).toEqual([0x40])
    expect(befehl(d, 0x41, 1)).toEqual([3])
    expect(befehl(druckauftrag([leereBitmap(5, 70)], opt({ vollschnittAlle: 0 })), 0x4d, 1)).toEqual([0])
  })
  it('Rand in Punkten (180 dpi) und Seitenende FF zwischen den Seiten', () => {
    const d = druckauftrag([leereBitmap(3, 70), leereBitmap(3, 70)], opt({ rand: 4 }))
    expect(befehl(d, 0x64, 2)).toEqual([28, 0])
    // erste Seite: auf 5 mm (35 Zeilen) mit Leerzeilen „Z“ aufgefüllt, dann FF
    const i = d.indexOf(0x5a)
    expect([...d.subarray(i, i + 36)]).toEqual([...Array(35).fill(0x5a), 0x0c])
  })
  it('Rasterzeilen mit Inhalt als G + Länge + PackBits, mittig im Druckbereich', () => {
    const b = leereBitmap(1, 70)
    b.bits.fill(1)
    const d = druckauftrag([b], opt())
    const i = d.indexOf(0x47, 120)
    const n = d[i + 1] | (d[i + 2] << 8)
    const z = packBitsEntpacken(d.subarray(i + 3, i + 3 + n))
    expect(z.length).toBe(16)
    // 12-mm-Band: Punkte 29 … 98
    let gesetzt = 0
    for (let p = 0; p < 128; p++) if (z[p >> 3] & (0x80 >> (p & 7))) { gesetzt++; expect(p).toBeGreaterThanOrEqual(29); expect(p).toBeLessThan(99) }
    expect(gesetzt).toBe(70)
  })
  it('lehnt zu hohe Bilder ab', () => {
    expect(() => druckauftrag([leereBitmap(2, 80)], opt())).toThrow(/nur 70/)
  })
  it('Vorschub & Schnitt druckt ohne Kettendruck', () => {
    expect(befehl(vorschubUndSchnitt(tze12), 0x4b, 1)).toEqual([0x08])
  })
  it('Vorschub & Schnitt und zu kurze Seiten haben mindestens 5 mm (sonst hängt der E560BT)', () => {
    const zeilen = (d: Uint8Array) => { const z = befehl(d, 0x7a, 8)!; return z[4] | (z[5] << 8) | (z[6] << 16) | (z[7] << 24) }
    expect(zeilen(vorschubUndSchnitt(tze12))).toBeGreaterThanOrEqual(35)
    const d = druckauftrag([leereBitmap(3, 70)], opt())
    expect(zeilen(d)).toBe(35)
    // alle 35 Rasterzeilen folgen (hier leer: Z)
    expect(d.filter((b) => b === 0x5a).length).toBeGreaterThanOrEqual(35)
  })
})

describe('Status', () => {
  const status = (f: (d: Uint8Array) => void) => { const d = new Uint8Array(32); d[0] = 0x80; d[1] = 0x20; d[2] = 0x42; f(d); return statusLesen(d) }
  it('erkennt Band und Schrumpfschlauch', () => {
    expect(status((d) => { d[10] = 12; d[11] = 0x01 }).medium?.name).toBe('TZe 12 mm')
    expect(status((d) => { d[10] = 5; d[11] = 0x17 }).medium?.name).toBe('HSe 3:1 5,2 mm')
    expect(status((d) => { d[10] = 6; d[11] = 0x01 }).medium?.punkte).toBe(32)
  })
  it('flexibles Band (0x14) zählt als TZe und wird so im Auftrag gemeldet', () => {
    const s = status((d) => { d[10] = 12; d[11] = 0x14 })
    expect(s.medium?.name).toBe('TZe 12 mm')
    expect(s.sorte).toBe('flexibel (FX)')
    expect(bandPruefen(s, tze12)).toBeUndefined()
    expect(befehl(druckauftrag([leereBitmap(2, 70)], opt({ medienCode: 0x14 })), 0x7a, 2)).toEqual([0x86, 0x14])
  })
  it('liest Fehler und Typ', () => {
    const s = status((d) => { d[8] = 0x01; d[9] = 0x10; d[18] = 0x02 })
    expect(s.fehler).toEqual(['kein Band eingelegt', 'Deckel offen'])
    expect(s.typ).toBe(2)
  })
  it('Fehlermeldung ohne bekannte Bits gilt als Fehler', () => {
    expect(status((d) => { d[18] = 0x02; d[10] = 12; d[11] = 1 }).fehler).toHaveLength(1)
  })
  it('Bandprüfung: falsches oder unbekanntes Band wird abgelehnt', () => {
    expect(bandPruefen(status((d) => { d[10] = 12; d[11] = 1 }), tze12)).toBeUndefined()
    expect(bandPruefen(status((d) => { d[10] = 6; d[11] = 1 }), tze12)).toMatch(/TZe 6 mm/)
    expect(bandPruefen(status((d) => { d[10] = 12; d[11] = 0x42 }), tze12)).toMatch(/Unbekanntes Band/)
    expect(bandPruefen(status(() => undefined), tze12)).toMatch(/Kein Band/)
  })
  it('weist kaputte Antworten ab', () => {
    expect(() => statusLesen(new Uint8Array(10))).toThrow()
  })
})

describe('Medien', () => {
  it('Druckbereich passt auf den 128-Punkt-Kopf', () => {
    for (const m of MEDIEN) expect(m.rand + m.punkte).toBeLessThanOrEqual(128)
  })
})

describe('Tools', () => {
  it('setzt Unterstrich als tiefgestellt', () => {
    expect(textTeile('U_NSM')).toEqual([{ text: 'U', tief: false }, { text: 'NSM', tief: true }])
    expect(textTeile('60%')).toEqual([{ text: '60%', tief: false }])
    expect(textTeile('I_{L1} gesamt')).toEqual([{ text: 'I', tief: false }, { text: 'L1', tief: true }, { text: ' gesamt', tief: false }])
  })
  it('§14a-Satz: sechs Etiketten lückenlos hintereinander, Sätze wiederholt', () => {
    const e = etiketten({ ...STANDARD_TOOLS, saetze: 2 })
    expect(e.map((x) => x.text).slice(0, 6)).toEqual(['U_NSM', '60%', '30%', '0%', 'U_StVE', 'StVE'])
    expect(e).toHaveLength(12)
    for (let i = 1; i < e.length; i++) expect(e[i].x).toBeCloseTo(e[i - 1].x + e[i - 1].w)
  })
  it('feste Länge und Schneidmarken im SVG', () => {
    const o = { ...STANDARD_TOOLS, laenge: 20 }
    const s = toolSvg(o)
    expect(s.breite).toBe(120)
    expect(s.hoehe).toBeCloseTo((toolMedium(o).punkte / 180) * 25.4)
    // je Grenze zwei Marken (oben und unten), 7 Grenzen
    expect(s.svg.match(/<line/g)).toHaveLength(14)
    expect(toolSvg({ ...o, schneidmarken: false }).svg).not.toContain('<line')
    expect(s.svg).toContain('<tspan font-size="1.75" dy="0.63">NSM</tspan>')
  })
})
