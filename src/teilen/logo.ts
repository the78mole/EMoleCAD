import type { BlattLogo } from '../schematic/blatt'

/**
 * Logo für den Teilen-Link verkleinern. Im Schriftfeld ist das Logo höchstens
 * 36 × 32 mm groß; 160 px an der langen Kante reichen dort für ~120 dpi im Druck
 * und halten den Link klein (typisch 3–10 KB statt mehrerer 100 KB).
 */
export const LINK_LOGO_PX = 160

const bildLaden = (url: string) => new Promise<HTMLImageElement>((ok, fehler) => {
  const i = new Image()
  i.onload = () => ok(i)
  i.onerror = () => fehler(new Error('Das Logo konnte nicht gelesen werden.'))
  i.src = url
})

export async function logoFuerLink(logo: BlattLogo): Promise<BlattLogo> {
  const img = await bildLaden(logo.daten)
  const w0 = img.naturalWidth || logo.breite, h0 = img.naturalHeight || logo.hoehe
  const k = Math.min(1, LINK_LOGO_PX / Math.max(w0, h0))
  const breite = Math.max(1, Math.round(w0 * k)), hoehe = Math.max(1, Math.round(h0 * k))
  const c = document.createElement('canvas')
  c.width = breite
  c.height = hoehe
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0, breite, hoehe)
  const png = c.toDataURL('image/png')
  // JPEG ist bei Fotos/Verläufen viel kleiner; Hintergrund weiß wie das Papier
  g.globalCompositeOperation = 'destination-over'
  g.fillStyle = '#fff'
  g.fillRect(0, 0, breite, hoehe)
  const jpg = c.toDataURL('image/jpeg', 0.8)
  const kandidaten = [png, jpg]
  // Ein schlankes SVG bleibt vektoriell, wenn es nicht größer ist als das Rasterbild
  // (ebenso ein Rasterbild, das schon klein genug ist)
  if (logo.daten.startsWith('data:image/svg+xml;base64,') || k === 1) kandidaten.unshift(logo.daten)
  const daten = kandidaten.reduce((a, b) => (b.length < a.length ? b : a))
  return daten === logo.daten ? logo : { daten, breite, hoehe }
}
