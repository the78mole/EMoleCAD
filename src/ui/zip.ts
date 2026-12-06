/** Einfaches ZIP-Archiv ohne Kompression (Methode „stored“), z. B. für mehrere PDFs in einem Download */

const CRC_TABELLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(d: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < d.length; i++) c = CRC_TABELLE[(c ^ d[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipDatei { name: string; daten: Uint8Array }

/** Baut das Archiv; Dateinamen in UTF-8 (Flag 0x0800) */
export function zip(dateien: ZipDatei[]): Uint8Array {
  const enc = new TextEncoder()
  const teile: Uint8Array[] = []
  const verzeichnis: Uint8Array[] = []
  let versatz = 0
  for (const f of dateien) {
    const name = enc.encode(f.name)
    const crc = crc32(f.daten)
    const kopf = new Uint8Array(30 + name.length)
    const k = new DataView(kopf.buffer)
    k.setUint32(0, 0x04034b50, true)
    k.setUint16(4, 20, true)
    k.setUint16(6, 0x0800, true)
    k.setUint16(8, 0, true) // stored
    k.setUint16(10, 0, true)
    k.setUint16(12, 0x21, true) // 1980-01-01
    k.setUint32(14, crc, true)
    k.setUint32(18, f.daten.length, true)
    k.setUint32(22, f.daten.length, true)
    k.setUint16(26, name.length, true)
    kopf.set(name, 30)
    const eintrag = new Uint8Array(46 + name.length)
    const e = new DataView(eintrag.buffer)
    e.setUint32(0, 0x02014b50, true)
    e.setUint16(4, 20, true)
    e.setUint16(6, 20, true)
    e.setUint16(8, 0x0800, true)
    e.setUint16(14, 0x21, true)
    e.setUint32(16, crc, true)
    e.setUint32(20, f.daten.length, true)
    e.setUint32(24, f.daten.length, true)
    e.setUint16(28, name.length, true)
    e.setUint32(42, versatz, true)
    eintrag.set(name, 46)
    teile.push(kopf, f.daten)
    verzeichnis.push(eintrag)
    versatz += kopf.length + f.daten.length
  }
  const vzLaenge = verzeichnis.reduce((a, x) => a + x.length, 0)
  const ende = new Uint8Array(22)
  const z = new DataView(ende.buffer)
  z.setUint32(0, 0x06054b50, true)
  z.setUint16(8, dateien.length, true)
  z.setUint16(10, dateien.length, true)
  z.setUint32(12, vzLaenge, true)
  z.setUint32(16, versatz, true)
  const alle = [...teile, ...verzeichnis, ende]
  const out = new Uint8Array(alle.reduce((a, x) => a + x.length, 0))
  let p = 0
  for (const x of alle) { out.set(x, p); p += x.length }
  return out
}
