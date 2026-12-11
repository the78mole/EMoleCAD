import type { Blatt } from '../schematic/blatt'
import { pdfText, svgElement } from '../schematic/svg'

export async function exportierePdf(blaetter: Blatt[], dateiname: string) {
  const doc = await pdfDokument(blaetter)
  doc.save(dateiname)
}

/** PDF als Bytes, z. B. für ein ZIP-Archiv mehrerer Mappen */
export async function pdfDaten(blaetter: Blatt[]): Promise<Uint8Array> {
  const doc = await pdfDokument(blaetter)
  return new Uint8Array(doc.output('arraybuffer'))
}

/**
 * Verweise (`<a data-bereich="x y w h">`) durch ihren Inhalt ersetzen und als Link-Bereiche (mm auf dem Blatt)
 * zurückgeben. svg2pdf.js setzt Links aus `<a>` an falscher Stelle, deshalb setzt der Export sie selbst.
 */
export function verweiseAuspacken(el: SVGSVGElement, b: Pick<Blatt, 'breite' | 'hoehe'>): { url: string; x: number; y: number; w: number; h: number }[] {
  const vb = (el.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  const sx = vb.length === 4 && vb[2] > 0 ? b.breite / vb[2] : 1
  const sy = vb.length === 4 && vb[3] > 0 ? b.hoehe / vb[3] : 1
  const ox = vb.length === 4 ? vb[0] : 0, oy = vb.length === 4 ? vb[1] : 0
  const out: { url: string; x: number; y: number; w: number; h: number }[] = []
  for (const a of [...el.querySelectorAll('a')]) {
    const url = a.getAttribute('href') ?? a.getAttribute('xlink:href') ?? ''
    const [x, y, w, h] = (a.getAttribute('data-bereich') ?? '').split(' ').map(Number)
    if (/^https?:\/\//.test(url) && [x, y, w, h].every(Number.isFinite)) out.push({ url, x: (x - ox) * sx, y: (y - oy) * sy, w: w * sx, h: h * sy })
    a.replaceWith(...a.childNodes)
  }
  return out
}

async function pdfDokument(blaetter: Blatt[]) {
  const { jsPDF } = await import('jspdf')
  await import('svg2pdf.js')
  const erst = blaetter[0]
  const ausrichtung = (b: Blatt) => (b.breite >= b.hoehe ? 'landscape' : 'portrait')
  const doc = new jsPDF({ orientation: ausrichtung(erst), unit: 'mm', format: [erst.breite, erst.hoehe], compress: true })
  const halter = document.createElement('div')
  halter.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden'
  document.body.appendChild(halter)
  try {
    for (let i = 0; i < blaetter.length; i++) {
      const b = blaetter[i]
      if (i > 0) doc.addPage([b.breite, b.hoehe], ausrichtung(b))
      const el = svgElement(b.svg)
      halter.replaceChildren(el)
      for (const t of el.querySelectorAll('text')) if (t.textContent) t.textContent = pdfText(t.textContent)
      const links = verweiseAuspacken(el, b)
      await doc.svg(el, { x: 0, y: 0, width: b.breite, height: b.hoehe })
      for (const l of links) doc.link(l.x, l.y, l.w, l.h, { url: l.url })
    }
  } finally {
    halter.remove()
  }
  doc.setProperties({ creator: 'EMoleCAD' })
  return doc
}

export function herunterladen(inhalt: string | Uint8Array<ArrayBuffer>, dateiname: string, mime: string) {
  const url = URL.createObjectURL(new Blob([inhalt], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = dateiname
  // im Dokument, damit alle Browser den Dateinamen übernehmen
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function dateiname(titel: string | undefined, endung: string) {
  const basis = (titel || 'schaltplan').replace(/[^\wäöüÄÖÜß-]+/g, '_').replace(/^_+|_+$/g, '')
  return `${basis || 'schaltplan'}.${endung}`
}
