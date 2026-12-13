import { bmkVon } from '../model/analyse'
import {
  FELD_RAND, PLATZ_RAND, TE, aufZaehlerplatz, istNh, luftMm, platzNutzbreite, eintragBreiteMm, lageMm, ortGueltig, ortLesen, plaetze, teJeReihe, zeilen, type Bereich, type Komponenten, type Ort,
} from '../model/schrank'
import type { Belegung, Komponente, Schrank } from '../model/types'
import { Svg, textBreite } from './svg'

/**
 * Beschriftung für Beschriftungsgeräte wie den Brother P-Touch: je belegter Reihe ein Streifen mit den
 * Geräte-IDs, der unter die Geräte auf die Abdeckung geklebt wird. Alle Maße in mm (1:1).
 */

export type Bandbreite = 6 | 9 | 12 | 18
export type Bandfarbe = 'weiss' | 'gelb' | 'klar'
/** Leere TE: alle mitdrucken, nur die leeren Enden weglassen oder gar nicht drucken (Stücke je Gerätegruppe) */
export type LeereTe = 'mitdrucken' | 'enden' | 'stuecke'

export interface BeschriftungsOptionen {
  band: Bandbreite
  farbe: Bandfarbe
  /** Rand des Druckers vor und hinter jedem Band (mm) */
  rand: number
  leer: LeereTe
  /** Alle Bänder eines Schranks als ein Band mit Halbschnitten */
  halbschnitt: boolean
  trennstriche: boolean
  /** Auch Reihen außerhalb des Verteilerfelds (Aufsatz, AAR, RfZ, NAR) */
  zaehlerfeld: boolean
  ansicht: 'streifen' | 'schrank'
  /** Stromkreis bzw. Bezeichnung (wie in der Geräteliste der Mappe) als zweite Zeile unter der Geräte-ID */
  stromkreis: boolean
}

/** Stromkreis bzw. Bezeichnung zu einer Geräte-ID (leer: keine zweite Zeile) */
export type Namen = (id: string) => string

export const STANDARD_BESCHRIFTUNG: BeschriftungsOptionen = {
  band: 12, farbe: 'weiss', rand: 4, leer: 'mitdrucken', halbschnitt: false, trennstriche: true, zaehlerfeld: false, ansicht: 'streifen', stromkreis: false,
}

export const BANDBREITEN: Bandbreite[] = [6, 9, 12, 18]
export const RAENDER = [0, 4, 12, 25]
export const LEERE_TE: { wert: LeereTe; name: string }[] = [
  { wert: 'mitdrucken', name: 'mitdrucken' }, { wert: 'enden', name: 'leere Enden weglassen' }, { wert: 'stuecke', name: 'nicht drucken (Stücke)' },
]
export const ANSICHTEN: { wert: BeschriftungsOptionen['ansicht']; name: string }[] = [
  { wert: 'streifen', name: 'Streifen' }, { wert: 'schrank', name: 'Schrank mit Abdeckungen' },
]
export const BANDFARBEN: Record<Bandfarbe, { name: string; fuellung: string }> = {
  weiss: { name: 'schwarz auf weiß', fuellung: '#fdfdfb' },
  gelb: { name: 'schwarz auf gelb', fuellung: '#f6d43a' },
  klar: { name: 'schwarz auf transparent', fuellung: '#eef1f4' },
}

export const FARBEN = Object.keys(BANDFARBEN) as Bandfarbe[]

/** Nur erlaubte Werte übernehmen (z. B. aus localStorage), sonst den Standard */
export function optionenPruefen(roh: unknown): BeschriftungsOptionen {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>
  const aus = <T>(liste: readonly T[], v: unknown, std: T): T => liste.find((x) => x === v) ?? std
  const ja = (v: unknown, std: boolean) => (typeof v === 'boolean' ? v : std)
  const d = STANDARD_BESCHRIFTUNG
  return {
    band: aus(BANDBREITEN, r.band, d.band),
    farbe: aus(FARBEN, r.farbe, d.farbe),
    rand: aus(RAENDER, r.rand, d.rand),
    leer: aus(LEERE_TE.map((x) => x.wert), r.leer, d.leer),
    halbschnitt: ja(r.halbschnitt, d.halbschnitt),
    trennstriche: ja(r.trennstriche, d.trennstriche),
    zaehlerfeld: ja(r.zaehlerfeld, d.zaehlerfeld),
    ansicht: aus(ANSICHTEN.map((x) => x.wert), r.ansicht, d.ansicht),
    stromkreis: ja(r.stromkreis, d.stromkreis),
  }
}

/** Bedruckbare Höhe je Bandbreite (mm, Richtwert) */
export const druckHoehe = (b: Bandbreite) => (b === 6 ? 4.5 : b === 9 ? 7 : b === 12 ? 9 : 12)
/** Schriftgröße der Geräte-ID je Bandbreite (mm) */
export const schriftHoehe = (b: Bandbreite) => (b === 6 ? 3.2 : b === 9 ? 4.5 : b === 12 ? 6 : 8)

/** Bereiche des Verteilerfelds; die übrigen nur mit „auch Zählerfeld“ */
const VERTEILERFELD: Bereich[] = ['block', 'apz']

export interface Schild {
  x: number
  w: number
  text: string
  /** zweite Zeile: Stromkreis bzw. Bezeichnung */
  unten?: string
}
export interface BeschriftungsReihe {
  /** Koordinate der Reihe, z. B. 1-2:3 */
  wo: string
  seg: number
  zeile: number
  bereich: Bereich
  name: string
  /** Breite der Reihe (mm) */
  breite: number
  schilder: Schild[]
}
export interface Abschnitt { x: number; w: number; schilder: Schild[] }

function eintraege(s: Schrank): { e: Belegung; o: Ort }[] {
  return (s.belegung ?? []).map((e) => ({ e, o: ortLesen(e.ort) })).filter((x): x is { e: Belegung; o: Ort } => !!x.o && ortGueltig(s, x.o))
}
/** Auf die Streifen kommen nur Geräte aus dem Plan, keine freien Texte oder verwaisten IDs */
const istGeraet = (e: Belegung, ks: Komponenten) => !!e.id && ks.has(e.id)

/** Alle belegten Reihen eines Schranks in Einbaureihenfolge (Segmente, dann Zeilen von oben); mit `namen` je Schild der Stromkreis als zweite Zeile */
export function beschriftungsReihen(s: Schrank, ks: Komponenten, zaehlerfeld: boolean, namen?: Namen): BeschriftungsReihe[] {
  const breite = teJeReihe(s) * TE
  const liste = eintraege(s)
  const out: BeschriftungsReihe[] = []
  s.felder.forEach((f, si) => zeilen(f, s).forEach((z, zi) => {
    // NAR frei (NH-Sicherungsunterteile): geschlossene Abdeckung mit Sichtfenstern, kein Beschriftungsstreifen
    if (z.art !== 'reihe' || z.frei || (!zaehlerfeld && !VERTEILERFELD.includes(z.bereich))) return
    const schilder = liste
      .filter(({ e, o }) => o.seg === si + 1 && o.zeile === zi + 1 && istGeraet(e, ks))
      .map(({ e, o }): Schild => {
        const unten = namen?.(e.id!)
        return { x: lageMm(e, o), w: eintragBreiteMm(e, ks), text: bmkVon(e.id!), ...(unten ? { unten } : {}) }
      })
      .sort((a, b) => a.x - b.x)
    if (schilder.length) out.push({ wo: `${s.nr}-${si + 1}:${zi + 1}`, seg: si + 1, zeile: zi + 1, bereich: z.bereich, name: z.name, breite, schilder })
  }))
  return out
}

/** Zu druckende Abschnitte einer Reihe (x ab Reihenanfang) */
export function abschnitte(r: BeschriftungsReihe, leer: LeereTe): Abschnitt[] {
  if (leer === 'mitdrucken') return [{ x: 0, w: r.breite, schilder: r.schilder }]
  const st: Abschnitt[] = []
  for (const sc of r.schilder) {
    const l = st[st.length - 1]
    if (l && (leer === 'enden' || sc.x <= l.x + l.w + 0.01)) {
      l.w = Math.max(l.w, sc.x + sc.w - l.x)
      l.schilder.push(sc)
    } else st.push({ x: sc.x, w: sc.w, schilder: [sc] })
  }
  return st
}

/** Ein Druckauftrag: ein Band (mit Halbschnitten zwischen den Abschnitten) */
export interface Druckband {
  name: string
  teile: { wo: string; abschnitt: Abschnitt }[]
  /** Gesamtlänge inklusive Rand (mm) */
  laenge: number
}

/** Druckbänder eines Schranks: mit Halbschnitt eines für alles, sonst eines je Abschnitt */
export function druckbaender(s: Schrank, ks: Komponenten, o: BeschriftungsOptionen, namen?: Namen): Druckband[] {
  const teile = beschriftungsReihen(s, ks, o.zaehlerfeld, namen).flatMap((r) => abschnitte(r, o.leer).map((abschnitt) => ({ wo: r.wo, abschnitt })))
  const band = (name: string, t: Druckband['teile']): Druckband => ({ name, teile: t, laenge: t.reduce((a, x) => a + x.abschnitt.w, 0) + 2 * o.rand })
  if (o.halbschnitt) return teile.length ? [band(`+${s.nr}`, teile)] : []
  const zahl = new Map<string, number>()
  for (const t of teile) zahl.set(t.wo, (zahl.get(t.wo) ?? 0) + 1)
  const lfd = new Map<string, number>()
  return teile.map((t) => {
    const n = (lfd.get(t.wo) ?? 0) + 1
    lfd.set(t.wo, n)
    return band((zahl.get(t.wo) ?? 1) > 1 ? `${t.wo} (${n})` : t.wo, [t])
  })
}

/** Schriftgröße, mit der der Text in die Breite passt */
const MIN_SCHRIFT = 1.6
/** Schriftgröße, mit der der Text in die Breite passt; passt er selbst klein nicht, wird er mit … gekürzt */
export function passend(text: string, w: number, max: number, fett = true): { t: string; g: number } {
  const platz = w - 1.2
  if (textBreite(text, max, fett) <= platz) return { t: text, g: max }
  const g = (max * platz) / textBreite(text, max, fett)
  if (g >= MIN_SCHRIFT) return { t: text, g }
  let t = text
  while (t.length > 1 && textBreite(t + '…', MIN_SCHRIFT, fett) > platz) t = t.slice(0, -1)
  return { t: t + '…', g: MIN_SCHRIFT }
}

/** Schilder eines Abschnitts ab (x, y) mit der Bandhöhe h zeichnen */
function zeichneSchilder(s: Svg, ab: Abschnitt, x: number, y: number, h: number, o: BeschriftungsOptionen) {
  const max = schriftHoehe(o.band)
  for (const sc of ab.schilder) {
    const sx = x + sc.x - ab.x
    if (o.trennstriche) {
      s.linie(sx, y + 0.8, sx, y + h - 0.8, { breite: 0.3, farbe: '#111' })
      s.linie(sx + sc.w, y + 0.8, sx + sc.w, y + h - 0.8, { breite: 0.3, farbe: '#111' })
    }
    if (!sc.unten) {
      const { t, g } = passend(sc.text, sc.w, max)
      s.text(sx + sc.w / 2, y + h / 2 + g * 0.36, t, { groesse: g, fett: true, anker: 'middle', farbe: '#111' })
      continue
    }
    // zwei Zeilen im bedruckbaren Bereich: Geräte-ID oben, Stromkreis kleiner darunter
    const dh = Math.min(h, druckHoehe(o.band))
    const oben = passend(sc.text, sc.w, dh * 0.5)
    const unten = passend(sc.unten, sc.w, dh * 0.34, false)
    const luft = (dh - oben.g * 0.72 - unten.g * 0.72) / 3
    const y0 = y + (h - dh) / 2
    s.text(sx + sc.w / 2, y0 + luft + oben.g * 0.72, oben.t, { groesse: oben.g, fett: true, anker: 'middle', farbe: '#111' })
    s.text(sx + sc.w / 2, y0 + 2 * luft + oben.g * 0.72 + unten.g * 0.72, unten.t, { groesse: unten.g, anker: 'middle', farbe: '#111' })
  }
}

export interface SvgBild { svg: string; breite: number; hoehe: number }
const svgDok = (inhalt: string, w: number, h: number, massstab = 1): SvgBild => ({
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * massstab}mm" height="${h * massstab}mm">${inhalt}</svg>`,
  breite: w,
  hoehe: h,
})

/**
 * Ein Druckband 1:1 (Höhe = Bandbreite). Halbschnitte zwischen den Abschnitten rot gestrichelt.
 * `nurDruck`: nur der bedruckbare Bereich ohne Rand und Markierungen (für die PNG-Ausgabe).
 */
export function druckbandSvg(d: Druckband, o: BeschriftungsOptionen, nurDruck = false): SvgBild {
  const h = nurDruck ? druckHoehe(o.band) : o.band
  const rand = nurDruck ? 0 : o.rand
  const w = d.teile.reduce((a, t) => a + t.abschnitt.w, 0) + 2 * rand
  const s = new Svg()
  s.rechteck(0, 0, w, h, { breite: nurDruck ? 0 : 0.25, farbe: '#8d8d86', fuellung: nurDruck ? '#fff' : BANDFARBEN[o.farbe].fuellung })
  let x = rand
  d.teile.forEach((t, i) => {
    if (i > 0 && !nurDruck) s.linie(x, -0.5, x, h + 0.5, { breite: 0.5, farbe: '#e02020', strich: '1.2 0.8' })
    zeichneSchilder(s, t.abschnitt, x, 0, h, o)
    x += t.abschnitt.w
  })
  if (rand) {
    s.linie(rand, 0, rand, h, { breite: 0.15, farbe: '#999', strich: '0.6 0.6' })
    s.linie(w - rand, 0, w - rand, h, { breite: 0.15, farbe: '#999', strich: '0.6 0.6' })
  }
  return svgDok(s.toString(), w, h)
}

/** Eine Reihe 1:1: gestrichelter Umriss der Reihe, darin die Abschnitte an ihrer Stelle samt TE-Raster */
export function reiheSvg(r: BeschriftungsReihe, o: BeschriftungsOptionen): SvgBild {
  const s = new Svg()
  const h = o.band
  s.rechteck(0, 0, r.breite, h, { breite: 0.25, farbe: '#b8c0cc', strich: '1.5 1', fuellung: 'none' })
  for (const ab of abschnitte(r, o.leer)) {
    s.rechteck(ab.x, 0, ab.w, h, { breite: 0.25, farbe: '#8d8d86', fuellung: BANDFARBEN[o.farbe].fuellung })
    zeichneSchilder(s, ab, ab.x, 0, h, o)
  }
  for (let i = 1; i * TE < r.breite - 0.01; i++) s.linie(i * TE, h - 1, i * TE, h, { breite: 0.15, farbe: '#999' })
  return svgDok(s.toString(), r.breite, h)
}

/** Front eines Hutschienengeräts im Ausschnitt einer Abdeckung */
function geraetFront(s: Svg, k: Komponente | undefined, gx: number, ay: number, gw: number, ah: number, text = '') {
  // Platz im Raster (18 mm je TE), das Gerät selbst ist je TE 17,5 mm breit und sitzt mittig
  const luft = k && k.typ !== 'klemmleiste' ? luftMm(k, gw) : 0.3
  s.rechteck(gx + luft, ay, gw - 2 * luft, ah, { fuellung: k && KOMMUNIKATION.has(k.typ) ? '#4a4f56' : '#fbfbfa', farbe: '#7d838a', breite: 0.5 })
  if (!k) {
    // freier Eintrag oder verwaiste ID: Text auf der Front
    if (text) s.text(gx + gw / 2, ay + ah / 2 + 1, text, { groesse: Math.min(3, Math.max(1.6, (gw - 2) / (text.length * 0.55))), anker: 'middle', farbe: '#555' })
    return
  }
  if (SCHALTER.has(k.typ)) {
    const pole = Math.max(1, Math.round(gw / TE))
    const fi = k.typ === 'rcd' || k.typ === 'rcbo'
    s.roh(`<rect x="${gx + 2.5}" y="${ay + 12}" width="${gw - 5}" height="12" rx="1.5" fill="${fi ? '#3c6fd1' : '#41464d'}"/>`)
    if (fi) s.rechteck(gx + gw - 8, ay + 30, 5, 5, { fuellung: '#f2c200', farbe: '#555', breite: 0.3 })
    for (let i = 1; i < pole; i++) s.linie(gx + (i * gw) / pole, ay + 3, gx + (i * gw) / pole, ay + ah - 3, { farbe: '#d6d8db', breite: 0.4 })
  } else if (KOMMUNIKATION.has(k.typ)) {
    // SMGW, Steuerbox: dunkle Front mit Leuchtdioden
    for (let i = 0; i < 4; i++) s.rechteck(gx + 4, ay + 6 + i * 5, 3, 1.6, { fuellung: i < 2 ? '#3ad06a' : '#666', farbe: 'none', breite: 0 })
    s.text(gx + gw / 2 + 2, ay + ah - 6, bmkVon(k.id), { groesse: 3.2, fett: true, anker: 'middle', farbe: '#eee' })
  } else if (k.typ === 'spd') {
    s.rechteck(gx + 3, ay + 8, gw - 6, ah - 16, { fuellung: '#e9eef3', farbe: '#9aa', breite: 0.4 })
  } else {
    s.rechteck(gx + 3, ay + 10, gw - 6, 14, { fuellung: '#d9dde2', farbe: '#9aa', breite: 0.4 })
  }
}

const KOMMUNIKATION = new Set(['smgw', 'steuerbox', 'fernwirk'])
const SCHALTER = new Set(['ls', 'rcd', 'rcbo', 'sls', 'trennschalter', 'lastumschalter', 'sicherung'])

/** Schrank von vorne mit Abdeckungen; unter den Ausschnitten die Beschriftungsstreifen wie eingestellt */
export function abdeckungSvg(sch: Schrank, ks: Komponenten, o: BeschriftungsOptionen, namen?: Namen): SvgBild {
  const RAHMEN = 18, LUECKE = 2, AUSSCHNITT = 45
  const teN = teJeReihe(sch)
  const segW = teN * TE + 2 * FELD_RAND
  const felder = sch.felder.map((f) => zeilen(f, sch))
  const hoehen = felder.map((zs) => zs.reduce((a, z) => a + z.h, 0))
  const maxH = Math.max(0, ...hoehen)
  const W = felder.length * segW + 2 * RAHMEN, H = maxH + 2 * RAHMEN
  const reihen = new Map(beschriftungsReihen(sch, ks, o.zaehlerfeld, namen).map((r) => [r.wo, r]))
  const liste = eintraege(sch)
  const s = new Svg()
  s.roh(`<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#cfd3d8" stroke="#8a9099" stroke-width="1"/>`)
  felder.forEach((zs, si) => {
    const x0 = RAHMEN + si * segW
    let y = RAHMEN + maxH - hoehen[si]
    // je Bereich (bzw. Block) eine Abdeckung
    const gruppen: { y: number; h: number; zs: { z: (typeof zs)[number]; y: number; zi: number }[] }[] = []
    zs.forEach((z, zi) => {
      if (z.beginn || !gruppen.length) gruppen.push({ y, h: 0, zs: [] })
      const g = gruppen[gruppen.length - 1]
      g.zs.push({ z, y, zi })
      g.h += z.h
      y += z.h
    })
    for (const g of gruppen) {
      const zx = x0 + LUECKE, zy = g.y + LUECKE, zw = segW - 2 * LUECKE, zh = g.h - 2 * LUECKE
      const erste = g.zs[0].z
      if (erste.art === 'leer') {
        s.roh(`<rect x="${zx}" y="${zy}" width="${zw}" height="${zh}" rx="2" fill="#e9eaea" stroke="#a7adb4" stroke-width="0.8"/>`)
        continue
      }
      s.roh(`<rect x="${zx}" y="${zy}" width="${zw}" height="${zh}" rx="2" fill="#f4f4f0" stroke="#a7adb4" stroke-width="0.8"/>`)
      for (const [sx, sy] of [[zx + 7, zy + 7], [zx + zw - 7, zy + 7], [zx + 7, zy + zh - 7], [zx + zw - 7, zy + zh - 7]]) {
        s.kreis(sx, sy, 2.6, { fuellung: '#e2e3df', farbe: '#9aa0a6', breite: 0.5 })
        s.linie(sx - 1.6, sy, sx + 1.6, sy, { farbe: '#777', breite: 0.6 })
      }
      s.text(zx + zw - 12, zy + 9, erste.name + (erste.bereich === 'nar' ? ' · plombiert' : ''), { groesse: 5, anker: 'end', farbe: '#8a8f96' })
      for (const { z, y: zy0, zi } of g.zs) {
        const hier = liste.filter(({ o: ort }) => ort.seg === si + 1 && ort.zeile === zi + 1)
        const rx = x0 + FELD_RAND, rw = teN * TE
        if (z.art === 'reihe' && z.frei) {
          // geschlossene Abdeckung, über NH-Sicherungen ein durchsichtiges Fenster; alles andere (z. B. PEN-Klemme) bleibt verdeckt
          for (const { e, o: ort } of hier) {
            const k = e.id ? ks.get(e.id) : undefined
            if (!k || !istNh(k)) continue
            const fx = rx + lageMm(e, ort), fw = eintragBreiteMm(e, ks), fh = Math.min(z.h - 60, 200), fy = zy0 + (z.h - fh) / 2
            s.roh(`<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" rx="3" fill="#d9cfa6" fill-opacity="0.45" stroke="#b7a874" stroke-width="0.7"/>`)
            const n = Math.max(1, Math.round(fw / (2 * TE)))
            for (let i = 0; i < n; i++) s.rechteck(fx + (i + 0.25) * (fw / n), fy + fh * 0.25, (fw / n) * 0.5, fh * 0.5, { fuellung: '#3b3b3b', farbe: '#222', breite: 0.4 })
            s.text(fx + fw / 2, fy + fh + 7, bmkVon(k.id), { groesse: 5, anker: 'middle', fett: true, farbe: '#333' })
          }
        } else if (z.art === 'reihe') {
          const no = z.npeOben ?? 0, nu = z.npeUnten ?? 0
          const yc = zy0 + no + (z.h - no - nu) / 2
          const ay = yc - AUSSCHNITT / 2 - (o.band + 4) / 2
          // Ausschnitt; leere TE mit Blindabdeckung
          s.rechteck(rx, ay, rw, AUSSCHNITT, { fuellung: '#e4e4df', farbe: '#9aa0a6', breite: 0.6 })
          for (let i = 1; i < teN; i++) s.linie(rx + i * TE, ay, rx + i * TE, ay + AUSSCHNITT, { farbe: '#d2d2cc', breite: 0.4 })
          for (const { e, o: ort } of hier) {
            const k = e.id ? ks.get(e.id) : undefined
            geraetFront(s, k, rx + lageMm(e, ort), ay, eintragBreiteMm(e, ks), AUSSCHNITT, e.text ?? e.id ?? '')
          }
          const r = reihen.get(`${sch.nr}-${si + 1}:${zi + 1}`)
          if (r) {
            const sy = ay + AUSSCHNITT + 3
            for (const ab of abschnitte(r, o.leer)) {
              s.rechteck(rx + ab.x, sy, ab.w, o.band, { fuellung: BANDFARBEN[o.farbe].fuellung, farbe: '#8d8d86', breite: 0.35 })
              zeichneSchilder(s, ab, rx + ab.x, sy, o.band, o)
            }
          }
        } else if (z.art === 'platz') {
          for (const pl of plaetze(z)) {
            const e = hier.find(({ o: ort }) => ort.teil === pl.p)?.e
            const k = e?.id ? ks.get(e.id) : undefined
            const px = x0 + pl.l, py = zy0 + pl.t
            if (k && aufZaehlerplatz(k) && pl.art === 'zaehler') {
              // Sichtfenster mit Zähler
              s.roh(`<rect x="${px}" y="${py}" width="${pl.w}" height="${pl.h}" rx="2" fill="#bfc4ca" stroke="#8a9099" stroke-width="0.6"/>`)
              const mw = Math.min(pl.w - 14, 90), mx = px + (pl.w - mw) / 2
              s.roh(`<rect x="${mx}" y="${py + 10}" width="${mw}" height="${pl.h - 20}" rx="3" fill="#2f3338"/>`)
              s.rechteck(mx + 10, py + 30, mw - 20, 22, { fuellung: '#a9c7a0', farbe: '#111', breite: 0.5 })
              s.text(mx + mw / 2, py + pl.h - 22, bmkVon(k.id), { groesse: 8, fett: true, anker: 'middle', farbe: '#f2f2f2' })
            } else if (e) {
              // Zählerbauch bzw. freier Zählerplatz: kurze Hutschiene, Gerät (z. B. SMGW, Steuerbox) schaut durch einen Ausschnitt
              const nutz = platzNutzbreite(pl), ah = Math.min(AUSSCHNITT, pl.h - 10)
              const ax = px + PLATZ_RAND, ay = py + (pl.h - ah) / 2
              s.rechteck(ax, ay, nutz, ah, { fuellung: '#e4e4df', farbe: '#9aa0a6', breite: 0.6 })
              geraetFront(s, k, ax, ay, Math.min(nutz, eintragBreiteMm(e, ks)), ah, e.text ?? e.id ?? '')
            }
          }
        }
      }
    }
  })
  return svgDok(s.toString(), W, H)
}
