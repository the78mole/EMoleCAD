import { crc32 } from './zip'

/**
 * Setzt die Auflösung eines PNG (pHYs-Block direkt nach IHDR, ein vorhandener wird ersetzt),
 * damit Programme wie der P-touch Editor die Bildgröße in mm richtig übernehmen.
 */
export function mitAufloesung(png: Uint8Array, dpi: number): Uint8Array {
  const ppm = Math.round(dpi / 0.0254)
  const phys = new Uint8Array(21)
  const v = new DataView(phys.buffer)
  v.setUint32(0, 9)
  phys.set([0x70, 0x48, 0x59, 0x73], 4) // „pHYs“
  v.setUint32(8, ppm)
  v.setUint32(12, ppm)
  phys[16] = 1 // Einheit Meter
  v.setUint32(17, crc32(phys.subarray(4, 17)))
  const d = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const teile: Uint8Array[] = [png.subarray(0, 8)]
  let pos = 8
  while (pos + 12 <= png.length) {
    const laenge = d.getUint32(pos)
    const typ = String.fromCharCode(...png.subarray(pos + 4, pos + 8))
    const ende = pos + 12 + laenge
    if (typ !== 'pHYs') teile.push(png.subarray(pos, ende))
    if (typ === 'IHDR') teile.push(phys)
    pos = ende
  }
  const out = new Uint8Array(teile.reduce((a, t) => a + t.length, 0))
  let o = 0
  for (const t of teile) { out.set(t, o); o += t.length }
  return out
}
