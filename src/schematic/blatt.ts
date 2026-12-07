import type { Projekt } from '../model/types'
import type { Plan, Modus } from './render'
import { Svg, esc, textBreite } from './svg'
import type { Logo } from '../einstellungen/logo'

/** Logo im Schriftfeld (App-Einstellung) */
export type BlattLogo = Pick<Logo, 'daten' | 'breite' | 'hoehe'>
/** Breite des Logofelds links neben dem ISO-Schriftfeld in mm */
const LOGO_FELD = 40

export interface Vorlage {
  id: string
  label: string
  /** Blattgröße in mm; 0 = an Inhalt anpassen */
  breite: number
  hoehe: number
  rahmen: boolean
  schriftfeld: 'iso' | 'kompakt' | 'keins'
}

export const VORLAGEN: Vorlage[] = [
  { id: 'a3', label: 'DIN A3 quer, Schriftfeld', breite: 420, hoehe: 297, rahmen: true, schriftfeld: 'iso' },
  { id: 'a4', label: 'DIN A4 quer, Schriftfeld', breite: 297, hoehe: 210, rahmen: true, schriftfeld: 'iso' },
  { id: 'a3k', label: 'DIN A3 quer, kompakt', breite: 420, hoehe: 297, rahmen: true, schriftfeld: 'kompakt' },
  { id: 'a4k', label: 'DIN A4 quer, kompakt', breite: 297, hoehe: 210, rahmen: true, schriftfeld: 'kompakt' },
  { id: 'frei', label: 'Ohne Rahmen (Bildschirm)', breite: 0, hoehe: 0, rahmen: false, schriftfeld: 'keins' },
]

export interface Blatt {
  svg: string
  breite: number
  hoehe: number
}

const TITEL: Record<Modus, string> = {
  einpolig: 'Übersichtsschaltplan (einpolig)',
  allpolig: 'Stromlaufplan (allpolig)',
}

/** `zusatz`: hinter die Zeichnungsart im Schriftfeld, z. B. der Schrank einer Dokumentationsmappe */
export function erzeugeBlatt(plan: Plan, p: Projekt, modus: Modus, v: Vorlage, blattNr = 1, blattGesamt = 1, farbig = true, logo?: BlattLogo, zusatz?: string): Blatt {
  if (v.breite === 0) {
    const w = plan.breite + 10, h = plan.hoehe + 10
    return {
      breite: w, hoehe: h,
      svg: huelle(w, h, `<rect width="${w}" height="${h}" fill="#fff"/><g transform="translate(5 5)">${plan.inhalt}</g>`),
    }
  }
  const { W, H, L, U, sfHoehe, dx, dy, massstab } = aufteilung(plan, modus, v)
  const s = new Svg()
  rahmen(s, p, v, zusatz ? `${TITEL[modus]} · ${zusatz}` : TITEL[modus], blattNr, blattGesamt, logo)

  if (modus === 'allpolig' && farbig) {
    // Leiterlegende links unten
    const lx = L + 4, ly = H - U - sfHoehe - 6
    const farben: [string, string][] = [['L1', '#7a4a1e'], ['L2', '#111111'], ['L3', '#7d7d7d'], ['N', '#1f6fd1'], ['PE', '#2e9e3e'], ['L+', '#c62828'], ['L-', '#1f3fa8']]
    farben.forEach(([n, f], i) => {
      s.linie(lx + i * 14, ly, lx + i * 14 + 6, ly, { farbe: f, breite: 0.6 })
      s.text(lx + i * 14 + 7, ly + 0.8, n, { groesse: 2 })
    })
  }

  // Zeichenfläche
  s.roh(`<g transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)}) scale(${massstab.toFixed(4)})">${plan.inhalt}</g>`)
  return { breite: W, hoehe: H, svg: huelle(W, H, s.toString()) }
}

/** Rahmen mit Randeinteilung (Planquadrate) und Schriftfeld eines Blatts fester Größe */
export function rahmen(s: Svg, p: Projekt, v: Vorlage, titel: string, blattNr = 1, blattGesamt = 1, logo?: BlattLogo) {
  const { W, H, L, R, O, U, spalten, zeilen, sw, zh, sfHoehe } = raster(v)
  s.rechteck(0, 0, W, H, { farbe: 'none', fuellung: '#fff' })
  s.rechteck(L, O, W - L - R, H - O - U, { breite: 0.7, fuellung: 'none' })
  // Planquadrate: Spalten 1, 2, … und Zeilen A, B, … am Rahmen
  for (let i = 0; i < spalten; i++) {
    const x = L + i * sw
    if (i > 0) { s.linie(x, O, x, O + 3, { breite: 0.25 }); s.linie(x, H - U - 3, x, H - U, { breite: 0.25 }) }
    s.text(x + sw / 2, O - 2.5, String(i + 1), { groesse: 2.5, anker: 'middle' })
    s.text(x + sw / 2, H - U + 4.5, String(i + 1), { groesse: 2.5, anker: 'middle' })
  }
  for (let j = 0; j < zeilen; j++) {
    const y = O + j * zh
    const b = String.fromCharCode(65 + j)
    if (j > 0) { s.linie(L, y, L + 3, y, { breite: 0.25 }); s.linie(W - R - 3, y, W - R, y, { breite: 0.25 }) }
    s.text(L - 3, y + zh / 2 + 1, b, { groesse: 2.5, anker: 'middle' })
    s.text(W - R + 4, y + zh / 2 + 1, b, { groesse: 2.5, anker: 'middle' })
  }

  const info = p.projekt
  if (v.schriftfeld === 'iso') {
    // im Hochformat reicht die Breite nicht für Logo-Feld und volles Schriftfeld: Felder dann schmaler
    const sfB = Math.min(180, W - L - R - (logo ? LOGO_FELD : 0))
    const f = sfB / 180
    const x0 = W - R - sfB, y0 = H - U - sfHoehe
    s.rechteck(x0, y0, sfB, sfHoehe, { breite: 0.7 })
    const feld = (x: number, y: number, w: number, h: number, titel: string, wert: string, gr = 3, fett = false) => {
      s.rechteck(x, y, w, h, { breite: 0.25, fuellung: 'none' })
      s.text(x + 1.2, y + 2.6, titel, { groesse: 1.8, farbe: '#555' })
      // lange Werte (z. B. Zeichnung mit Schrank) verkleinern, damit sie im Feld bleiben
      const b = textBreite(wert, gr, fett)
      const g = b > w - 2.4 ? Math.max(1.8, (gr * (w - 2.4)) / b) : gr
      s.text(x + 1.2, y + h - 1.8, g < gr && textBreite(wert, g, fett) > w - 2.4 ? kuerzen(wert, g, w - 2.4, fett) : wert, { groesse: g, fett })
    }
    feld(x0, y0, 110 * f, 12, 'Projekt', info.titel ?? '', 3.6, true)
    feld(x0 + 110 * f, y0, 70 * f, 12, 'Kunde', info.kunde ?? '', 2.8)
    feld(x0, y0 + 12, 110 * f, 12, 'Zeichnung', titel, 3.6, true)
    feld(x0 + 110 * f, y0 + 12, 70 * f, 12, 'Anlagenadresse', info.adresse ?? '', 2.4)
    feld(x0, y0 + 24, 45 * f, 12, 'Erstellt', info.ersteller ?? '', 2.6)
    feld(x0 + 45 * f, y0 + 24, 25 * f, 12, 'Datum', info.datum ?? '', 2.6)
    feld(x0 + 70 * f, y0 + 24, 40 * f, 12, 'Zeichnungsnummer', info.zeichnungsnummer ?? '', 2.6)
    feld(x0 + 110 * f, y0 + 24, 20 * f, 12, 'Rev.', info.revision ?? '', 2.6)
    feld(x0 + 130 * f, y0 + 24, 25 * f, 12, 'Netz', `${p.netz.form}`, 2.6)
    feld(x0 + 155 * f, y0 + 24, 25 * f, 12, 'Blatt', `${blattNr} / ${blattGesamt}`, 2.6)
    let links = x0
    if (logo) {
      // eigenes Feld links neben dem Schriftfeld, volle Höhe
      links = x0 - LOGO_FELD
      s.rechteck(links, y0, LOGO_FELD, sfHoehe, { breite: 0.7, fuellung: '#fff' })
      s.bild(links + 2, y0 + 2, LOGO_FELD - 4, sfHoehe - 4, logo.daten)
    }
    // links daneben, wenn Platz ist (Querformat), sonst über dem Schriftfeld
    if (links - L >= 40) s.text(links - 2, H - U - 1.5, 'erstellt mit EMoleCAD', { groesse: 1.8, anker: 'end', farbe: '#999' })
    else s.text(W - R - 1, y0 - 1.5, 'erstellt mit EMoleCAD', { groesse: 1.8, anker: 'end', farbe: '#999' })
  } else if (v.schriftfeld === 'kompakt') {
    const y0 = H - U - sfHoehe
    s.linie(L, y0, W - R, y0, { breite: 0.5 })
    let tx = L + 3
    if (logo) {
      // Logo links in der Zeile, Höhe 8 mm, Breite nach Seitenverhältnis (max. 30 mm)
      const lh = sfHoehe - 2, lw = Math.min(30, lh * (logo.breite / logo.hoehe))
      s.bild(L + 2, y0 + 1, lw, lh, logo.daten)
      tx = L + 2 + lw + 3
    }
    const rechts = `${info.ersteller ?? ''}  ${info.datum ?? ''}   ${p.netz.form}   Blatt ${blattNr}/${blattGesamt}`
    // Titel auf den Platz bis zu den Angaben rechts kürzen (Breite geschätzt, Helvetica)
    const platz = W - R - 3 - textBreite(rechts, 2.6) - 6 - tx
    s.text(tx, y0 + 6.5, kuerzen(`${info.titel ?? ''}  –  ${titel}`, 3.2, platz, true), { groesse: 3.2, fett: true })
    s.text(W - R - 3, y0 + 6.5, rechts, { groesse: 2.6, anker: 'end' })
  }
}

/** Text mit „…“ kürzen, bis er in die Breite passt */
function kuerzen(t: string, groesse: number, breite: number, fett = false) {
  if (textBreite(t, groesse, fett) <= breite) return t
  const n = Math.max(0, Math.floor(breite / (groesse * (fett ? 0.6 : 0.55))) - 1)
  return t.slice(0, n).trimEnd() + '…'
}

/** Maße eines Blatts: Rahmen, Planquadrate, Schriftfeld und Lage/Maßstab der Zeichenfläche */
function raster(v: Vorlage) {
  const W = v.breite, H = v.hoehe
  // Rahmen: 20 mm Heftrand links, sonst 10 mm
  const L = 20, R = 10, O = 10, U = 10
  const spalten = Math.round((W - L - R) / 50), zeilen = Math.round((H - O - U) / 50)
  const sw = (W - L - R) / spalten, zh = (H - O - U) / zeilen
  const sfHoehe = v.schriftfeld === 'iso' ? 36 : v.schriftfeld === 'kompakt' ? 10 : 0
  return { W, H, L, R, O, U, spalten, zeilen, sw, zh, sfHoehe }
}

/** Freie Zeichenfläche eines Blatts fester Größe (innerhalb des Rahmens, über dem Schriftfeld), in mm */
export function zeichenflaeche(v: Vorlage) {
  const { W, H, L, R, O, U, sfHoehe } = raster(v)
  return { x: L + 5, y: O + 5, w: W - L - R - 10, h: H - O - U - 10 - sfHoehe }
}

function aufteilung(plan: Pick<Plan, 'breite' | 'hoehe'>, modus: Modus, v: Vorlage) {
  const r = raster(v)
  const { W, H, L, R, O, U, sfHoehe } = r
  const aw = W - L - R - 10
  const ah = H - O - U - 10 - sfHoehe - (modus === 'allpolig' ? 6 : 0)
  const massstab = Math.min(aw / plan.breite, ah / plan.hoehe, 1.5)
  // linksbündig
  return { ...r, dx: L + 5, dy: O + 5, massstab }
}

/** Planquadrat („B1“: Zeile B, Spalte 1) eines Punkts der Zeichnung (Planmaß) auf dem Blatt;
 *  undefined bei der Vorlage ohne feste Blattgröße (dort zeichnet erzeugeBlatt keine Randeinteilung) */
export function planquadrat(plan: Pick<Plan, 'breite' | 'hoehe'>, modus: Modus, v: Vorlage, x: number, y: number): string | undefined {
  if (v.breite === 0) return undefined
  const a = aufteilung(plan, modus, v)
  const px = a.dx + x * a.massstab, py = a.dy + y * a.massstab
  const sp = Math.min(a.spalten, Math.max(1, Math.floor((px - a.L) / a.sw) + 1))
  const ze = Math.min(a.zeilen, Math.max(1, Math.floor((py - a.O) / a.zh) + 1))
  return `${String.fromCharCode(64 + ze)}${sp}`
}

export function huelle(w: number, h: number, inhalt: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">${inhalt}</svg>`
}

export { esc }
