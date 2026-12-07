import { describe, expect, it } from 'vitest'
import { crc32, zip } from '../ui/zip'

describe('ZIP', () => {
  it('berechnet CRC-32 nach Norm', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('legt Dateien unkomprimiert mit Verzeichnis ab', () => {
    const a = new TextEncoder().encode('%PDF-1 A')
    const b = new TextEncoder().encode('%PDF-1 Bä')
    const z = zip([{ name: 'Mappe_1.pdf', daten: a }, { name: 'Mappe_2_Küche.pdf', daten: b }])
    const v = new DataView(z.buffer, z.byteOffset, z.byteLength)
    // Endsatz: 2 Einträge, Verzeichnis direkt hinter den Daten
    const ende = z.length - 22
    expect(v.getUint32(ende, true)).toBe(0x06054b50)
    expect(v.getUint16(ende + 10, true)).toBe(2)
    let p = v.getUint32(ende + 16, true)
    const namen: string[] = []
    for (let i = 0; i < 2; i++) {
      expect(v.getUint32(p, true)).toBe(0x02014b50)
      const n = v.getUint16(p + 28, true)
      const lokal = v.getUint32(p + 42, true)
      const name = new TextDecoder().decode(z.subarray(p + 46, p + 46 + n))
      namen.push(name)
      // lokaler Kopf mit denselben Daten
      expect(v.getUint32(lokal, true)).toBe(0x04034b50)
      const laenge = v.getUint32(lokal + 18, true)
      const daten = z.subarray(lokal + 30 + n, lokal + 30 + n + laenge)
      expect(crc32(daten)).toBe(v.getUint32(p + 16, true))
      expect(daten).toEqual(i ? b : a)
      p += 46 + n
    }
    expect(namen).toEqual(['Mappe_1.pdf', 'Mappe_2_Küche.pdf'])
  })
})
