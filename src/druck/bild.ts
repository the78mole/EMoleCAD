import type { SvgBild } from '../schematic/beschriftung'
import { mmZuPunkte, type Bitmap } from './ptouch'

/**
 * SVG (Maße in mm, Länge = x in Vorschubrichtung) mit 180 dpi in eine 1-Bit-Bitmap wandeln.
 * Ist das Bild höher als `maxPunkte`, wird es proportional verkleinert.
 */
export async function svgZuBitmap(bild: SvgBild, maxPunkte: number): Promise<Bitmap> {
  let w = Math.max(1, mmZuPunkte(bild.breite))
  let h = Math.max(1, mmZuPunkte(bild.hoehe))
  if (h > maxPunkte) { w = Math.max(1, Math.round((w * maxPunkte) / h)); h = maxPunkte }
  const svg = bild.svg.replace(/width="[^"]*mm" height="[^"]*mm"/, `width="${w}" height="${h}"`)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) throw new Error('Canvas nicht verfügbar')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, h)
    g.drawImage(img, 0, 0, w, h)
    const px = g.getImageData(0, 0, w, h).data
    const bits = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        // Helligkeit unter der Schwelle = Punkt drucken (Farben wie Rot werden schwarz)
        const hell = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
        if (hell < 160) bits[x * h + y] = 1
      }
    }
    return { laenge: w, hoehe: h, bits }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Bitmap als Canvas für die Vorschau: ein Punkt = `zoom` Pixel, auf voller Kopfbreite des Mediums */
export function bitmapZuCanvas(b: Bitmap, druckPunkte: number, zoom: number, c: HTMLCanvasElement) {
  const versatz = Math.floor((druckPunkte - b.hoehe) / 2)
  c.width = b.laenge * zoom
  c.height = druckPunkte * zoom
  const g = c.getContext('2d')
  if (!g) return
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#111'
  for (let x = 0; x < b.laenge; x++) {
    for (let y = 0; y < b.hoehe; y++) if (b.bits[x * b.hoehe + y]) g.fillRect(x * zoom, (y + versatz) * zoom, zoom, zoom)
  }
}
