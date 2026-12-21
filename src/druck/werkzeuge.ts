import type { SvgBild } from '../schematic/beschriftung'
import { Svg, esc, textBreite, textBreiteAfm } from '../schematic/svg'
import { firmaZeilen, firmenfeldLeer, type Firmenfeld } from '../einstellungen/firmenfeld'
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
  /** Halbschnitt zwischen den Etiketten (jedes Etikett eine eigene Seite) */
  halbschnitt: boolean
  /** Firmenfeld aus den Einstellungen rechts an jedes Etikett */
  firmenfeld: boolean
}

export interface Vorlage { name: string; texte: string[]; optionen?: Partial<Omit<ToolOptionen, 'texte'>> }

export const VORLAGEN: Vorlage[] = [
  { name: '§14a-Kabelsatz', texte: ['U_NSM', '60%', '30%', '0%', 'U_StVE', 'StVE'], optionen: { firmenfeld: false } },
  { name: 'Firmenetikett (Werkzeug, Inventar)', texte: ['Stichsäge'], optionen: { firmenfeld: true, medium: 'TZe 12 mm', schrift: 5, laenge: 0 } },
  { name: 'Leiter 5-adrig (L1 L2 L3 N PE)', texte: ['L1', 'L2', 'L3', 'N', 'PE'] },
  { name: 'Leiter 3-adrig (L N PE)', texte: ['L', 'N', 'PE'] },
]

export const SCHRIFTEN = [1.5, 2, 2.5, 3, 4, 5, 6]
export const LAENGEN = [0, 10, 15, 20, 25, 30, 40]
export const SAETZE = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20]

export const STANDARD_TOOLS: ToolOptionen = {
  medium: MEDIEN.find((m) => m.art === 'hse3' && m.breite === 5.2)!.name,
  texte: VORLAGEN[0].texte, schrift: 2.5, laenge: 0, saetze: 1, schneidmarken: true, halbschnitt: false, firmenfeld: false,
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
    halbschnitt: typeof r.halbschnitt === 'boolean' ? r.halbschnitt : d.halbschnitt,
    firmenfeld: typeof r.firmenfeld === 'boolean' ? r.firmenfeld : d.firmenfeld,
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

/** Firmenfeld nur, wenn eingeschaltet und in den Einstellungen etwas hinterlegt ist */
const feldAktiv = (o: ToolOptionen, f?: Firmenfeld): f is Firmenfeld => o.firmenfeld && !!f && !firmenfeldLeer(f)

/** Maße des Firmenfelds bei Druckhöhe h (mm); Grundmaße für 12-mm-Band (9,9 mm), skaliert */
export function firmenfeldMasse(f: Firmenfeld, h: number) {
  const k = h / 9.9
  const zeilen = firmaZeilen(f.firma)
  const fs = (zeilen.length > 1 ? 3.3 : 3.8) * k
  const logoH = 7.2 * k
  const logoW = f.logo ? Math.min(logoH * 2.5, (logoH * f.logo.breite) / f.logo.hoehe) : 0
  const textW = zeilen.reduce((a, z) => Math.max(a, textBreiteAfm(z, fs, true)), 0)
  const form = f.form.trim()
  const ff = 2.3 * k
  const innen = 0.9 * k
  const luecke = 1.0 * k
  const rand = 1.3 * k
  let x = innen
  const logoX = x
  if (f.logo) x += logoW + (textW || form ? luecke : 0)
  const textX = x
  x += textW
  const formX = form ? x + (textW || f.logo ? luecke : 0) + ff * 0.8 : 0
  const breite = form ? formX + rand : x + innen
  return { k, zeilen, fs, logoH, logoW, logoX, textX, form, ff, formX, rand, breite }
}

/** Etiketten in Druckreihenfolge mit Lage auf dem Band (mm); `w` schließt das Firmenfeld ein */
export function etiketten(o: ToolOptionen, f?: Firmenfeld): Etikett[] {
  const g = schriftGroesse(o)
  const feld = feldAktiv(o, f) ? firmenfeldMasse(f, druckHoeheMm(toolMedium(o))).breite : 0
  const texte = o.texte.map((t) => t.trim()).filter(Boolean)
  const out: Etikett[] = []
  let x = 0
  for (let s = 0; s < o.saetze; s++) {
    for (const t of texte) {
      const w = (o.laenge || Math.max(8, Math.ceil(textLaenge(t, g) + 2 * RAND))) + feld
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

/**
 * Logo weiß auf Schwarz: alles, was nicht weiß oder transparent ist (auch helle Farben wie Gelb), wird weiß
 * und damit im schwarzen Feld ausgespart. Alpha = 20 · (Deckkraft − Helligkeit), begrenzt auf 0…1:
 * Weiß und Transparenz ergeben 0, alles bis ca. 97 % Helligkeit liegt nach der 1-Bit-Schwelle (160) sicher weiß.
 */
const LOGO_FILTER = '<defs><filter id="logo-weiss" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -5.98 -11.74 -2.28 20 0"/></filter></defs>'

function firmenfeldZeichnen(s: Svg, f: Firmenfeld, x0: number, h: number) {
  const m = firmenfeldMasse(f, h)
  s.rechteck(x0, 0, m.breite, h, { breite: 0, fuellung: '#000' })
  if (f.logo) {
    s.roh(`<image x="${(x0 + m.logoX).toFixed(2)}" y="${((h - m.logoH) / 2).toFixed(2)}" width="${m.logoW.toFixed(2)}" height="${m.logoH.toFixed(2)}" preserveAspectRatio="xMidYMid meet" filter="url(#logo-weiss)" href="${esc(f.logo.daten)}"/>`)
  }
  const schrift = 'font-family="Helvetica, Arial, sans-serif" font-weight="bold" fill="#fff"'
  if (m.zeilen.length === 2) {
    s.roh(`<text x="${(x0 + m.textX).toFixed(2)}" y="${(h / 2 - 0.35 * m.k).toFixed(2)}" font-size="${m.fs.toFixed(2)}" ${schrift}>${esc(m.zeilen[0])}</text>`)
    s.roh(`<text x="${(x0 + m.textX).toFixed(2)}" y="${(h / 2 + m.fs * 0.85).toFixed(2)}" font-size="${m.fs.toFixed(2)}" ${schrift}>${esc(m.zeilen[1])}</text>`)
  } else if (m.zeilen.length === 1) {
    s.roh(`<text x="${(x0 + m.textX).toFixed(2)}" y="${(h / 2 + m.fs * 0.36).toFixed(2)}" font-size="${m.fs.toFixed(2)}" ${schrift}>${esc(m.zeilen[0])}</text>`)
  }
  if (m.form) {
    // hochkant, von unten nach oben zu lesen, mit Randabstand unten
    const platz = h - 2 * m.rand
    const lang = textBreiteAfm(m.form, m.ff, true)
    const stauch = lang > platz ? ` textLength="${platz.toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : ''
    s.roh(`<text transform="translate(${(x0 + m.formX).toFixed(2)},${(h - m.rand).toFixed(2)}) rotate(-90)" font-size="${m.ff.toFixed(2)}" ${schrift}${stauch}>${esc(m.form)}</text>`)
  }
}

/** Ein Etikett (Text + ggf. Firmenfeld) bei x zeichnen */
function etikettZeichnen(s: Svg, e: Etikett, o: ToolOptionen, h: number, f?: Firmenfeld) {
  const g = schriftGroesse(o)
  const feld = feldAktiv(o, f) ? firmenfeldMasse(f, h).breite : 0
  const tw = e.w - feld
  const tl = textLaenge(e.text, g)
  // Text gestaucht, wenn das Etikett zu kurz ist
  const platz = tw - 1
  const stauch = tl > platz ? platz / tl : 1
  const y = h / 2 + g * 0.36
  let tiefe = 0
  const spans = textTeile(e.text).map((t) => {
    const ziel = t.tief ? g * 0.25 : 0
    const dy = ziel - tiefe
    tiefe = ziel
    return `<tspan font-size="${(t.tief ? g * TIEF : g).toFixed(2)}"${dy ? ` dy="${dy.toFixed(2)}"` : ''}>${esc(t.text)}</tspan>`
  }).join('')
  s.roh(`<text x="${(e.x + tw / 2).toFixed(2)}" y="${y.toFixed(2)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="bold" fill="#000"${stauch < 1 ? ` textLength="${(tl * stauch).toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : ''}>${spans}</text>`)
  if (feld) firmenfeldZeichnen(s, f!, e.x + tw, h)
}

function bandSvg(liste: Etikett[], o: ToolOptionen, h: number, f?: Firmenfeld, marken = o.schneidmarken): SvgBild {
  const x0 = liste.length ? liste[0].x : 0
  const w = Math.max(1, liste.reduce((a, e) => Math.max(a, e.x + e.w), x0) - x0)
  const s = new Svg()
  if (feldAktiv(o, f) && f.logo) s.roh(LOGO_FILTER)
  s.rechteck(0, 0, w, h, { breite: 0, fuellung: '#fff' })
  const marke = Math.min(1.2, h * 0.2)
  const strich = (x: number) => {
    if (!marken) return
    s.linie(x, 0, x, marke, { breite: 0.3, farbe: '#000' })
    s.linie(x, h - marke, x, h, { breite: 0.3, farbe: '#000' })
  }
  for (const e of liste) {
    const v = { ...e, x: e.x - x0 }
    strich(v.x)
    etikettZeichnen(s, v, o, h, f)
  }
  strich(w)
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm">${s.toString()}</svg>`,
    breite: w,
    hoehe: h,
  }
}

/** Ganzes Band als SVG, Höhe = bedruckbare Höhe des Mediums */
export function toolSvg(o: ToolOptionen, f?: Firmenfeld): SvgBild {
  return bandSvg(etiketten(o, f), o, druckHoeheMm(toolMedium(o)), f)
}

/** Für Halbschnitt: jedes Etikett als eigenes Bild (eine Seite je Etikett, ohne Schneidmarken) */
export function toolSvgEinzeln(o: ToolOptionen, f?: Firmenfeld): SvgBild[] {
  const h = druckHoeheMm(toolMedium(o))
  return etiketten(o, f).map((e) => bandSvg([e], o, h, f, false))
}
