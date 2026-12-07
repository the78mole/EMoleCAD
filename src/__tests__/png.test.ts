import { describe, expect, it } from 'vitest'
import { mitAufloesung } from '../ui/png'
import { crc32 } from '../ui/zip'

function block(typ: string, daten: number[]): number[] {
  const t = [...typ].map((c) => c.charCodeAt(0))
  const crc = crc32(new Uint8Array([...t, ...daten]))
  const l = daten.length
  return [l >>> 24, (l >>> 16) & 255, (l >>> 8) & 255, l & 255, ...t, ...daten, crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255]
}
const SIGNATUR = [137, 80, 78, 71, 13, 10, 26, 10]
const typen = (png: Uint8Array) => {
  const d = new DataView(png.buffer)
  const out: string[] = []
  for (let p = 8; p < png.length; p += 12 + d.getUint32(p)) out.push(String.fromCharCode(...png.subarray(p + 4, p + 8)))
  return out
}

describe('PNG-Auflösung', () => {
  it('setzt pHYs nach IHDR und ersetzt einen vorhandenen', () => {
    const png = new Uint8Array([...SIGNATUR, ...block('IHDR', new Array(13).fill(0)), ...block('pHYs', new Array(9).fill(0)), ...block('IDAT', [1, 2]), ...block('IEND', [])])
    const neu = mitAufloesung(png, 360)
    expect(typen(neu)).toEqual(['IHDR', 'pHYs', 'IDAT', 'IEND'])
    const d = new DataView(neu.buffer)
    const p = 8 + 25
    expect(d.getUint32(p + 8)).toBe(14173) // 360 dpi in Pixel je Meter
    expect(neu[p + 16]).toBe(1)
    expect(d.getUint32(p + 17)).toBe(crc32(neu.subarray(p + 4, p + 17)))
  })
})
