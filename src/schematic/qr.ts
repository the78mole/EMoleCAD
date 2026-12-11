import qrcode from 'qrcode-generator'
import { esc, Svg } from './svg'

/** QR-Code als Vektor (ein Pfad aus Quadraten), damit er im PDF scharf bleibt und keine Bildwandlung braucht. */

/** Modulmatrix eines QR-Codes (Fehlerkorrektur M, Version automatisch), true = dunkel */
export function qrModule(text: string): boolean[][] {
  const q = qrcode(0, 'M')
  q.addData(text, 'Byte')
  q.make()
  const n = q.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)))
}

/** Ruhezone um den Code in Modulen (Norm: 4) */
export const RUHEZONE = 4

/** QR-Code in ein Quadrat der Kantenlänge `groesse` zeichnen; die weiße Ruhezone liegt außen herum.
 *  Passt der Text nicht in einen QR-Code, bleibt die Fläche leer (false). */
export function zeichneQr(s: Svg, x: number, y: number, groesse: number, text: string): boolean {
  let m: boolean[][]
  try { m = qrModule(text) } catch { return false }
  const n = m.length
  const z = groesse / n
  const r = (v: number) => Math.round(v * 1000) / 1000
  s.rechteck(x - RUHEZONE * z, y - RUHEZONE * z, groesse + 2 * RUHEZONE * z, groesse + 2 * RUHEZONE * z, { fuellung: '#fff', farbe: 'none', breite: 0 })
  const d: string[] = []
  for (let row = 0; row < n; row++) {
    // waagrechte Läufe dunkler Module zusammenfassen
    for (let c = 0; c < n; c++) {
      if (!m[row][c]) continue
      let e = c
      while (e + 1 < n && m[row][e + 1]) e++
      d.push(`M${r(x + c * z)} ${r(y + row * z)}h${r((e - c + 1) * z)}v${r(z)}h${r(-(e - c + 1) * z)}z`)
      c = e
    }
  }
  s.roh(`<path d="${d.join('')}" fill="#000" stroke="none"/>`)
  return true
}

/** Verweis auf `href`, klickbar im Bereich x, y, w, h (mm). `data-bereich` trägt den Bereich für den
 *  PDF-Export, der daraus einen Link setzt (svg2pdf.js rechnet die Lage von `<a>` falsch um). */
export function verweis(s: Svg, href: string, inhalt: Svg, x: number, y: number, w: number, h: number) {
  const r = (v: number) => Math.round(v * 100) / 100
  s.roh(`<a href="${esc(href)}" target="_blank" data-bereich="${[x, y, w, h].map(r).join(' ')}">${inhalt.toString()}</a>`)
}
