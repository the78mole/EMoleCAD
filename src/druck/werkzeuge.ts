import type { SvgBild } from '../schematic/beschriftung'
import { Svg, esc, textBreite } from '../schematic/svg'
import { MEDIEN, punkteZuMm, type Medium } from './ptouch'

/**
 * Reiter „Tools“: freie Etiketten am Stück, z. B. Schrumpfschläuche für den §14a-Kabelsatz.
 * Alle Etiketten stehen hintereinander auf einem Band; kleine Schneidmarken oben und unten zeigen,
 * wo mit der Schere getrennt wird. `U_NSM` wird als U mit tiefgestelltem NSM gesetzt.
 */

export interface ToolOptionen {
  /** Name des Mediums aus MEDIEN */
  medium: string
  texte: string[]
  /** Schrifthöhe in mm */
  schrift: number
  /** Etikettlänge in mm, 0 = nach Text */
  laenge: number
  /** wie oft der ganze Satz gedruckt wird */
  saetze: number
  schneidmarken: boolean
}

export const VORLAGEN: { name: string; texte: string[] }[] = [
  { name: '§14a-Kabelsatz', texte: ['U_NSM', '60%', '30%', '0%', 'U_StVE', 'StVE'] },
  { name: 'Leiter 5-adrig (L1 L2 L3 N PE)', texte: ['L1', 'L2', 'L3', 'N', 'PE'] },
  { name: 'Leiter 3-adrig (L N PE)', texte: ['L', 'N', 'PE'] },
]

export const SCHRIFTEN = [1.5, 2, 2.5, 3, 4, 5, 6]
export const LAENGEN = [0, 10, 15, 20, 25, 30, 40]
export const SAETZE = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20]

export const STANDARD_TOOLS: ToolOptionen = {
  medium: MEDIEN.find((m) => m.art === 'hse3' && m.breite === 5.2)!.name,
  texte: VORLAGEN[0].texte, schrift: 2.5, laenge: 0, saetze: 1, schneidmarken: true,
}

export function toolOptionenPruefen(roh: unknown): ToolOptionen {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>
  const d = STANDARD_TOOLS
  const aus = <T>(liste: readonly T[], v: unknown, std: T): T => liste.find((x) => x === v) ?? std
  return {
    medium: aus(MEDIEN.map((m) => m.name), r.medium, d.medium),
    texte: Array.isArray(r.texte) ? r.texte.filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, 80)).slice(0, 200) : d.texte,
    schrift: aus(SCHRIFTEN, r.schrift, d.schrift),
    laenge: aus(LAENGEN, r.laenge, d.laenge),
    saetze: aus(SAETZE, r.saetze, d.saetze),
    schneidmarken: typeof r.schneidmarken === 'boolean' ? r.schneidmarken : d.schneidmarken,
  }
}

export const toolMedium = (o: ToolOptionen): Medium => MEDIEN.find((m) => m.name === o.medium) ?? MEDIEN[0]

/** „U_NSM“ → Grundtext „U“, tiefgestellt „NSM“; mehrere Stellen möglich („I_L1 / I_L2“) */
export function textTeile(t: string): { text: string; tief: boolean }[] {
  const out: { text: string; tief: boolean }[] = []
  const re = /_(\{[^}]*\}|\S+)/g
  let i = 0
  for (let m = re.exec(t); m; m = re.exec(t)) {
    if (m.index > i) out.push({ text: t.slice(i, m.index), tief: false })
    out.push({ text: m[1].replace(/^\{|\}$/g, ''), tief: true })
    i = m.index + m[0].length
  }
  if (i < t.length) out.push({ text: t.slice(i), tief: false })
  return out
}

const TIEF = 0.7
const RAND = 2.5

export function textLaenge(t: string, g: number): number {
  return textTeile(t).reduce((a, x) => a + textBreite(x.text, x.tief ? g * TIEF : g, true), 0)
}

/** Bedruckbare Höhe des Mediums in mm */
export const druckHoeheMm = (m: Medium) => punkteZuMm(m.punkte)

export interface Etikett { text: string; x: number; w: number }

/** Etiketten in Druckreihenfolge mit Lage auf dem Band (mm) */
export function etiketten(o: ToolOptionen): Etikett[] {
  const g = schriftGroesse(o)
  const texte = o.texte.map((t) => t.trim()).filter(Boolean)
  const out: Etikett[] = []
  let x = 0
  for (let s = 0; s < o.saetze; s++) {
    for (const t of texte) {
      const w = o.laenge || Math.max(8, Math.ceil(textLaenge(t, g) + 2 * RAND))
      out.push({ text: t, x, w })
      x += w
    }
  }
  return out
}

/** Schrifthöhe, begrenzt auf die bedruckbare Höhe */
export function schriftGroesse(o: ToolOptionen): number {
  return Math.min(o.schrift, druckHoeheMm(toolMedium(o)) * 0.95)
}

/** Ganzes Band als SVG, Höhe = bedruckbare Höhe des Mediums */
export function toolSvg(o: ToolOptionen): SvgBild {
  const m = toolMedium(o)
  const h = druckHoeheMm(m)
  const g = schriftGroesse(o)
  const liste = etiketten(o)
  const w = Math.max(1, liste.reduce((a, e) => Math.max(a, e.x + e.w), 0))
  const s = new Svg()
  s.rechteck(0, 0, w, h, { breite: 0, fuellung: '#fff' })
  const marke = Math.min(1.2, h * 0.2)
  const marken = (x: number) => {
    if (!o.schneidmarken) return
    s.linie(x, 0, x, marke, { breite: 0.3, farbe: '#000' })
    s.linie(x, h - marke, x, h, { breite: 0.3, farbe: '#000' })
  }
  for (const e of liste) {
    marken(e.x)
    const tl = textLaenge(e.text, g)
    // Text gestaucht, wenn das Etikett zu kurz ist
    const platz = e.w - 1
    const stauch = tl > platz ? platz / tl : 1
    const y = h / 2 + g * 0.36
    let tiefe = 0
    const spans = textTeile(e.text).map((t) => {
      const ziel = t.tief ? g * 0.25 : 0
      const dy = ziel - tiefe
      tiefe = ziel
      return `<tspan font-size="${(t.tief ? g * TIEF : g).toFixed(2)}"${dy ? ` dy="${dy.toFixed(2)}"` : ''}>${esc(t.text)}</tspan>`
    }).join('')
    s.roh(`<text x="${(e.x + e.w / 2).toFixed(2)}" y="${y.toFixed(2)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="bold" fill="#000"${stauch < 1 ? ` textLength="${(tl * stauch).toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : ''}>${spans}</text>`)
  }
  marken(w)
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm">${s.toString()}</svg>`,
    breite: w,
    hoehe: h,
  }
}
